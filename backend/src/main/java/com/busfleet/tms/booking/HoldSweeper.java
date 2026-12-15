package com.busfleet.tms.booking;

import java.sql.Timestamp;
import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Expires lapsed holds across all tenants through the SECURITY DEFINER function (no tenant context here). */
@Component
@ConditionalOnProperty(name = "tms.sweeper.enabled", havingValue = "true", matchIfMissing = true)
public class HoldSweeper {

	private final JdbcClient jdbc;
	private final Clock clock;

	public HoldSweeper(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	@Scheduled(fixedDelay = 30000)
	public void sweep() {
		jdbc.sql("select expire_stale_holds(:now)").param("now", Timestamp.from(clock.instant()))
				.query(Integer.class).single();
	}
}
