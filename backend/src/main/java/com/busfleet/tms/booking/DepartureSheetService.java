package com.busfleet.tms.booking;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.identity.CurrentUser;
import com.busfleet.tms.identity.Role;
import com.busfleet.tms.tenant.TenantContext;
import java.time.Clock;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Builds the departure sheet in four queries: trip header, sold lines, stop count, and seats with their sold segments. */
@Service
@Transactional(readOnly = true)
public class DepartureSheetService {

	private record SoldLine(UUID counterId, DepartureSheet.Line line) {
	}

	private record Header(String routeName, java.time.Instant departsAt, String registrationNo, UUID routeId,
			UUID layoutId, String driverName, String supervisorName) {
	}

	private final JdbcClient jdbc;
	private final Clock clock;

	public DepartureSheetService(JdbcClient jdbc, Clock clock) {
		this.jdbc = jdbc;
		this.clock = clock;
	}

	public DepartureSheet sheet(UUID tripId) {
		Role role = CurrentUser.get().role();
		if (role != Role.COUNTERMAN && role != Role.MANAGER && role != Role.OWNER) {
			throw new ApiException(ErrorCode.FORBIDDEN, "Not allowed to read the departure sheet");
		}
		UUID tenant = TenantContext.required();
		Header h = jdbc.sql("""
				select r.name as route_name, t.departs_at, b.registration_no, t.route_id, b.layout_id,
				       d.name as driver_name, sv.name as supervisor_name
				from trip t
				join route r on r.id = t.route_id and r.tenant_id = :tenantId
				join bus b on b.id = t.bus_id and b.tenant_id = :tenantId
				left join staff d on d.id = t.driver_staff_id and d.tenant_id = :tenantId
				left join staff sv on sv.id = t.supervisor_staff_id and sv.tenant_id = :tenantId
				where t.id = :tripId and t.tenant_id = :tenantId""")
				.param("tripId", tripId).param("tenantId", tenant)
				.query((rs, n) -> new Header(rs.getString("route_name"), rs.getTimestamp("departs_at").toInstant(),
						rs.getString("registration_no"), rs.getObject("route_id", UUID.class),
						rs.getObject("layout_id", UUID.class), rs.getString("driver_name"),
						rs.getString("supervisor_name")))
				.optional().orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Trip not found"));

		List<SoldLine> sold = jdbc.sql("""
				select tk.sold_by_counter as counter_id, tk.seat_no, tk.passenger_name, tk.passenger_phone,
				       bs.stop_name as boarding_stop, ds.stop_name as dropping_stop, c.name as counter_name,
				       tk.fare_poisha
				from ticket tk
				join seat_allocation sa on sa.id = tk.allocation_id and sa.tenant_id = :tenantId
				join seat s on s.seat_no = tk.seat_no and s.layout_id = :layoutId and s.tenant_id = :tenantId
				join route_stop bs on bs.route_id = :routeId and bs.seq = tk.from_seq and bs.tenant_id = :tenantId
				join route_stop ds on ds.route_id = :routeId and ds.seq = tk.to_seq and ds.tenant_id = :tenantId
				left join counter c on c.id = tk.sold_by_counter and c.tenant_id = :tenantId
				where tk.trip_id = :tripId and tk.tenant_id = :tenantId and sa.status = 'SOLD'
				order by s.row_no, s.col_no, tk.from_seq""")
				.param("tripId", tripId).param("tenantId", tenant).param("layoutId", h.layoutId())
				.param("routeId", h.routeId())
				.query((rs, n) -> new SoldLine(rs.getObject("counter_id", UUID.class),
						new DepartureSheet.Line(rs.getString("seat_no"), rs.getString("passenger_name"),
								rs.getString("passenger_phone"), rs.getString("boarding_stop"),
								rs.getString("dropping_stop"), rs.getString("counter_name"),
								rs.getLong("fare_poisha"))))
				.list();
		List<DepartureSheet.Line> lines = sold.stream().map(SoldLine::line).toList();

		// Grouped by counter id; tickets with no counter form one bucket (null name), listed last.
		Map<UUID, long[]> totals = new HashMap<>();
		Map<UUID, String> names = new HashMap<>();
		long totalFare = 0;
		for (SoldLine s : sold) {
			long[] t = totals.computeIfAbsent(s.counterId(), k -> new long[2]);
			t[0]++;
			t[1] += s.line().farePoisha();
			names.put(s.counterId(), s.line().counterName());
			totalFare += s.line().farePoisha();
		}
		List<DepartureSheet.CounterTotal> byCounter = new ArrayList<>();
		totals.forEach((id, t) -> byCounter.add(new DepartureSheet.CounterTotal(names.get(id), (int) t[0], t[1])));
		byCounter.sort(Comparator.comparing(DepartureSheet.CounterTotal::counterName,
				Comparator.nullsLast(Comparator.naturalOrder())));
		return new DepartureSheet(tripId, h.routeName(), h.departsAt(), h.registrationNo(), h.driverName(),
				h.supervisorName(), clock.instant(), lines, byCounter, emptySegments(tripId, h, tenant),
				lines.size(), totalFare);
	}

	private int emptySegments(UUID tripId, Header h, UUID tenant) {
		int stopCount = jdbc.sql("select max(seq) from route_stop where route_id = :routeId and tenant_id = :tenantId")
				.param("routeId", h.routeId()).param("tenantId", tenant).query(Integer.class).single();
		Map<String, List<Segment>> soldBySeat = new HashMap<>();
		jdbc.sql("""
				select seat_no, from_seq, to_seq from seat_allocation
				where trip_id = :tripId and tenant_id = :tenantId and status = 'SOLD'""")
				.param("tripId", tripId).param("tenantId", tenant)
				.query((rs, n) -> {
					soldBySeat.computeIfAbsent(rs.getString("seat_no"), k -> new ArrayList<>())
							.add(new Segment(rs.getInt("from_seq"), rs.getInt("to_seq")));
					return null;
				}).list();
		List<String> seats = jdbc.sql("select seat_no from seat where layout_id = :layoutId and tenant_id = :tenantId")
				.param("layoutId", h.layoutId()).param("tenantId", tenant).query(String.class).list();
		int total = 0;
		for (String seat : seats) {
			total += EmptySeatSegments.count(soldBySeat.getOrDefault(seat, List.of()), stopCount);
		}
		return total;
	}
}
