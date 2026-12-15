package com.busfleet.tms.audit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.busfleet.tms.demo.DemoSeeder;
import com.busfleet.tms.identity.Role;
import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestDatabase;
import com.busfleet.tms.tenant.TenantContext;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@IntegrationTest
class AuditLogTest {

	@Autowired
	AuditService audit;

	@Autowired
	PlatformTransactionManager txManager;

	@Autowired
	JdbcClient appJdbc;

	@Autowired
	MutableClock clock;

	UUID userId;

	UUID entityId = UUID.randomUUID();

	@BeforeEach
	void actAsCounterman() {
		DemoFixture.resetAt(clock);
		userId = TestDatabase.ownerJdbc().sql("select id from app_user where phone = '01700000003'")
				.query(UUID.class).single();
		Jwt jwt = Jwt.withTokenValue("t").header("alg", "none").subject(userId.toString())
				.claim("tid", DemoSeeder.DEMO_TENANT.toString()).claim("role", Role.COUNTERMAN.name())
				.issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60)).build();
		SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(jwt, null));
	}

	@AfterEach
	void clearSecurity() {
		SecurityContextHolder.clearContext();
	}

	@AfterAll
	static void removeDemoTenants() {
		DemoFixture.seeder().deleteAll();
	}

	private void recordSale() {
		TenantContext.callAs(DemoSeeder.DEMO_TENANT, () -> new TransactionTemplate(txManager).execute(s -> {
			audit.record(AuditAction.TICKET_SOLD, "ticket", entityId, null, Map.of("seat", "A1", "fare", 40000));
			return null;
		}));
	}

	@Test
	void recordWritesRow() {
		recordSale();
		var row = TestDatabase.ownerJdbc().sql("""
				select user_id, tenant_id, action, entity_type, before_json is null as no_before,
				       after_json ->> 'seat' as seat, at from audit_log where entity_id = :e""")
				.param("e", entityId).query().singleRow();
		assertThat(row.get("user_id")).isEqualTo(userId);
		assertThat(row.get("tenant_id")).isEqualTo(DemoSeeder.DEMO_TENANT);
		assertThat(row.get("action")).isEqualTo("TICKET_SOLD");
		assertThat(row.get("entity_type")).isEqualTo("ticket");
		assertThat(row.get("no_before")).isEqualTo(true);
		assertThat(row.get("seat")).isEqualTo("A1");
		assertThat(((java.sql.Timestamp) row.get("at")).toInstant()).isEqualTo(DemoFixture.BASELINE);
	}

	@Test
	void appRoleCannotUpdateAudit() {
		recordSale();
		assertThatThrownBy(() -> TenantContext.callAs(DemoSeeder.DEMO_TENANT,
				() -> new TransactionTemplate(txManager).execute(s -> appJdbc
						.sql("update audit_log set action = 'X' where entity_id = :e").param("e", entityId).update())))
				.rootCause().hasMessageContaining("permission denied");
	}

	@Test
	void appRoleCannotDeleteAudit() {
		recordSale();
		assertThatThrownBy(() -> TenantContext.callAs(DemoSeeder.DEMO_TENANT,
				() -> new TransactionTemplate(txManager).execute(s -> appJdbc
						.sql("delete from audit_log where entity_id = :e").param("e", entityId).update())))
				.rootCause().hasMessageContaining("permission denied");
	}

	@Test
	void recordOutsideTransactionFails() {
		assertThatThrownBy(() -> audit.record(AuditAction.CASH_CLOSED, "closing", entityId, null, null))
				.isInstanceOf(IllegalTransactionStateException.class);
	}
}
