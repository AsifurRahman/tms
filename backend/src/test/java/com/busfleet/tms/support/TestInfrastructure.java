package com.busfleet.tms.support;

import java.time.Instant;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistrar;

/** Wires the shared test database and the mutable clock into the Spring context. */
@TestConfiguration(proxyBeanMethods = false)
public class TestInfrastructure {

	static final String TEST_JWT_SECRET = "test-only-secret-0123456789-0123456789-0123456789-abcdef";

	@Bean
	DynamicPropertyRegistrar databaseProperties() {
		return registry -> {
			registry.add("spring.datasource.url", TestDatabase::appUrl);
			registry.add("spring.datasource.username", () -> TestDatabase.APP_USER);
			registry.add("spring.datasource.password", () -> TestDatabase.APP_PASSWORD);
			registry.add("spring.flyway.user", () -> TestDatabase.OWNER_USER);
			registry.add("spring.flyway.password", () -> TestDatabase.OWNER_PASSWORD);
			registry.add("tms.jwt.secret", () -> TEST_JWT_SECRET);
			registry.add("tms.sweeper.enabled", () -> "false");
		};
	}

	@Bean
	@Primary
	MutableClock testClock() {
		return new MutableClock(Instant.parse("2026-12-16T00:00:00Z"));
	}

	/** Replaces Boot's application executor (it backs off when any Executor bean exists) with a tracked one. */
	@Bean
	TrackingTaskExecutor applicationTaskExecutor() {
		return new TrackingTaskExecutor();
	}

}
