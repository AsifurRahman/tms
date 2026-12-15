package com.busfleet.tms.booking;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** SQL on refund and cancellation_policy. Every statement filters by tenant explicitly; RLS enforces it again. */
@Repository
public class RefundRepository {

	private final JdbcClient jdbc;

	public RefundRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public List<RefundPolicy.Band> bands() {
		return jdbc.sql("""
				select min_minutes_before, max_minutes_before, refund_percent
				from cancellation_policy where tenant_id = :tenantId order by min_minutes_before desc""")
				.param("tenantId", TenantContext.required())
				.query((rs, n) -> new RefundPolicy.Band(rs.getInt("min_minutes_before"),
						rs.getObject("max_minutes_before", Integer.class), rs.getInt("refund_percent")))
				.list();
	}

	public void insert(UUID id, UUID ticketId, long amountPoisha, int percent, String reason, UUID requestedBy,
			UUID paidByCounter, Instant now) {
		jdbc.sql("""
				insert into refund (id, tenant_id, ticket_id, amount_poisha, percent, reason, requested_by,
				                    paid_by_counter, status, created_at)
				values (:id, :tenantId, :ticket, :amount, :percent, :reason, :by, :counter, 'PAID', :now)""")
				.param("id", id).param("tenantId", TenantContext.required()).param("ticket", ticketId)
				.param("amount", amountPoisha).param("percent", percent).param("reason", reason)
				.param("by", requestedBy).param("counter", paidByCounter).param("now", Timestamp.from(now))
				.update();
	}
}
