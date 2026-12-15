package com.busfleet.tms.booking.events;

import java.time.Instant;
import java.util.UUID;

/** Published inside the cancel transaction; listeners that must not affect the cancel run after commit. */
public record TicketCancelled(UUID tenantId, UUID ticketId, UUID tripId, UUID counterId, long refundPoisha,
		Instant at) {
}
