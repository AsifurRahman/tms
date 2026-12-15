package com.busfleet.tms.cash.events;

import java.time.Instant;
import java.util.UUID;

/** Published inside the closing transaction; listeners that must not affect the closing run after commit. */
public record CashClosed(UUID tenantId, UUID counterId, UUID closingId, long expectedPoisha, long actualPoisha,
		long differencePoisha, Instant at) {
}
