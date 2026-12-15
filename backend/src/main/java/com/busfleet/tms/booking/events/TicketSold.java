package com.busfleet.tms.booking.events;

import java.time.Instant;
import java.util.UUID;

/** Published inside the sale transaction; listeners that must not affect the sale run after commit. */
public record TicketSold(UUID tenantId, UUID ticketId, UUID tripId, UUID counterId, long farePoisha,
		Instant soldAt) {
}
