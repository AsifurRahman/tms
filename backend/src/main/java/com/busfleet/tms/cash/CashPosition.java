package com.busfleet.tms.cash;

import java.time.Instant;
import java.util.UUID;

/** Cash a counter should be holding for its open period; expected may be negative when it paid out more than it took. */
public record CashPosition(UUID counterId, String counterName, Instant periodStart, long salesPoisha,
		long refundsPoisha, long expectedPoisha, int ticketCount, int refundCount) {
}
