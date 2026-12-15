package com.busfleet.tms.masterdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.demo.DemoSeeder;
import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestDatabase;
import com.busfleet.tms.tenant.TenantContext;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class FareServiceTest {

	@Autowired
	FareService fares;

	@Autowired
	MasterDataRepository masterData;

	@Autowired
	MutableClock clock;

	UUID route;

	@BeforeEach
	void baseline() {
		DemoFixture.resetAt(clock);
		route = TestDatabase.ownerJdbc().sql("select id from route where tenant_id = :t")
				.param("t", DemoSeeder.DEMO_TENANT).query(UUID.class).single();
	}

	@AfterAll
	static void removeDemoTenants() {
		DemoFixture.seeder().deleteAll();
	}

	@Test
	void fareForCumillaToChattogramIs400Taka() {
		long poisha = TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> fares.fare(route, BusType.NON_AC, 2, 4));
		assertThat(poisha).isEqualTo(40000);
	}

	@Test
	void missingFareIsInvalidSegment() {
		assertThatThrownBy(() -> TenantContext.callAs(DemoSeeder.DEMO_TENANT,
				() -> fares.fare(route, BusType.NON_AC, 3, 2)))
				.isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.code()).isEqualTo(ErrorCode.INVALID_SEGMENT));
	}

	@Test
	void repositoryReadsStopsAndSeatsInOrder() {
		var stops = TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> masterData.stops(route));
		assertThat(stops).extracting(RouteStop::stopName).containsExactly("Dhaka", "Cumilla", "Feni", "Chattogram");
		var layout = TestDatabase.ownerJdbc().sql("select id from seat_layout where tenant_id = :t")
				.param("t", DemoSeeder.DEMO_TENANT).query(UUID.class).single();
		var seats = TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> masterData.seats(layout));
		assertThat(seats).hasSize(40);
		assertThat(seats.getFirst().seatNo()).isEqualTo("A1");
		assertThat(seats.getLast().seatNo()).isEqualTo("J4");
	}
}
