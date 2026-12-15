package com.busfleet.tms.booking;

import java.util.Comparator;
import java.util.List;

/** Counts the maximal unsold stop ranges of one seat. */
final class EmptySeatSegments {

	private EmptySeatSegments() {
	}

	/** Gaps between stop 1 and {@code stopCount} left by the sold segments (which must not overlap). */
	static int count(List<Segment> sold, int stopCount) {
		int gaps = 0;
		int covered = 1;
		for (Segment s : sold.stream().sorted(Comparator.comparingInt(Segment::fromSeq)).toList()) {
			if (s.fromSeq() > covered) {
				gaps++;
			}
			covered = Math.max(covered, s.toSeq());
		}
		return covered < stopCount ? gaps + 1 : gaps;
	}
}
