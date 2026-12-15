package com.busfleet.tms.sms;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SmsLogRepository {

	private final JdbcClient jdbc;

	public SmsLogRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insert(UUID ticketId, String phone, String body, String provider, boolean sent, long costPoisha,
			Instant now) {
		jdbc.sql("""
				insert into sms_log (id, tenant_id, ticket_id, phone, body, provider, status, cost_poisha, created_at)
				values (:id, :tenantId, :ticket, :phone, :body, :provider, :status, :cost, :now)""")
				.param("id", UUID.randomUUID()).param("tenantId", TenantContext.required())
				.param("ticket", ticketId).param("phone", phone).param("body", body).param("provider", provider)
				.param("status", sent ? "SENT" : "FAILED").param("cost", costPoisha)
				.param("now", Timestamp.from(now)).update();
	}
}
