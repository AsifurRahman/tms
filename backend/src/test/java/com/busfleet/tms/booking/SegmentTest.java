package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import org.junit.jupiter.api.Test;

class SegmentTest {

	@Test
	void rejectsReversed() {
		assertInvalid(new Segment(3, 2), 4, true);
	}

	@Test
	void rejectsOutOfRange() {
		assertInvalid(new Segment(0, 2), 4, true);
		assertInvalid(new Segment(1, 5), 4, true);
	}

	@Test
	void resaleOffRequiresFullRoute() {
		assertInvalid(new Segment(1, 2), 4, false);
		assertThatCode(() -> new Segment(1, 4).validate(4, false)).doesNotThrowAnyException();
	}

	private static void assertInvalid(Segment seg, int stops, boolean resale) {
		assertThatThrownBy(() -> seg.validate(stops, resale)).isInstanceOf(ApiException.class)
				.extracting(e -> ((ApiException) e).code()).isEqualTo(ErrorCode.INVALID_SEGMENT);
	}
}
