package com.busfleet.tms.demo;

import java.time.Clock;
import java.util.function.IntConsumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.context.ApplicationContext;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

/** Resets both demo tenants as of now, then ends the process (exit code 0, or 1 if the reset failed). */
@Component
@Profile("reset-demo")
class DemoResetRunner implements ApplicationRunner {

	private static final Logger log = LoggerFactory.getLogger(DemoResetRunner.class);

	private final DemoSeeder seeder;
	private final Clock clock;
	private final IntConsumer exit;

	@Autowired
	DemoResetRunner(DemoSeeder seeder, Clock clock, ApplicationContext context) {
		this(seeder, clock, code -> System.exit(SpringApplication.exit(context, () -> code)));
	}

	/** Seam for tests: {@code exit} receives the exit code instead of the JVM being stopped. */
	DemoResetRunner(DemoSeeder seeder, Clock clock, IntConsumer exit) {
		this.seeder = seeder;
		this.clock = clock;
		this.exit = exit;
	}

	@Override
	public void run(ApplicationArguments args) {
		int code = 0;
		try {
			seeder.resetAll(clock.instant());
			log.info("Demo tenants reset");
		}
		catch (RuntimeException e) {
			log.error("Demo reset failed; nothing was changed", e);
			code = 1;
		}
		exit.accept(code);
	}
}
