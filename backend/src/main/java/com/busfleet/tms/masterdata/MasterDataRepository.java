package com.busfleet.tms.masterdata;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.tenant.TenantContext;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/** Read access to the current tenant's master data: every query filters on the tenant id explicitly, and row-level security enforces it again. */
@Repository
@Transactional(readOnly = true)
public class MasterDataRepository {

	private final JdbcClient jdbc;

	public MasterDataRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public List<RouteStop> stops(UUID routeId) {
		return jdbc.sql("""
				select route_id, seq, stop_name, stop_name_bn, minutes_from_origin
				from route_stop where route_id = :route and tenant_id = :tenantId order by seq""")
				.param("tenantId", TenantContext.required())
				.param("route", routeId)
				.query((rs, n) -> new RouteStop(rs.getObject("route_id", UUID.class), rs.getInt("seq"),
						rs.getString("stop_name"), rs.getString("stop_name_bn"), rs.getInt("minutes_from_origin")))
				.list();
	}

	public List<Seat> seats(UUID layoutId) {
		return jdbc.sql("""
				select layout_id, seat_no, row_no, col_no
				from seat where layout_id = :layout and tenant_id = :tenantId order by row_no, col_no""")
				.param("tenantId", TenantContext.required())
				.param("layout", layoutId)
				.query((rs, n) -> new Seat(rs.getObject("layout_id", UUID.class), rs.getString("seat_no"),
						rs.getInt("row_no"), rs.getInt("col_no")))
				.list();
	}

	public Optional<Trip> trip(UUID tripId) {
		return jdbc.sql("""
				select id, route_id, bus_id, departs_at, driver_staff_id, supervisor_staff_id, status
				from trip where id = :id and tenant_id = :tenantId""")
				.param("tenantId", TenantContext.required())
				.param("id", tripId)
				.query((rs, n) -> new Trip(rs.getObject("id", UUID.class), rs.getObject("route_id", UUID.class),
						rs.getObject("bus_id", UUID.class), rs.getTimestamp("departs_at").toInstant(),
						rs.getObject("driver_staff_id", UUID.class), rs.getObject("supervisor_staff_id", UUID.class),
						TripStatus.valueOf(rs.getString("status"))))
				.optional();
	}

	public Bus bus(UUID busId) {
		return jdbc.sql("select id, registration_no, layout_id, bus_type from bus where id = :id and tenant_id = :tenantId")
				.param("tenantId", TenantContext.required())
				.param("id", busId)
				.query((rs, n) -> new Bus(rs.getObject("id", UUID.class), rs.getString("registration_no"),
						rs.getObject("layout_id", UUID.class), BusType.valueOf(rs.getString("bus_type"))))
				.optional()
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Bus not found"));
	}
}
