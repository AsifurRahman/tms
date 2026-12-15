package com.busfleet.tms.booking;

import com.busfleet.tms.tenant.TenantContext;
import com.busfleet.tms.tenant.TenantRepository;
import java.util.Locale;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Gapless per-tenant ticket numbers; the row lock on ticket_sequence serialises concurrent sales. */
@Component
public class TicketNumbers {

	private final JdbcClient jdbc;
	private final TenantRepository tenants;

	public TicketNumbers(JdbcClient jdbc, TenantRepository tenants) {
		this.jdbc = jdbc;
		this.tenants = tenants;
	}

	/** Takes the next number inside the sale transaction, so a failed sale does not burn one. */
	@Transactional(propagation = Propagation.MANDATORY)
	public String next() {
		long n = jdbc.sql("""
				update ticket_sequence set next_value = next_value + 1
				where tenant_id = :tenantId returning next_value - 1""")
				.param("tenantId", TenantContext.required())
				.query(Long.class).optional()
				.orElseThrow(() -> new IllegalStateException("No ticket sequence for tenant"));
		return format(tenants.current().ticketPrefix(), n);
	}

	/** Locale-independent: a Bengali default locale must not produce Bengali digits. */
	static String format(String prefix, long n) {
		return prefix + "-" + String.format(Locale.ROOT, "%06d", n);
	}
}
