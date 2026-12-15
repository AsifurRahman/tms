package com.busfleet.tms.booking;

import java.time.Duration;
import java.util.List;

/** Picks the refund band for a cancellation. Pure: no Spring, no clock, bands are passed in. */
public final class RefundPolicy {

	/** Applies when {@code minMinutes <= minutesBeforeBoarding < maxMinutes}; null max is unbounded. */
	public record Band(int minMinutes, Integer maxMinutes, int percent) {
		boolean matches(long minutes) {
			return minutes >= minMinutes && (maxMinutes == null || minutes < maxMinutes);
		}
	}

	public record RefundQuote(int percent, long amountPoisha) {
	}

	private RefundPolicy() {
	}

	/** No matching band means no refund. The amount is rounded down to a whole taka (multiple of 100 poisha). */
	public static RefundQuote refundFor(long farePoisha, Duration beforeBoarding, List<Band> bands) {
		long minutes = beforeBoarding.toMinutes();
		int percent = bands.stream().filter(b -> b.matches(minutes)).mapToInt(Band::percent).findFirst().orElse(0);
		long amount = farePoisha * percent / 100;
		return new RefundQuote(percent, amount / 100 * 100);
	}
}
