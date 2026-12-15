package com.busfleet.tms.booking;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;

/** A stretch of a trip, from stop {@code fromSeq} (boarding) up to but excluding stop {@code toSeq}. */
public record Segment(int fromSeq, int toSeq) {

	public void validate(int stopCount, boolean resaleEnabled) {
		if (fromSeq < 1 || toSeq > stopCount || fromSeq >= toSeq) {
			throw new ApiException(ErrorCode.INVALID_SEGMENT, "Invalid segment " + fromSeq + "-" + toSeq);
		}
		if (!resaleEnabled && (fromSeq != 1 || toSeq != stopCount)) {
			throw new ApiException(ErrorCode.INVALID_SEGMENT, "Only full-route tickets are sold");
		}
	}
}
