package com.busfleet.tms.support;

import com.busfleet.tms.demo.DemoSeeder;
import java.time.Instant;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;

/**
 * Demo data for integration tests. Call {@link #resetAt(MutableClock)} at the start of each test (in
 * {@code @BeforeEach}): it pins the clock to {@link #BASELINE} and rebuilds both demo tenants relative to it,
 * so every test starts from identical, deterministic data. Runs as {@code tms_owner} (bypasses RLS).
 */
public final class DemoFixture {

	/** 10:00 in Asia/Dhaka on 2026-12-16. */
	public static final Instant BASELINE = Instant.parse("2026-12-16T04:00:00Z");

	private DemoFixture() {
	}

	public static DemoSeeder seeder() {
		TrackingTaskExecutor.awaitIdle();
		return new DemoSeeder(TestDatabase.ownerDataSource(), PasswordEncoderFactories.createDelegatingPasswordEncoder());
	}

	public static void resetAt(MutableClock clock) {
		clock.set(BASELINE);
		seeder().resetAll(BASELINE);
	}
}
