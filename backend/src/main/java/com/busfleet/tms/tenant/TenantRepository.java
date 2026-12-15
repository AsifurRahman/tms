package com.busfleet.tms.tenant;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class TenantRepository {

	private final JdbcClient jdbc;

	public TenantRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Settings of the current tenant: filtered explicitly by tenant id, and row-level security enforces it again. */
	public TenantSettings current() {
		java.util.UUID tenantId = TenantContext.current()
				.orElseThrow(() -> new IllegalStateException("No tenant in context"));
		return jdbc.sql("""
				select id, name, ticket_prefix, segment_resale_enabled, hold_minutes, quota_cutoff_minutes,
				       refund_approval_limit_poisha, is_demo
				from tenant
				where id = :id
				""")
				.param("id", tenantId)
				.query((rs, n) -> new TenantSettings(rs.getObject("id", java.util.UUID.class), rs.getString("name"),
						rs.getString("ticket_prefix"), rs.getBoolean("segment_resale_enabled"),
						rs.getInt("hold_minutes"), rs.getInt("quota_cutoff_minutes"),
						rs.getLong("refund_approval_limit_poisha"), rs.getBoolean("is_demo")))
				.single();
	}
}
