package com.busfleet.tms.booking;

import com.busfleet.tms.audit.AuditAction;
import com.busfleet.tms.audit.AuditService;
import com.busfleet.tms.booking.events.TicketSold;
import com.busfleet.tms.cash.CounterLocks;
import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.identity.CurrentUser;
import com.busfleet.tms.masterdata.Bus;
import com.busfleet.tms.masterdata.FareService;
import com.busfleet.tms.masterdata.MasterDataRepository;
import com.busfleet.tms.masterdata.RouteStop;
import com.busfleet.tms.masterdata.Trip;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TicketService {

	/** Either {@code allocationId} (sell a hold) or tripId, seatNo, fromSeq and toSeq (sell directly). */
	public record SellRequest(UUID allocationId, UUID tripId, String seatNo, Integer fromSeq, Integer toSeq,
			@NotBlank @Size(max = 100) String passengerName, String passengerPhone) {
	}

	private final SeatService seats;
	private final SeatAllocationRepository allocations;
	private final TicketRepository tickets;
	private final TicketNumbers numbers;
	private final MasterDataRepository masterData;
	private final FareService fares;
	private final AuditService audit;
	private final ApplicationEventPublisher events;
	private final CounterLocks counterLocks;
	private final Clock clock;

	public TicketService(SeatService seats, SeatAllocationRepository allocations, TicketRepository tickets,
			TicketNumbers numbers, MasterDataRepository masterData, FareService fares, AuditService audit,
			ApplicationEventPublisher events, CounterLocks counterLocks, Clock clock) {
		this.seats = seats;
		this.allocations = allocations;
		this.tickets = tickets;
		this.numbers = numbers;
		this.masterData = masterData;
		this.fares = fares;
		this.audit = audit;
		this.events = events;
		this.counterLocks = counterLocks;
		this.clock = clock;
	}

	@Transactional
	public Ticket sell(SellRequest req) {
		String name = req.passengerName() == null ? "" : req.passengerName().trim();
		if (name.isEmpty() || name.length() > 100) {
			throw new ApiException(ErrorCode.VALIDATION, "passengerName must be 1-100 characters");
		}
		String phone = PhoneNumbers.normalise(req.passengerPhone());
		CurrentUser user = CurrentUser.get();
		SeatService.requireCounterWithAssignment(user);
		// Before the clock is read: a closing that commits first must not see a sale stamped inside its period.
		counterLocks.lockShared(user.counterId());
		Instant now = clock.instant();

		UUID allocationId;
		Trip trip;
		Bus bus;
		Segment seg;
		String seatNo;
		if (req.allocationId() != null) {
			SeatAllocationRepository.Allocation held = allocations.find(req.allocationId())
					.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Hold not found"));
			requireMatches(req, held);
			SeatService.requireCounterStaff(user);
			if (!held.heldBy().equals(user.userId())) {
				throw new ApiException(ErrorCode.HOLD_NOT_YOURS, "This hold belongs to someone else");
			}
			trip = masterData.trip(held.tripId())
					.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Trip not found"));
			seg = new Segment(held.fromSeq(), held.toSeq());
			List<RouteStop> stops = masterData.stops(trip.routeId());
			seats.requireSalesOpen(trip, stops, seg, now);
			// Same per-seat lock as allocate (taken after the counter lock, as there), so HELD -> SOLD
			// cannot cross exclusion-constraint waits with an overlapping insert on this seat.
			allocations.lockSeat(held.tripId(), held.seatNo());
			if (!allocations.markHeldAsSold(held.id(), user.userId(), now)) {
				throw new ApiException(ErrorCode.HOLD_NOT_ACTIVE, "Hold is no longer active");
			}
			allocationId = held.id();
			seatNo = held.seatNo();
			bus = masterData.bus(trip.busId());
		}
		else {
			if (req.tripId() == null || req.seatNo() == null || req.fromSeq() == null || req.toSeq() == null) {
				throw new ApiException(ErrorCode.VALIDATION,
						"Give allocationId, or tripId, seatNo, fromSeq and toSeq");
			}
			seg = new Segment(req.fromSeq(), req.toSeq());
			seatNo = req.seatNo();
			SeatService.Validated v = seats.validateAllocation(req.tripId(), seatNo, seg);
			allocationId = seats.allocate(v, seatNo, seg, "SOLD", null);
			trip = v.trip();
			bus = v.bus();
		}

		long fare = fares.fare(trip.routeId(), bus.busType(), seg.fromSeq(), seg.toSeq());
		UUID ticketId = UUID.randomUUID();
		String ticketNo = numbers.next();
		tickets.insert(ticketId, allocationId, ticketNo, trip.id(), seatNo, seg, name, phone, fare, user.userId(),
				user.counterId(), now);
		audit.record(AuditAction.TICKET_SOLD, "ticket", ticketId, null,
				Map.of("ticketNo", ticketNo, "tripId", trip.id(), "seatNo", seatNo, "fromSeq", seg.fromSeq(),
						"toSeq", seg.toSeq(), "farePoisha", fare));
		events.publishEvent(new TicketSold(user.tenantId(), ticketId, trip.id(), user.counterId(), fare, now));
		return tickets.find(ticketId).orElseThrow();
	}

	@Transactional(readOnly = true)
	public Ticket get(UUID id) {
		return tickets.find(id).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Ticket not found"));
	}

	@Transactional(readOnly = true)
	public Ticket getByNo(String ticketNo) {
		return tickets.findByNo(ticketNo).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Ticket not found"));
	}

	/** Fields supplied alongside an allocationId must agree with the held row. */
	private static void requireMatches(SellRequest req, SeatAllocationRepository.Allocation held) {
		boolean ok = (req.tripId() == null || req.tripId().equals(held.tripId()))
				&& (req.seatNo() == null || req.seatNo().equals(held.seatNo()))
				&& (req.fromSeq() == null || Objects.equals(req.fromSeq(), held.fromSeq()))
				&& (req.toSeq() == null || Objects.equals(req.toSeq(), held.toSeq()));
		if (!ok) {
			throw new ApiException(ErrorCode.VALIDATION, "Request does not match the held seat");
		}
	}
}
