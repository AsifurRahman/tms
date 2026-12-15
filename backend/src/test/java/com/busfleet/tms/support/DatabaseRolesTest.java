package com.busfleet.tms.support;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;

@IntegrationTest
class DatabaseRolesTest {

	@Autowired
	JdbcClient jdbc;

	@Autowired
	MutableClock clock;

	@Test
	void appRoleIsNotSuperuserAndDoesNotBypassRls() {
		Map<String, Object> row = jdbc.sql(
				"select current_user as who, rolsuper, rolbypassrls from pg_roles where rolname = current_user")
				.query().singleRow();

		assertThat(row.get("who")).isEqualTo("tms_app");
		assertThat(row.get("rolsuper")).isEqualTo(false);
		assertThat(row.get("rolbypassrls")).isEqualTo(false);
	}

	@Test
	void clockIsMutable() {
		Instant target = Instant.parse("2026-12-16T00:00:00Z");
		clock.set(target);
		assertThat(clock.instant()).isEqualTo(target);
	}

	@Test
	void ownerJdbcConnectsAsOwner() {
		String who = TestDatabase.ownerJdbc().sql("select current_user").query(String.class).single();
		assertThat(who).isEqualTo("tms_owner");
		String viaDataSource = JdbcClient.create(TestDatabase.ownerDataSource()).sql("select current_user")
				.query(String.class).single();
		assertThat(viaDataSource).isEqualTo("tms_owner");
		assertThat(TestDatabase.ownerJdbc()).isSameAs(TestDatabase.ownerJdbc());
	}
}
