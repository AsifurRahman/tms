package com.busfleet.tms.masterdata;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.tenant.TenantContext;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class FareService {

	private final JdbcClient jdbc;

	public FareService(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Fare in poisha for riding from stop {@code fromSeq} to stop {@code toSeq}; no such fare is an invalid segment. */
	@Transactional(readOnly = true)
	public long fare(UUID routeId, BusType type, int fromSeq, int toSeq) {
		return jdbc.sql("""
				select amount_poisha from fare
				where tenant_id = :tenantId and route_id = :route and bus_type = :type and from_seq = :from and to_seq = :to""")
				.param("tenantId", TenantContext.required()).param("route", routeId).param("type", type.name()).param("from", fromSeq).param("to", toSeq)
				.query(Long.class).optional()
				.orElseThrow(() -> new ApiException(ErrorCode.INVALID_SEGMENT,
						"No fare for stops " + fromSeq + " to " + toSeq));
	}
}
