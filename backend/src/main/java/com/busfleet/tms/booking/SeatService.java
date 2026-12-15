package com.busfleet.tms.booking;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.identity.CurrentUser;
import com.busfleet.tms.identity.Role;
import com.busfleet.tms.masterdata.Bus;
import com.busfleet.tms.masterdata.MasterDataRepository;
import com.busfleet.tms.masterdata.RouteStop;
import com.busfleet.tms.masterdata.Trip;
import com.busfleet.tms.masterdata.TripStatus;
import com.busfleet.tms.tenant.TenantRepository;
import com.busfleet.tms.tenant.TenantSettings;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SeatService {

	public record Hold(UUID allocationId, Instant expiresAt) {
	}

	private final SeatAllocationRepository allocations;
	private final MasterDataRepository masterData;
	private final TenantRepository tenants;
	private final Clock clock;

	public SeatService(SeatAllocationRepository allocations, MasterDataRepository masterData,
			TenantRepository tenants, Clock clock) {
		this.allocations = allocations;
		this.masterData = masterData;
		this.tenants = tenants;
		this.clock = clock;
	}

	/** Everything a new allocation needs, validated once for both holding and selling. */
	record Validated(Trip trip, Bus bus, List<RouteStop> stops, TenantSettings settings, CurrentUser user,
			Instant now) {
	}

	@Transactional
	public Hold hold(UUID tripId, String seatNo, Segment seg) {
		Validated v = validateAllocation(tripId, seatNo, seg);
		Instant expiresAt = v.now().plus(Duration.ofMinutes(v.settings().holdMinutes()));
		UUID id = allocate(v, seatNo, seg, "HELD", expiresAt);
		return new Hold(id, expiresAt);
	}

	/**
	 * Checks in a fixed order: trip exists (404), sales open (SALES_CLOSED), seat and segment valid
	 * (INVALID_SEGMENT), caller is counter staff (FORBIDDEN).
	 */
	Validated validateAllocation(UUID tripId, String seatNo, Segment seg) {
		Instant now = clock.instant();
		Trip trip = requireTrip(tripId);
		List<RouteStop> stops = masterData.stops(trip.routeId());
		requireSalesOpen(trip, stops, seg, now);
		Bus bus = masterData.bus(trip.busId());
		requireSeatExists(bus, seatNo);
		TenantSettings settings = tenants.current();
		seg.validate(stops.size(), settings.segmentResaleEnabled());
		CurrentUser user = CurrentUser.get();
		requireCounterStaff(user);
		return new Validated(trip, bus, stops, settings, user, now);
	}

	/** Counter staff with an assigned counter: every sale and refund must land in some counter's cash position. */
	static void requireCounterWithAssignment(CurrentUser user) {
		requireCounterStaff(user);
		if (user.counterId() == null) {
			throw new ApiException(ErrorCode.FORBIDDEN, "No counter is assigned to this user");
		}
	}

	static void requireCounterStaff(CurrentUser user) {
		if (user.role() != Role.COUNTERMAN) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Only counter staff can hold, sell or cancel");
		}
	}

	/** Frees lapsed holds on the seat, then inserts; an overlap surfaces as 23P01 and maps to SEAT_TAKEN. */
	UUID allocate(Validated v, String seatNo, Segment seg, String status, Instant expiresAt) {
		allocations.lockSeat(v.trip().id(), seatNo);
		allocations.expireStaleHolds(v.trip().id(), seatNo, v.now());
		UUID id = UUID.randomUUID();
		allocations.insert(id, v.trip().id(), seatNo, seg, status, v.user().userId(), expiresAt, v.now());
		return id;
	}

	/** Boarding checks shared with selling: trip open and the boarding stop not yet departed. */
	public void requireSalesOpen(Trip trip, List<RouteStop> stops, Segment seg, Instant now) {
		if (trip.status() != TripStatus.SCHEDULED) {
			throw new ApiException(ErrorCode.SALES_CLOSED, "Sales are closed for this trip");
		}
		RouteStop boarding = stops.stream().filter(s -> s.seq() == seg.fromSeq()).findFirst()
				.orElseThrow(() -> new ApiException(ErrorCode.INVALID_SEGMENT,
						"Invalid segment " + seg.fromSeq() + "-" + seg.toSeq()));
		if (!trip.departsAt().plus(Duration.ofMinutes(boarding.minutesFromOrigin())).isAfter(now)) {
			throw new ApiException(ErrorCode.SALES_CLOSED, "The bus has left the boarding stop");
		}
	}

	@Transactional
	public void release(UUID allocationId) {
		CurrentUser user = CurrentUser.get();
		var alloc = allocations.find(allocationId)
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Hold not found"));
		if (!alloc.heldBy().equals(user.userId())) {
			throw new ApiException(ErrorCode.HOLD_NOT_YOURS, "This hold belongs to someone else");
		}
		if (!"HELD".equals(alloc.status()) || !allocations.transitionHeld(allocationId, "EXPIRED")) {
			throw new ApiException(ErrorCode.HOLD_NOT_ACTIVE, "Hold is no longer active");
		}
	}

	@Transactional(readOnly = true)
	public SeatMap seatMap(UUID tripId, Segment seg) {
		Trip trip = requireTrip(tripId);
		seg.validate(masterData.stops(trip.routeId()).size(), true);
		UUID me = CurrentUser.get().userId();
		Map<String, SeatMap.State> states = new HashMap<>();
		for (var a : allocations.activeOverlapping(tripId, seg, clock.instant())) {
			SeatMap.State s = "SOLD".equals(a.status()) ? SeatMap.State.SOLD
					: a.heldBy().equals(me) && a.fromSeq() == seg.fromSeq() && a.toSeq() == seg.toSeq()
							? SeatMap.State.HELD_BY_ME : SeatMap.State.HELD;
			// Priority: SOLD, then HELD (someone else's, or my hold covering a different segment), then HELD_BY_ME.
			states.merge(a.seatNo(), s, (x, y) -> x == SeatMap.State.SOLD || y == SeatMap.State.SOLD
					? SeatMap.State.SOLD : x == SeatMap.State.HELD ? x : y);
		}
		List<SeatMap.SeatState> seats = new ArrayList<>();
		for (var seat : masterData.seats(masterData.bus(trip.busId()).layoutId())) {
			seats.add(new SeatMap.SeatState(seat.seatNo(), states.getOrDefault(seat.seatNo(), SeatMap.State.FREE)));
		}
		return new SeatMap(tripId, seg.fromSeq(), seg.toSeq(), seats);
	}

	private Trip requireTrip(UUID tripId) {
		return masterData.trip(tripId).orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Trip not found"));
	}

	private void requireSeatExists(Bus bus, String seatNo) {
		boolean exists = masterData.seats(bus.layoutId()).stream()
				.anyMatch(s -> s.seatNo().equals(seatNo));
		if (!exists) {
			throw new ApiException(ErrorCode.INVALID_SEGMENT, "Unknown seat " + seatNo);
		}
	}
}
