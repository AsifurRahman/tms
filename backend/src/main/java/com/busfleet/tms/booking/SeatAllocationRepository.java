package com.busfleet.tms.booking;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * All SQL on seat_allocation. Every statement filters by tenant explicitly; row-level security enforces it again.
 * The exclusion constraint is the source of truth for double-booking: a violating insert fails with SQLState 23P01.
 */
@Repository
public class SeatAllocationRepository {

	public record Allocation(UUID id, UUID tripId, String seatNo, int fromSeq, int toSeq, String status,
			UUID heldBy, Instant expiresAt) {
	}

	private final JdbcClient jdbc;

	public SeatAllocationRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/**
	 * Serialises writers on one seat for the rest of the transaction. Without it two overlapping inserts can each
	 * wait on the other's exclusion-constraint check and PostgreSQL aborts one with a deadlock (a 5xx) instead of
	 * the clean SEAT_TAKEN conflict. The constraint remains the source of truth; this only orders the writers.
	 */
	public void lockSeat(UUID tripId, String seatNo) {
		jdbc.sql("select pg_advisory_xact_lock(hashtextextended(:key, 0))")
				.param("key", TenantContext.required() + "/" + tripId + "/" + seatNo)
				.query().singleRow();
	}

	/** Marks this seat's lapsed holds EXPIRED so they cannot block a new insert. */
	public int expireStaleHolds(UUID tripId, String seatNo, Instant now) {
		return jdbc.sql("""
				update seat_allocation set status = 'EXPIRED'
				where tenant_id = :tenantId and trip_id = :trip and seat_no = :seat
				  and status = 'HELD' and expires_at < :now""")
				.param("tenantId", TenantContext.required())
				.param("trip", tripId).param("seat", seatNo).param("now", Timestamp.from(now))
				.update();
	}

	/** Inserts a HELD (with expiry) or SOLD (no expiry) allocation; an overlap fails with SQLState 23P01. */
	public void insert(UUID id, UUID tripId, String seatNo, Segment seg, String status, UUID heldBy, Instant expiresAt,
			Instant now) {
		jdbc.sql("""
				insert into seat_allocation (id, tenant_id, trip_id, seat_no, from_seq, to_seq, status, held_by,
				                             expires_at, created_at)
				values (:id, :tenantId, :trip, :seat, :from, :to, :status, :heldBy, :expires, :now)""")
				.param("id", id).param("tenantId", TenantContext.required())
				.param("trip", tripId).param("seat", seatNo)
				.param("from", seg.fromSeq()).param("to", seg.toSeq())
				.param("status", status).param("heldBy", heldBy)
				.param("expires", expiresAt == null ? null : Timestamp.from(expiresAt)).param("now", Timestamp.from(now))
				.update();
	}

	public Optional<Allocation> find(UUID id) {
		return jdbc.sql("""
				select id, trip_id, seat_no, from_seq, to_seq, status, held_by, expires_at
				from seat_allocation where id = :id and tenant_id = :tenantId""")
				.param("id", id).param("tenantId", TenantContext.required())
				.query((rs, n) -> map(rs)).optional();
	}

	/** Moves a HELD row to a new status; false when it was no longer HELD. */
	public boolean transitionHeld(UUID id, String newStatus) {
		return jdbc.sql("""
				update seat_allocation set status = :status
				where id = :id and tenant_id = :tenantId and status = 'HELD'""")
				.param("status", newStatus).param("id", id).param("tenantId", TenantContext.required())
				.update() == 1;
	}

	/** Cancels a SOLD allocation in one conditional UPDATE; false if it was no longer SOLD (concurrent cancel). */
	public boolean markSoldAsCancelled(UUID id) {
		return jdbc.sql("""
				update seat_allocation set status = 'CANCELLED'
				where id = :id and tenant_id = :tenantId and status = 'SOLD'""")
				.param("id", id).param("tenantId", TenantContext.required())
				.update() == 1;
	}

	/** Turns the caller's live hold into a sale in one conditional UPDATE; false if not theirs, not HELD or expired. */
	public boolean markHeldAsSold(UUID id, UUID heldBy, Instant now) {
		return jdbc.sql("""
				update seat_allocation set status = 'SOLD', expires_at = null
				where id = :id and tenant_id = :tenantId and status = 'HELD' and held_by = :heldBy
				  and expires_at >= :now""")
				.param("id", id).param("tenantId", TenantContext.required()).param("heldBy", heldBy)
				.param("now", Timestamp.from(now))
				.update() == 1;
	}

	/** HELD and SOLD allocations on the trip overlapping the segment: one query for the whole seat map. */
	public List<Allocation> activeOverlapping(UUID tripId, Segment seg, Instant now) {
		return jdbc.sql("""
				select id, trip_id, seat_no, from_seq, to_seq, status, held_by, expires_at
				from seat_allocation
				where tenant_id = :tenantId and trip_id = :trip
				  and from_seq < :to and to_seq > :from
				  and (status = 'SOLD' or (status = 'HELD' and expires_at >= :now))""")
				.param("tenantId", TenantContext.required()).param("trip", tripId)
				.param("from", seg.fromSeq()).param("to", seg.toSeq()).param("now", Timestamp.from(now))
				.query((rs, n) -> map(rs)).list();
	}

	private static Allocation map(java.sql.ResultSet rs) throws java.sql.SQLException {
		Timestamp exp = rs.getTimestamp("expires_at");
		return new Allocation(rs.getObject("id", UUID.class), rs.getObject("trip_id", UUID.class),
				rs.getString("seat_no"), rs.getInt("from_seq"), rs.getInt("to_seq"), rs.getString("status"),
				rs.getObject("held_by", UUID.class), exp == null ? null : exp.toInstant());
	}
}
