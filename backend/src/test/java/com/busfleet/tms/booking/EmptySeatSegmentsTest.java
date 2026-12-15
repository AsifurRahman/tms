package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class EmptySeatSegmentsTest {

	@Test
	void nothingSoldIsOneGap() {
		assertThat(EmptySeatSegments.count(List.of(), 4)).isEqualTo(1);
	}

	@Test
	void middleSoldLeavesTwoGaps() {
		assertThat(EmptySeatSegments.count(List.of(new Segment(2, 3)), 4)).isEqualTo(2);
	}

	@Test
	void fullySoldIsZero() {
		assertThat(EmptySeatSegments.count(List.of(new Segment(1, 4)), 4)).isEqualTo(0);
	}

	@Test
	void adjacentSalesLeaveNoGap() {
		assertThat(EmptySeatSegments.count(List.of(new Segment(2, 4), new Segment(1, 2)), 4)).isEqualTo(0);
	}
}
