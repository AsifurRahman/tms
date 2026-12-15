package com.busfleet.tms.tenant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.TestDatabase;
import java.util.UUID;
import java.util.function.Supplier;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@IntegrationTest
class RowLevelSecurityTest {

	@Autowired
	JdbcClient jdbc;

	@Autowired
	PlatformTransactionManager transactionManager;

	@Autowired
	TenantRepository tenantRepository;

	UUID tenantA;
	UUID tenantB;

	@BeforeEach
	void createTenants() {
		tenantA = UUID.randomUUID();
		tenantB = UUID.randomUUID();
		insertOwner(tenantA, "Tenant A", "TA" + suffix());
		insertOwner(tenantB, "Tenant B", "TB" + suffix());
	}

	@AfterEach
	void deleteTenants() {
		TestDatabase.ownerJdbc().sql("delete from tenant where id in (:a, :b)").param("a", tenantA)
				.param("b", tenantB).update();
	}

	@Test
	void seesOnlyOwnTenantRow() {
		var ids = inTransactionAs(tenantA, () -> jdbc.sql("select id from tenant").query(UUID.class).list());
		assertThat(ids).containsExactly(tenantA);
		Long count = inTransactionAs(tenantA, () -> jdbc.sql("select count(*) from tenant").query(Long.class).single());
		assertThat(count).isEqualTo(1);
	}

	@Test
	void seesNothingWithoutTenant() {
		Long count = new TransactionTemplate(transactionManager)
				.execute(s -> jdbc.sql("select count(*) from tenant").query(Long.class).single());
		assertThat(count).isEqualTo(0);
	}

	@Test
	void cannotInsertRowForOtherTenant() {
		assertThatThrownBy(() -> inTransactionAs(tenantA, () -> jdbc
				.sql("insert into tenant(id, name, ticket_prefix) values (:id, 'Evil', :p)")
				.param("id", tenantB).param("p", "X" + suffix()).update()))
				.rootCause().hasMessageContaining("row-level security");
	}

	@Test
	void settingIsTransactionLocal() {
		inTransactionAs(tenantA, () -> jdbc.sql("select count(*) from tenant").query(Long.class).single());
		Long count = new TransactionTemplate(transactionManager)
				.execute(s -> jdbc.sql("select count(*) from tenant").query(Long.class).single());
		assertThat(count).isEqualTo(0);
	}

	@Test
	void currentReturnsOwnTenantSettings() {
		TenantSettings s = inTransactionAs(tenantA, tenantRepository::current);
		assertThat(s.tenantId()).isEqualTo(tenantA);
		assertThat(s.name()).isEqualTo("Tenant A");
		assertThat(s.holdMinutes()).isEqualTo(5);
		assertThat(s.quotaCutoffMinutes()).isEqualTo(120);
		assertThat(s.segmentResaleEnabled()).isTrue();
	}

	@Test
	void currentWithoutTenantFails() {
		assertThatThrownBy(tenantRepository::current).isInstanceOf(IllegalStateException.class)
				.hasMessage("No tenant in context");
	}

	private <T> T inTransactionAs(UUID tenant, Supplier<T> work) {
		return TenantContext.callAs(tenant, () -> new TransactionTemplate(transactionManager).execute(s -> work.get()));
	}

	private static String suffix() {
		return UUID.randomUUID().toString().substring(0, 2).toUpperCase();
	}

	private static void insertOwner(UUID id, String name, String prefix) {
		TestDatabase.ownerJdbc().sql("insert into tenant(id, name, ticket_prefix) values (:id, :n, :p)")
				.param("id", id).param("n", name).param("p", prefix).update();
	}
}
