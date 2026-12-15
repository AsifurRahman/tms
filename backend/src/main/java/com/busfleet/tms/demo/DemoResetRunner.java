package com.busfleet.tms.demo;

import java.time.Clock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Resets both demo tenants as of now, then lets the non-web application exit. */
@Component
@Profile("reset-demo")
class DemoResetRunner implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(DemoResetRunner.class);

	private final DemoSeeder seeder;
	private final Clock clock;

	DemoResetRunner(DemoSeeder seeder, Clock clock) {
		this.seeder = seeder;
		this.clock = clock;
	}

	@Override
	public void run(ApplicationArguments args) {
		seeder.resetAll(clock.instant());
		log.info("Demo tenants reset");
	}
}
