package com.busfleet.tms.booking;

import com.busfleet.tms.audit.AuditAction;
import com.busfleet.tms.audit.AuditService;
import com.busfleet.tms.booking.events.TicketCancelled;
import com.busfleet.tms.cash.CounterLocks;
import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.identity.CurrentUser;
import com.busfleet.tms.identity.Role;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CancellationService {

	private final TicketRepository tickets;
	private final SeatAllocationRepository allocations;
	private final RefundRepository refunds;
	private final AuditService audit;
	private final ApplicationEventPublisher events;
	private final CounterLocks counterLocks;
	private final Clock clock;

	public CancellationService(TicketRepository tickets, SeatAllocationRepository allocations,
			RefundRepository refunds, AuditService audit, ApplicationEventPublisher events,
			CounterLocks counterLocks, Clock clock) {
		this.tickets = tickets;
		this.allocations = allocations;
		this.refunds = refunds;
		this.audit = audit;
		this.events = events;
		this.counterLocks = counterLocks;
		this.clock = clock;
	}

	@Transactional
	public Refund cancel(UUID ticketId, String reason) {
		Ticket ticket = tickets.find(ticketId)
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Ticket not found"));
		CurrentUser user = CurrentUser.get();
		if (user.role() != Role.COUNTERMAN) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Only counter staff can cancel tickets");
		}
		String note = reason == null ? null : reason.trim();
		if (note != null && note.length() > 200) {
			throw new ApiException(ErrorCode.VALIDATION, "reason must be at most 200 characters");
		}
		if (note != null && note.isEmpty()) {
			note = null;
		}
		if (user.counterId() != null) {
			// Before the clock is read: a closing that commits first must not see a refund stamped inside its period.
			counterLocks.lockShared(user.counterId());
		}
		Instant now = clock.instant();
		if ("CANCELLED".equals(ticket.status())) {
			throw new ApiException(ErrorCode.ALREADY_CANCELLED, "Ticket is already cancelled");
		}
		if (!now.isBefore(ticket.boardingDepartsAt())) {
			throw new ApiException(ErrorCode.TRIP_DEPARTED, "The bus has already left the boarding stop");
		}
		if (!allocations.markSoldAsCancelled(tickets.allocationId(ticketId))) {
			throw new ApiException(ErrorCode.ALREADY_CANCELLED, "Ticket is already cancelled");
		}
		RefundPolicy.RefundQuote quote = RefundPolicy.refundFor(ticket.farePoisha(),
				Duration.between(now, ticket.boardingDepartsAt()), refunds.bands());
		UUID refundId = UUID.randomUUID();
		refunds.insert(refundId, ticketId, quote.amountPoisha(), quote.percent(), note, user.userId(),
				user.counterId(), now);
		audit.record(AuditAction.TICKET_CANCELLED, "ticket", ticketId, Map.of("status", "SOLD"),
				Map.of("status", "CANCELLED", "ticketNo", ticket.ticketNo(), "reason", note == null ? "" : note));
		audit.record(AuditAction.REFUND_PAID, "refund", refundId, null,
				Map.of("ticketId", ticketId, "percent", quote.percent(), "amountPoisha", quote.amountPoisha()));
		events.publishEvent(new TicketCancelled(user.tenantId(), ticketId, ticket.tripId(), user.counterId(),
				quote.amountPoisha(), now));
		return new Refund(refundId, ticketId, ticket.ticketNo(), quote.percent(), quote.amountPoisha(), now);
	}
}
