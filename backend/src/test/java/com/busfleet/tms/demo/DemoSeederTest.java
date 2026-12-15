package com.busfleet.tms.demo;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestDatabase;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class DemoSeederTest {

	@Autowired
	MutableClock clock;

	@BeforeEach
	void baseline() {
		DemoFixture.resetAt(clock);
	}

	@AfterAll
	static void removeDemoTenants() {
		var jdbc = TestDatabase.ownerJdbc();
		DemoFixture.seeder().deleteAll();
		assertThat(jdbc.sql("select count(*) from tenant where is_demo").query(Long.class).single()).isZero();
	}

	long count(String table, UUID tenant) {
		return TestDatabase.ownerJdbc().sql("select count(*) from " + table + " where tenant_id = :t")
				.param("t", tenant).query(Long.class).single();
	}

	@Test
	void seedCreatesDemoOperator() {
		UUID t = DemoSeeder.DEMO_TENANT;
		assertThat(count("counter", t)).isEqualTo(2);
		assertThat(count("app_user", t)).isEqualTo(5);
		assertThat(count("route_stop", t)).isEqualTo(4);
		assertThat(count("fare", t)).isEqualTo(6);
		assertThat(count("seat", t)).isEqualTo(40);
		assertThat(count("bus", t)).isEqualTo(2);
		assertThat(count("trip", t)).isEqualTo(7);
		var tenant = TestDatabase.ownerJdbc().sql("select name, ticket_prefix, is_demo from tenant where id = :t")
				.param("t", t).query().singleRow();
		assertThat(tenant).containsEntry("name", "Demo Paribahan").containsEntry("ticket_prefix", "DP")
				.containsEntry("is_demo", true);
		assertThat(TestDatabase.ownerJdbc().sql("select stop_name_bn from route_stop where tenant_id = :t and seq = 4")
				.param("t", t).query(String.class).single()).isEqualTo("চট্টগ্রাম");
	}

	@Test
	void seedCreatesSecondTenant() {
		UUID t = DemoSeeder.TEST_TENANT;
		assertThat(count("app_user", t)).isEqualTo(1);
		assertThat(count("bus", t)).isEqualTo(1);
		assertThat(count("trip", t)).isEqualTo(1);
	}

	@Test
	void relativeTripsAreAheadOfNow() {
		var departures = TestDatabase.ownerJdbc()
				.sql("select departs_at from trip where tenant_id = :t order by departs_at")
				.param("t", DemoSeeder.DEMO_TENANT)
				.query((rs, n) -> rs.getTimestamp(1).toInstant()).list();
		assertThat(departures.getFirst()).isEqualTo(Instant.parse("2026-12-16T05:00:00Z"));
		assertThat(departures).contains(Instant.parse("2026-12-17T10:00:00Z"),
				Instant.parse("2026-12-17T01:00:00Z"), Instant.parse("2026-12-17T08:00:00Z"),
				Instant.parse("2026-12-17T16:00:00Z"));
	}

	@Test
	void resetIsRepeatable() {
		long otherTrips = count("trip", DemoSeeder.TEST_TENANT);
		DemoSeeder seeder = DemoFixture.seeder();
		seeder.reset(DemoSeeder.DEMO_TENANT, DemoFixture.BASELINE);
		seeder.reset(DemoSeeder.DEMO_TENANT, DemoFixture.BASELINE);
		UUID t = DemoSeeder.DEMO_TENANT;
		assertThat(count("counter", t)).isEqualTo(2);
		assertThat(count("app_user", t)).isEqualTo(5);
		assertThat(count("fare", t)).isEqualTo(6);
		assertThat(count("seat", t)).isEqualTo(40);
		assertThat(count("trip", t)).isEqualTo(7);
		assertThat(count("trip", DemoSeeder.TEST_TENANT)).isEqualTo(otherTrips);
		assertThat(count("app_user", DemoSeeder.TEST_TENANT)).isEqualTo(1);
	}

	@Test
	void resetRefusesNonDemoTenant() {
		UUID real = UUID.randomUUID();
		var jdbc = TestDatabase.ownerJdbc();
		jdbc.sql("insert into tenant(id, name, ticket_prefix, is_demo) values (:id, 'Real', :p, false)")
				.param("id", real).param("p", UUID.randomUUID().toString().substring(0, 4).toUpperCase()).update();
		try {
			assertThatThrownBy(() -> DemoFixture.seeder().reset(real, DemoFixture.BASELINE))
					.isInstanceOf(IllegalStateException.class);
			assertThat(jdbc.sql("select count(*) from tenant where id = :id").param("id", real)
					.query(Long.class).single()).isEqualTo(1);
		}
		finally {
			jdbc.sql("delete from tenant where id = :id").param("id", real).update();
		}
	}
}
