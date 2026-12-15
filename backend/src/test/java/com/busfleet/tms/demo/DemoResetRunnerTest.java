package com.busfleet.tms.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class DemoResetRunnerTest {

	static final Instant NOW = Instant.parse("2026-12-16T04:00:00Z");
	final DemoSeeder seeder = mock(DemoSeeder.class);
	final List<Integer> exits = new ArrayList<>();
	final DemoResetRunner runner = new DemoResetRunner(seeder, Clock.fixed(NOW, ZoneOffset.UTC), exits::add);

	@Test
	void resetsThenRequestsExitZero() {
		runner.run(null);
		verify(seeder).resetAll(NOW);
		assertThat(exits).containsExactly(0);
	}

	@Test
	void failedResetRequestsNonZeroExit() {
		doThrow(new IllegalStateException("boom")).when(seeder).resetAll(NOW);
		runner.run(null);
		assertThat(exits).containsExactly(1);
	}
}
