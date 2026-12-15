package com.busfleet.tms.cash;

import java.time.Instant;
import java.util.UUID;

/** One closed shift. A correction is a later row with the same counter and period, pointing at what it replaces. */
public record CashClosing(UUID id, UUID counterId, Instant periodStart, Instant periodEnd, long expectedPoisha,
		long actualPoisha, long differencePoisha, UUID supersedesId) {
}
