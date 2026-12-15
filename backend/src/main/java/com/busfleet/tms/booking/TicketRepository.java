package com.busfleet.tms.booking;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** All SQL on ticket. Every statement filters by tenant explicitly; row-level security enforces it again. */
@Repository
public class TicketRepository {

	/** Ticket plus the lookups it is displayed with; status comes from the allocation (SOLD or CANCELLED). */
	private static final String SELECT = """
			select t.id, t.ticket_no, t.trip_id, t.seat_no, t.from_seq, t.to_seq, bs.stop_name as boarding_stop,
			       ds.stop_name as dropping_stop,
			       tr.departs_at + bs.minutes_from_origin * interval '1 minute' as boarding_departs_at,
			       t.passenger_name, t.passenger_phone, t.fare_poisha, c.name as counter_name, t.sold_at,
			       case when sa.status = 'SOLD' then 'SOLD' else 'CANCELLED' end as status
			from ticket t
			join seat_allocation sa on sa.id = t.allocation_id and sa.tenant_id = :tenantId
			join trip tr on tr.id = t.trip_id and tr.tenant_id = :tenantId
			join route_stop bs on bs.route_id = tr.route_id and bs.seq = t.from_seq and bs.tenant_id = :tenantId
			join route_stop ds on ds.route_id = tr.route_id and ds.seq = t.to_seq and ds.tenant_id = :tenantId
			left join counter c on c.id = t.sold_by_counter and c.tenant_id = :tenantId
			where t.tenant_id = :tenantId and""";

	private final JdbcClient jdbc;

	public TicketRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public void insert(UUID id, UUID allocationId, String ticketNo, UUID tripId, String seatNo, Segment seg,
			String passengerName, String passengerPhone, long farePoisha, UUID soldByUser, UUID soldByCounter,
			Instant soldAt) {
		jdbc.sql("""
				insert into ticket (id, tenant_id, allocation_id, ticket_no, trip_id, seat_no, from_seq, to_seq,
				                    passenger_name, passenger_phone, fare_poisha, sold_by_user, sold_by_counter, sold_at)
				values (:id, :tenantId, :allocation, :ticketNo, :trip, :seat, :from, :to, :name, :phone, :fare,
				        :user, :counter, :soldAt)""")
				.param("id", id).param("tenantId", TenantContext.required()).param("allocation", allocationId)
				.param("ticketNo", ticketNo).param("trip", tripId).param("seat", seatNo)
				.param("from", seg.fromSeq()).param("to", seg.toSeq())
				.param("name", passengerName).param("phone", passengerPhone).param("fare", farePoisha)
				.param("user", soldByUser).param("counter", soldByCounter).param("soldAt", Timestamp.from(soldAt))
				.update();
	}

	public Optional<Ticket> find(UUID id) {
		return jdbc.sql(SELECT + " t.id = :id").param("tenantId", TenantContext.required()).param("id", id)
				.query((rs, n) -> map(rs)).optional();
	}

	public Optional<Ticket> findByNo(String ticketNo) {
		return jdbc.sql(SELECT + " t.ticket_no = :ticketNo").param("tenantId", TenantContext.required())
				.param("ticketNo", ticketNo).query((rs, n) -> map(rs)).optional();
	}

	public UUID allocationId(UUID ticketId) {
		return jdbc.sql("select allocation_id from ticket where id = :id and tenant_id = :tenantId")
				.param("id", ticketId).param("tenantId", TenantContext.required()).query(UUID.class).single();
	}

	private static Ticket map(java.sql.ResultSet rs) throws java.sql.SQLException {
		return new Ticket(rs.getObject("id", UUID.class), rs.getString("ticket_no"),
				rs.getObject("trip_id", UUID.class), rs.getString("seat_no"), rs.getInt("from_seq"),
				rs.getInt("to_seq"), rs.getString("boarding_stop"), rs.getString("dropping_stop"),
				rs.getTimestamp("boarding_departs_at").toInstant(), rs.getString("passenger_name"),
				rs.getString("passenger_phone"), rs.getLong("fare_poisha"), rs.getString("counter_name"),
				rs.getTimestamp("sold_at").toInstant(), rs.getString("status"));
	}
}
