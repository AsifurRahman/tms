package com.busfleet.tms.common;

import java.time.Clock;
import java.time.Duration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
public class ClockConfig {

	@Bean
	Clock clock() {
		// Microsecond ticks: Java instants then equal what PostgreSQL stores (timestamptz has microsecond precision).
		return Clock.tick(Clock.systemUTC(), Duration.ofNanos(1000));
	}
}
