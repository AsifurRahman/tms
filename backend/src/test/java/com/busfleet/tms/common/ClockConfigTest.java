package com.busfleet.tms.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import org.junit.jupiter.api.Test;

class ClockConfigTest {

	@Test
	void instantsHaveNoSubMicrosecondNanos() {
		Clock clock = new ClockConfig().clock();
		for (int i = 0; i < 1000; i++) {
			assertThat(clock.instant().getNano() % 1000).isZero();
		}
	}
}
