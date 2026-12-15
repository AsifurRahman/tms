package com.busfleet.tms.cash;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.tenant.TenantContext;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Orders sales and refunds against cash closings per counter. Sales and cancellations share the counter row;
 * a closing takes it exclusively. Callers must take the lock first and read the clock afterwards, so a sale
 * committed after a closing can never carry a timestamp inside the period that closing already covered.
 * Sale and refund stamps are read after the lock and assume a forward-moving clock; a closing clamps its own
 * period end to the previous one for the same reason.
 */
@Component
public class CounterLocks {

	private final JdbcClient jdbc;

	public CounterLocks(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Held by a sale or refund; many may hold it at once, but never alongside a closing. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void lockShared(UUID counterId) {
		lock(counterId, "for share");
	}

	/** Held by a closing or correction; waits for in-flight sales and refunds on the counter to commit. */
	@Transactional(propagation = Propagation.MANDATORY)
	public void lockExclusive(UUID counterId) {
		lock(counterId, "for update");
	}

	private void lock(UUID counterId, String mode) {
		boolean found = jdbc.sql("select id from counter where id = :id and tenant_id = :tenantId " + mode)
				.param("id", counterId).param("tenantId", TenantContext.required()).query(UUID.class).optional()
				.isPresent();
		if (!found) {
			throw new ApiException(ErrorCode.NOT_FOUND, "Counter not found");
		}
	}
}
