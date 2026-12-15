package com.busfleet.tms.masterdata;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.common.ApiException;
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
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Proves the application-level tenant filter on its own. The outer transaction starts as Demo, so RLS would
 * allow Demo rows; the repositories then run with the context switched to Test Paribahan and the explicit
 * {@code tenant_id} filter alone must hide the Demo rows.
 */
@IntegrationTest
class MasterDataTenantFilterTest {

	@Autowired
	MasterDataRepository masterData;

	@Autowired
	FareService fares;

	@Autowired
	PlatformTransactionManager txManager;

	@Autowired
	MutableClock clock;

	UUID trip;
	UUID route;
	UUID bus;
	UUID layout;

	@BeforeEach
	void baseline() {
		DemoFixture.resetAt(clock);
		var jdbc = TestDatabase.ownerJdbc();
		var row = jdbc.sql("select t.id, t.route_id, t.bus_id, b.layout_id from trip t join bus b on b.id = t.bus_id "
				+ "where t.tenant_id = :t limit 1").param("t", DemoSeeder.DEMO_TENANT)
				.query((rs, n) -> new UUID[] { rs.getObject(1, UUID.class), rs.getObject(2, UUID.class),
						rs.getObject(3, UUID.class), rs.getObject(4, UUID.class) })
				.single();
		trip = row[0];
		route = row[1];
		bus = row[2];
		layout = row[3];
	}

	@AfterAll
	static void cleanup() {
		DemoFixture.seeder().deleteAll();
	}

	/** Runs as Test Paribahan inside a transaction that RLS-wise belongs to Demo. */
	private void asTestInsideDemoTransaction(Runnable work) {
		TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> new TransactionTemplate(txManager).execute(status -> {
			TenantContext.callAs(DemoSeeder.TEST_TENANT, () -> {
				work.run();
				return null;
			});
			status.setRollbackOnly(); // the ApiExceptions above mark the shared transaction rollback-only
			return null;
		}));
	}

	@Test
	void sanityDemoRowsVisibleAsDemo() {
		TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> {
			assertThat(masterData.trip(trip)).isPresent();
			assertThat(fares.fare(route, BusType.NON_AC, 2, 4)).isEqualTo(40000);
			return null;
		});
	}

	@Test
	void appFilterHidesOtherTenantRowsEvenWhenRlsAllowsThem() {
		asTestInsideDemoTransaction(() -> {
			assertThat(masterData.trip(trip)).isEmpty();
			assertThat(masterData.stops(route)).isEmpty();
			assertThat(masterData.seats(layout)).isEmpty();
			assertThatThrownBy(() -> masterData.bus(bus)).isInstanceOf(ApiException.class);
			assertThatThrownBy(() -> fares.fare(route, BusType.NON_AC, 2, 4)).isInstanceOf(ApiException.class);
		});
	}

	@Test
	void missingTenantContextFailsInsteadOfQueryingUnfiltered() {
		assertThatThrownBy(() -> masterData.trip(trip)).isInstanceOf(IllegalStateException.class);
	}
}
