package com.busfleet.tms.demo;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import javax.sql.DataSource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Builds and rebuilds the two demo tenants. Not a Spring bean: it must run on an owner-role connection
 * (bypassing row-level security), so the {@code reset-demo} profile and the tests construct it explicitly.
 * Everything is derived from the {@code now} passed in, so a given {@code now} always yields the same data.
 */
public class DemoSeeder {

	public static final UUID DEMO_TENANT = UUID.fromString("00000000-0000-0000-0000-00000000d001");
	public static final UUID TEST_TENANT = UUID.fromString("00000000-0000-0000-0000-00000000d002");
	public static final String PASSWORD = "demo1234";

	static final ZoneId DHAKA = ZoneId.of("Asia/Dhaka");

	/** Every tenant-owned table, children first. Later tasks add their tables here (sms_log, ticket...). */
	static final List<String> DELETE_ORDER = List.of("cash_closing", "refund", "cancellation_policy", "sms_log", "ticket", "ticket_sequence", "audit_log", "seat_allocation", "counter_quota", "trip", "fare", "route_stop", "route", "bus", "seat",
			"seat_layout", "staff", "refresh_token", "app_user", "counter");

	private final JdbcClient jdbc;
	private final TransactionTemplate tx;
	private final PasswordEncoder encoder;

	/** Each reset or delete runs in one transaction on this (owner-role) DataSource, so it is all-or-nothing. */
	public DemoSeeder(DataSource ownerDataSource, PasswordEncoder encoder) {
		this.jdbc = JdbcClient.create(ownerDataSource);
		this.tx = new TransactionTemplate(new DataSourceTransactionManager(ownerDataSource));
		this.encoder = encoder;
	}

	public void seed(Instant now) {
		tx.executeWithoutResult(s -> {
			seedDemoTenant(now);
			seedTestTenant(now);
		});
	}

	public void resetAll(Instant now) {
		tx.executeWithoutResult(s -> {
			reset(DEMO_TENANT, now);
			reset(TEST_TENANT, now);
		});
	}

	public void reset(UUID tenantId, Instant now) {
		tx.executeWithoutResult(s -> doReset(tenantId, now));
	}

	private void doReset(UUID tenantId, Instant now) {
		Boolean demo = jdbc.sql("select is_demo from tenant where id = :id").param("id", tenantId)
				.query(Boolean.class).optional().orElse(null);
		if (demo != null && !demo) {
			throw new IllegalStateException("Refusing to reset non-demo tenant " + tenantId);
		}
		if (!DEMO_TENANT.equals(tenantId) && !TEST_TENANT.equals(tenantId)) {
			throw new IllegalStateException("No demo seed defined for tenant " + tenantId);
		}
		delete(tenantId);
		if (DEMO_TENANT.equals(tenantId)) {
			seedDemoTenant(now);
		}
		else {
			seedTestTenant(now);
		}
	}

	/** Removes both demo tenants and everything they own (test cleanup). */
	public void deleteAll() {
		tx.executeWithoutResult(s -> {
			delete(DEMO_TENANT);
			delete(TEST_TENANT);
		});
	}

	private void delete(UUID tenantId) {
		for (String table : DELETE_ORDER) {
			jdbc.sql("delete from " + table + " where tenant_id = :t").param("t", tenantId).update();
		}
		jdbc.sql("delete from tenant where id = :t and is_demo").param("t", tenantId).update();
	}

	private void seedDemoTenant(Instant now) {
		UUID t = DEMO_TENANT;
		insertTenant(t, "Demo Paribahan", "DP");
		UUID dhaka = id(t, "counter-dhaka");
		UUID cumilla = id(t, "counter-cumilla");
		insertPolicyBands(t);
		insertCounter(t, dhaka, "Dhaka (Sayedabad)", "Dhaka");
		insertCounter(t, cumilla, "Cumilla", "Cumilla");

		String hash = encoder.encode(PASSWORD);
		insertUser(t, "owner", "Demo Owner", "01700000001", hash, "OWNER", null);
		insertUser(t, "manager", "Demo Manager", "01700000002", hash, "MANAGER", null);
		insertUser(t, "counterman-dhaka", "Dhaka Counterman", "01700000003", hash, "COUNTERMAN", dhaka);
		insertUser(t, "counterman-cumilla", "Cumilla Counterman", "01700000004", hash, "COUNTERMAN", cumilla);
		insertUser(t, "supervisor", "Demo Supervisor", "01700000005", hash, "SUPERVISOR", null);

		UUID route = id(t, "route");
		insertRoute(t, route, "Dhaka - Chattogram");
		insertStop(t, route, 1, "Dhaka", "ঢাকা", 0);
		insertStop(t, route, 2, "Cumilla", "কুমিল্লা", 120);
		insertStop(t, route, 3, "Feni", "ফেনী", 210);
		insertStop(t, route, 4, "Chattogram", "চট্টগ্রাম", 330);
		int[][] fares = { { 1, 2, 350 }, { 1, 3, 450 }, { 1, 4, 600 }, { 2, 3, 200 }, { 2, 4, 400 }, { 3, 4, 250 } };
		for (int[] f : fares) {
			insertFare(t, route, f[0], f[1], f[2] * 100L);
		}

		UUID layout = id(t, "layout");
		insertLayout(t, layout, "2+2 Non-AC 40", 10, 4);
		UUID bus1 = id(t, "bus-1");
		UUID bus2 = id(t, "bus-2");
		insertBus(t, bus1, "DHAKA METRO-BA 11-0001", layout);
		insertBus(t, bus2, "DHAKA METRO-BA 11-0002", layout);

		UUID driver1 = id(t, "driver-1");
		UUID driver2 = id(t, "driver-2");
		UUID sup1 = id(t, "supervisor-1");
		UUID sup2 = id(t, "supervisor-2");
		insertStaff(t, driver1, "Karim Uddin", "01711000001", "DRIVER", "DL-100001");
		insertStaff(t, driver2, "Jalal Mia", "01711000002", "DRIVER", "DL-100002");
		insertStaff(t, sup1, "Habib Rahman", "01711000003", "SUPERVISOR", null);
		insertStaff(t, sup2, "Selim Khan", "01711000004", "SUPERVISOR", null);

		List<Instant> departures = new java.util.ArrayList<>();
		for (long hours : new long[] { 1, 4, 8, 30 }) {
			departures.add(roundUpTo15Minutes(now.plusSeconds(hours * 3600)));
		}
		LocalDate tomorrow = now.atZone(DHAKA).toLocalDate().plusDays(1);
		for (int hour : new int[] { 7, 14, 22 }) {
			departures.add(tomorrow.atTime(LocalTime.of(hour, 0)).atZone(DHAKA).toInstant());
		}
		for (int i = 0; i < departures.size(); i++) {
			boolean first = i % 2 == 0;
			insertTrip(t, id(t, "trip-" + i), route, first ? bus1 : bus2, departures.get(i),
					first ? driver1 : driver2, first ? sup1 : sup2);
		}
	}

	private void seedTestTenant(Instant now) {
		UUID t = TEST_TENANT;
		insertTenant(t, "Test Paribahan", "TP");
		insertPolicyBands(t);
		UUID counter = id(t, "counter");
		insertCounter(t, counter, "Test Counter", "Gabtoli");
		insertUser(t, "counterman", "Test Counterman", "01800000001", encoder.encode(PASSWORD), "COUNTERMAN",
				counter);
		UUID route = id(t, "route");
		insertRoute(t, route, "Test Route");
		insertStop(t, route, 1, "Gabtoli", "গাবতলী", 0);
		insertStop(t, route, 2, "Rajshahi", "রাজশাহী", 240);
		insertFare(t, route, 1, 2, 80000);
		UUID layout = id(t, "layout");
		insertLayout(t, layout, "2+2 Non-AC 40", 10, 4);
		UUID bus = id(t, "bus");
		insertBus(t, bus, "TEST METRO-BA 11-0001", layout);
		insertTrip(t, id(t, "trip-0"), route, bus, roundUpTo15Minutes(now.plusSeconds(4 * 3600)), null, null);
	}

	/** An instant already on a 15-minute boundary is unchanged. */
	static Instant roundUpTo15Minutes(Instant instant) {
		long step = 15 * 60;
		long seconds = instant.getEpochSecond();
		long rounded = Math.floorDiv(seconds + step - 1, step) * step;
		return Instant.ofEpochSecond(rounded);
	}

	private static UUID id(UUID tenant, String key) {
		return UUID.nameUUIDFromBytes((tenant + "/" + key).getBytes(StandardCharsets.UTF_8));
	}

	private void insertTenant(UUID t, String name, String prefix) {
		jdbc.sql("insert into tenant(id, name, ticket_prefix, is_demo) values (:id, :name, :prefix, true)")
				.param("id", t).param("name", name).param("prefix", prefix).update();
		jdbc.sql("insert into ticket_sequence(tenant_id, next_value) values (:id, 1)").param("id", t).update();
	}

	/** Refund bands: 24h or more 90%, 2h to 24h 50%, under 2h nothing. */
	private void insertPolicyBands(UUID t) {
		Integer[][] bands = { { 1440, null, 90 }, { 120, 1440, 50 }, { 0, 120, 0 } };
		for (Integer[] b : bands) {
			jdbc.sql("""
					insert into cancellation_policy(id, tenant_id, min_minutes_before, max_minutes_before, refund_percent)
					values (:id, :t, :min, :max, :percent)""")
					.param("id", UUID.randomUUID()).param("t", t).param("min", b[0])
					.param("max", b[1], java.sql.Types.INTEGER).param("percent", b[2]).update();
		}
	}

	private void insertCounter(UUID t, UUID id, String name, String stopName) {
		jdbc.sql("insert into counter(id, tenant_id, name, stop_name) values (:id, :t, :name, :stop)")
				.param("id", id).param("t", t).param("name", name).param("stop", stopName).update();
	}

	private void insertUser(UUID t, String key, String name, String phone, String hash, String role, UUID counter) {
		jdbc.sql("""
				insert into app_user(id, tenant_id, name, phone, password_hash, role, counter_id)
				values (:id, :t, :name, :phone, :hash, :role, :counter)""")
				.param("id", id(t, "user-" + key)).param("t", t).param("name", name).param("phone", phone)
				.param("hash", hash).param("role", role).param("counter", counter).update();
	}

	private void insertRoute(UUID t, UUID id, String name) {
		jdbc.sql("insert into route(id, tenant_id, name) values (:id, :t, :name)")
				.param("id", id).param("t", t).param("name", name).update();
	}

	private void insertStop(UUID t, UUID route, int seq, String name, String nameBn, int minutes) {
		jdbc.sql("""
				insert into route_stop(tenant_id, route_id, seq, stop_name, stop_name_bn, minutes_from_origin)
				values (:t, :route, :seq, :name, :nameBn, :minutes)""")
				.param("t", t).param("route", route).param("seq", seq).param("name", name)
				.param("nameBn", nameBn).param("minutes", minutes).update();
	}

	private void insertFare(UUID t, UUID route, int from, int to, long poisha) {
		jdbc.sql("""
				insert into fare(tenant_id, route_id, bus_type, from_seq, to_seq, amount_poisha)
				values (:t, :route, 'NON_AC', :from, :to, :amount)""")
				.param("t", t).param("route", route).param("from", from).param("to", to)
				.param("amount", poisha).update();
	}

	private void insertLayout(UUID t, UUID layout, String name, int rows, int cols) {
		jdbc.sql("insert into seat_layout(id, tenant_id, name, rows, cols) values (:id, :t, :name, :rows, :cols)")
				.param("id", layout).param("t", t).param("name", name).param("rows", rows).param("cols", cols)
				.update();
		for (int r = 0; r < rows; r++) {
			for (int c = 1; c <= cols; c++) {
				jdbc.sql("""
						insert into seat(tenant_id, layout_id, seat_no, row_no, col_no)
						values (:t, :layout, :no, :row, :col)""")
						.param("t", t).param("layout", layout).param("no", "" + (char) ('A' + r) + c)
						.param("row", r + 1).param("col", c).update();
			}
		}
	}

	private void insertBus(UUID t, UUID id, String registration, UUID layout) {
		jdbc.sql("""
				insert into bus(id, tenant_id, registration_no, layout_id, bus_type)
				values (:id, :t, :reg, :layout, 'NON_AC')""")
				.param("id", id).param("t", t).param("reg", registration).param("layout", layout).update();
	}

	private void insertStaff(UUID t, UUID id, String name, String phone, String type, String licence) {
		jdbc.sql("""
				insert into staff(id, tenant_id, name, phone, type, licence_no)
				values (:id, :t, :name, :phone, :type, :licence)""")
				.param("id", id).param("t", t).param("name", name).param("phone", phone).param("type", type)
				.param("licence", licence).update();
	}

	private void insertTrip(UUID t, UUID id, UUID route, UUID bus, Instant departsAt, UUID driver, UUID supervisor) {
		jdbc.sql("""
				insert into trip(id, tenant_id, route_id, bus_id, departs_at, driver_staff_id, supervisor_staff_id)
				values (:id, :t, :route, :bus, :departs, :driver, :supervisor)""")
				.param("id", id).param("t", t).param("route", route).param("bus", bus)
				.param("departs", java.sql.Timestamp.from(departsAt)).param("driver", driver)
				.param("supervisor", supervisor).update();
	}
}
