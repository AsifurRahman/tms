package com.busfleet.tms.cash;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** SQL on cash_closing and the sales/refund totals behind it. Every statement filters by tenant explicitly; RLS enforces it again. */
@Repository
class CashRepository {

	/** Takings and payouts for one counter over one period. */
	record Totals(long salesPoisha, int ticketCount, long refundsPoisha, int refundCount) {
		long expectedPoisha() {
			return salesPoisha - refundsPoisha;
		}
	}

	private static final String CLOSING_COLUMNS = """
			id, counter_id, period_start, period_end, expected_poisha, actual_poisha, difference_poisha,
			supersedes_id""";

	private final JdbcClient jdbc;

	CashRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	Optional<String> counterName(UUID counterId) {
		return jdbc.sql("select name from counter where id = :id and tenant_id = :tenantId")
				.param("id", counterId).param("tenantId", TenantContext.required()).query(String.class).optional();
	}

	/** End of the latest closing; corrections share their original's period so they never move it. */
	Instant lastPeriodEnd(UUID counterId) {
		return jdbc.sql("""
				select coalesce(max(period_end), 'epoch'::timestamptz) from cash_closing where tenant_id = :tenantId and counter_id = :counter""")
				.param("tenantId", TenantContext.required()).param("counter", counterId)
				.query((rs, n) -> rs.getTimestamp(1).toInstant()).single();
	}

	/** Sales and refunds with {@code start < timestamp <= end}. */
	Totals totals(UUID counterId, Instant start, Instant end) {
		UUID tenant = TenantContext.required();
		var sales = jdbc.sql("""
				select coalesce(sum(fare_poisha), 0) as total, count(*) as n from ticket
				where tenant_id = :tenantId and sold_by_counter = :counter and sold_at > :start and sold_at <= :end""")
				.param("tenantId", tenant).param("counter", counterId).param("start", Timestamp.from(start))
				.param("end", Timestamp.from(end)).query((rs, n) -> new long[] { rs.getLong("total"), rs.getLong("n") })
				.single();
		var refunds = jdbc.sql("""
				select coalesce(sum(amount_poisha), 0) as total, count(*) as n from refund
				where tenant_id = :tenantId and paid_by_counter = :counter and created_at > :start
				  and created_at <= :end""")
				.param("tenantId", tenant).param("counter", counterId).param("start", Timestamp.from(start))
				.param("end", Timestamp.from(end)).query((rs, n) -> new long[] { rs.getLong("total"), rs.getLong("n") })
				.single();
		return new Totals(sales[0], (int) sales[1], refunds[0], (int) refunds[1]);
	}

	void insertClosing(CashClosing c, UUID closedBy, Instant createdAt) {
		jdbc.sql("""
				insert into cash_closing (id, tenant_id, counter_id, period_start, period_end, expected_poisha,
				                          actual_poisha, difference_poisha, closed_by, supersedes_id, created_at)
				values (:id, :tenantId, :counter, :start, :end, :expected, :actual, :difference, :by, :supersedes,
				        :createdAt)""")
				.param("id", c.id()).param("tenantId", TenantContext.required()).param("counter", c.counterId())
				.param("start", Timestamp.from(c.periodStart())).param("end", Timestamp.from(c.periodEnd()))
				.param("expected", c.expectedPoisha()).param("actual", c.actualPoisha())
				.param("difference", c.differencePoisha()).param("by", closedBy)
				.param("supersedes", c.supersedesId()).param("createdAt", Timestamp.from(createdAt)).update();
	}

	Optional<CashClosing> find(UUID id) {
		return jdbc.sql("select " + CLOSING_COLUMNS + " from cash_closing where id = :id and tenant_id = :tenantId")
				.param("id", id).param("tenantId", TenantContext.required()).query(CashRepository::map).optional();
	}

	boolean isSuperseded(UUID id) {
		return jdbc.sql("select count(*) from cash_closing where supersedes_id = :id and tenant_id = :tenantId")
				.param("id", id).param("tenantId", TenantContext.required()).query(Long.class).single() > 0;
	}

	/** Rows whose period_end falls in [from, to); a null counter means every counter. */
	List<CashClosing> closingsEnding(Instant from, Instant to, UUID counterId) {
		return jdbc.sql("select " + CLOSING_COLUMNS + """
				 from cash_closing
				where tenant_id = :tenantId and period_end >= :from and period_end < :to
				  and (cast(:counter as uuid) is null or counter_id = :counter)
				order by period_end, created_at, supersedes_id is not null""")
				.param("tenantId", TenantContext.required()).param("from", Timestamp.from(from))
				.param("to", Timestamp.from(to)).param("counter", counterId, java.sql.Types.OTHER)
				.query(CashRepository::map).list();
	}

	private static CashClosing map(ResultSet rs, int n) throws SQLException {
		return new CashClosing(rs.getObject("id", UUID.class), rs.getObject("counter_id", UUID.class),
				rs.getTimestamp("period_start").toInstant(), rs.getTimestamp("period_end").toInstant(),
				rs.getLong("expected_poisha"), rs.getLong("actual_poisha"), rs.getLong("difference_poisha"),
				rs.getObject("supersedes_id", UUID.class));
	}
}
