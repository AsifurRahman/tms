package com.busfleet.tms.trip;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.tenant.TenantContext;
import com.busfleet.tms.masterdata.Bus;
import com.busfleet.tms.masterdata.BusType;
import com.busfleet.tms.masterdata.MasterDataRepository;
import com.busfleet.tms.masterdata.Trip;
import com.busfleet.tms.masterdata.TripStatus;
import com.busfleet.tms.tenant.TenantRepository;
import java.sql.Timestamp;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Read-side trip queries: filtered by tenant in SQL and, independently, by row-level security. */
@Component
@Transactional(readOnly = true)
public class TripQueries {

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	private final JdbcClient jdbc;
	private final MasterDataRepository masterData;
	private final TenantRepository tenants;

	public TripQueries(JdbcClient jdbc, MasterDataRepository masterData, TenantRepository tenants) {
		this.jdbc = jdbc;
		this.masterData = masterData;
		this.tenants = tenants;
	}

	/** Trips departing within the given Asia/Dhaka calendar day, earliest first. */
	public List<TripSummary> listByDhakaDate(LocalDate date) {
		Instant from = date.atStartOfDay(DHAKA).toInstant();
		Instant to = date.plusDays(1).atStartOfDay(DHAKA).toInstant();
		return jdbc.sql("""
				select t.id, r.name as route_name, t.departs_at, b.registration_no, b.bus_type, t.status,
				       (select count(*) from seat s where s.layout_id = b.layout_id and s.tenant_id = :tenantId) as seats_total,
				       (select count(distinct sa.seat_no) from seat_allocation sa
				        where sa.trip_id = t.id and sa.tenant_id = :tenantId and sa.status = 'SOLD') as seats_sold
				from trip t
				join route r on r.id = t.route_id and r.tenant_id = :tenantId
				join bus b on b.id = t.bus_id and b.tenant_id = :tenantId
				where t.tenant_id = :tenantId and t.departs_at >= :from and t.departs_at < :to
				order by t.departs_at, t.id""")
				.param("tenantId", TenantContext.required())
				.param("from", Timestamp.from(from))
				.param("to", Timestamp.from(to))
				.query((rs, n) -> new TripSummary(rs.getObject("id", UUID.class), rs.getString("route_name"),
						rs.getTimestamp("departs_at").toInstant(), rs.getString("registration_no"),
						BusType.valueOf(rs.getString("bus_type")), TripStatus.valueOf(rs.getString("status")),
						rs.getInt("seats_total"), rs.getInt("seats_sold")))
				.list();
	}

	public TripDetail detail(UUID tripId) {
		Trip trip = jdbc.sql("""
				select id, route_id, bus_id, departs_at, driver_staff_id, supervisor_staff_id, status
				from trip where id = :id and tenant_id = :tenantId""")
				.param("id", tripId)
				.param("tenantId", TenantContext.required())
				.query((rs, n) -> new Trip(rs.getObject("id", UUID.class), rs.getObject("route_id", UUID.class),
						rs.getObject("bus_id", UUID.class), rs.getTimestamp("departs_at").toInstant(),
						rs.getObject("driver_staff_id", UUID.class), rs.getObject("supervisor_staff_id", UUID.class),
						TripStatus.valueOf(rs.getString("status"))))
				.optional()
				.orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Trip not found"));
		String routeName = jdbc.sql("select name from route where id = :id and tenant_id = :tenantId")
				.param("id", trip.routeId()).param("tenantId", TenantContext.required())
				.query(String.class).single();
		Bus bus = masterData.bus(trip.busId());
		var layout = jdbc.sql("select rows, cols from seat_layout where id = :id and tenant_id = :tenantId")
				.param("id", bus.layoutId()).param("tenantId", TenantContext.required())
				.query((rs, n) -> new int[] { rs.getInt("rows"), rs.getInt("cols") }).single();
		List<TripDetail.StopInfo> stops = masterData.stops(trip.routeId()).stream()
				.map(s -> new TripDetail.StopInfo(s.seq(), s.stopName(), s.stopNameBn(),
						trip.departsAt().plus(Duration.ofMinutes(s.minutesFromOrigin()))))
				.toList();
		List<TripDetail.SeatInfo> seats = masterData.seats(bus.layoutId()).stream()
				.map(s -> new TripDetail.SeatInfo(s.seatNo(), s.rowNo(), s.colNo())).toList();
		return new TripDetail(trip.id(), routeName, trip.departsAt(), trip.status(),
				new TripDetail.BusInfo(bus.id(), bus.registrationNo(), bus.busType()), stops,
				new TripDetail.LayoutInfo(layout[0], layout[1], seats),
				tenants.current().segmentResaleEnabled());
	}
}
