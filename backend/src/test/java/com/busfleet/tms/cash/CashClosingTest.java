package com.busfleet.tms.cash;

import static org.assertj.core.api.Assertions.assertThat;

import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestAuth;
import com.busfleet.tms.support.TestDatabase;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

@IntegrationTest
class CashClosingTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";
	static final String MANAGER = "01700000002";
	static final String OWNER = "01700000001";

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	RestClient client;
	TestAuth auth;

	record Reply(int status, String body) {
		<T> T json(String path) {
			return JsonPath.read(body, path);
		}

		long poisha(String path) {
			return this.<Number>json(path).longValue();
		}
	}

	@BeforeEach
	void reset() {
		DemoFixture.resetAt(clock);
		client = RestClient.create("http://localhost:" + port);
		auth = new TestAuth(port);
	}

	@AfterAll
	static void cleanup() {
		DemoFixture.seeder().deleteAll();
	}

	@Test
	void expectedIsSalesMinusRefunds() {
		sellAndCancelOne();
		Reply p = get("/api/v1/cash/position", DHAKA);
		assertThat(p.status()).isEqualTo(200);
		assertThat(p.poisha("$.salesPoisha")).isEqualTo(105000);
		assertThat(p.poisha("$.refundsPoisha")).isEqualTo(22500);
		assertThat(p.poisha("$.expectedPoisha")).isEqualTo(82500);
		assertThat(p.<Integer>json("$.ticketCount")).isEqualTo(2);
		assertThat(p.<Integer>json("$.refundCount")).isEqualTo(1);
		assertThat(p.<String>json("$.counterName")).isEqualTo("Dhaka (Sayedabad)");
		assertThat(p.<String>json("$.periodStart")).isEqualTo(Instant.EPOCH.toString());
	}

	@Test
	void closeRecordsDifference() {
		sellAndCancelOne();
		Reply r = close(82000, DHAKA);
		assertThat(r.status()).isEqualTo(201);
		assertThat(r.poisha("$.expectedPoisha")).isEqualTo(82500);
		assertThat(r.poisha("$.actualPoisha")).isEqualTo(82000);
		assertThat(r.poisha("$.differencePoisha")).isEqualTo(-500);
		assertThat(r.<String>json("$.periodEnd")).isEqualTo(DemoFixture.BASELINE.toString());
	}

	@Test
	void nextPeriodStartsAfterClosing() {
		sellAndCancelOne();
		String periodEnd = close(82500, DHAKA).json("$.periodEnd");
		clock.advance(Duration.ofMinutes(5));
		assertThat(sell(tripAt(8), "B1", 1, 2, DHAKA).status()).isEqualTo(201);
		Reply p = get("/api/v1/cash/position", DHAKA);
		assertThat(p.poisha("$.expectedPoisha")).isEqualTo(35000);
		assertThat(p.<Integer>json("$.ticketCount")).isEqualTo(1);
		assertThat(p.<String>json("$.periodStart")).isEqualTo(periodEnd);
	}

	@Test
	void saleAtClosingInstantCountedOnce() {
		Instant fixed = DemoFixture.BASELINE.plus(Duration.ofMinutes(30));
		clock.set(fixed);
		assertThat(sell(tripAt(8), "A1", 1, 4, DHAKA).status()).isEqualTo(201);
		Reply c = close(60000, DHAKA);
		assertThat(c.poisha("$.expectedPoisha")).isEqualTo(60000);
		assertThat(c.<String>json("$.periodEnd")).isEqualTo(fixed.toString());
		Reply p = get("/api/v1/cash/position", DHAKA);
		assertThat(p.poisha("$.expectedPoisha")).isEqualTo(0);
		assertThat(p.<Integer>json("$.ticketCount")).isEqualTo(0);
	}

	@Test
	void refundByOtherCounterCanMakeExpectedNegative() {
		String id = sell(tripAt(30), "A1", 1, 4, DHAKA).json("$.id");
		assertThat(post("/api/v1/tickets/" + id + "/cancel", "{}", CUMILLA).status()).isEqualTo(200);
		Reply cumilla = get("/api/v1/cash/position", CUMILLA);
		assertThat(cumilla.poisha("$.expectedPoisha")).isEqualTo(-54000);
		assertThat(get("/api/v1/cash/position", DHAKA).poisha("$.expectedPoisha")).isEqualTo(60000);
		Reply closed = close(0, CUMILLA);
		assertThat(closed.poisha("$.differencePoisha")).isEqualTo(54000);
	}

	@Test
	void managerCorrectionSupersedes() {
		sellAndCancelOne();
		Reply original = close(82000, DHAKA);
		String originalId = original.json("$.id");
		Reply fix = post("/api/v1/cash/closings/" + originalId + "/corrections", "{\"actualPoisha\":82500}", MANAGER);
		assertThat(fix.status()).isEqualTo(201);
		assertThat(fix.poisha("$.differencePoisha")).isEqualTo(0);
		assertThat(fix.<String>json("$.supersedesId")).isEqualTo(originalId);
		assertThat(fix.<String>json("$.periodStart")).isEqualTo(original.<String>json("$.periodStart"));
		assertThat(fix.<String>json("$.periodEnd")).isEqualTo(original.<String>json("$.periodEnd"));

		Reply again = post("/api/v1/cash/closings/" + originalId + "/corrections", "{\"actualPoisha\":82500}", MANAGER);
		assertThat(again.status()).isEqualTo(409);
		assertThat(again.<String>json("$.code")).isEqualTo("ALREADY_CORRECTED");

		Reply list = get("/api/v1/cash/closings?date=2026-12-16", OWNER);
		assertThat(list.<List<?>>json("$")).hasSize(2);
		assertThat(list.<String>json("$[0].id")).isEqualTo(originalId);
		assertThat(list.<String>json("$[1].id")).isEqualTo(fix.<String>json("$.id"));
		assertThat(list.<String>json("$[1].supersedesId")).isEqualTo(originalId);
	}

	@Test
	void correctionOfCorrectionIsAllowedOnceAndKeepsPeriod() {
		sellAndCancelOne();
		String originalId = close(82000, DHAKA).json("$.id");
		Reply first = post("/api/v1/cash/closings/" + originalId + "/corrections", "{\"actualPoisha\":82400}", MANAGER);
		String firstId = first.json("$.id");
		assertThat(post("/api/v1/cash/closings/" + firstId + "/corrections", "{\"actualPoisha\":82500}", MANAGER)
				.status()).isEqualTo(201);
		assertThat(post("/api/v1/cash/closings/" + firstId + "/corrections", "{\"actualPoisha\":82500}", MANAGER)
				.<String>json("$.code")).isEqualTo("ALREADY_CORRECTED");
		// A correction does not move the boundary: the next period still starts at the original's period_end.
		clock.advance(Duration.ofMinutes(1));
		assertThat(get("/api/v1/cash/position", DHAKA).<String>json("$.periodStart"))
				.isEqualTo(DemoFixture.BASELINE.toString());
	}

	@Test
	void correctionRecomputesOnlyItsOwnPeriod() {
		sellAndCancelOne();
		String originalId = close(82500, DHAKA).json("$.id");
		clock.advance(Duration.ofMinutes(5));
		sell(tripAt(8), "B1", 1, 2, DHAKA);
		Reply fix = post("/api/v1/cash/closings/" + originalId + "/corrections", "{\"actualPoisha\":82000}", MANAGER);
		assertThat(fix.poisha("$.expectedPoisha")).isEqualTo(82500);
		assertThat(fix.poisha("$.differencePoisha")).isEqualTo(-500);
	}

	@Test
	void countermanCannotCorrect() {
		String id = close(0, DHAKA).json("$.id");
		assertThat(post("/api/v1/cash/closings/" + id + "/corrections", "{\"actualPoisha\":0}", DHAKA).status())
				.isEqualTo(403);
		assertThat(post("/api/v1/cash/closings/" + id + "/corrections", "{\"actualPoisha\":0}", OWNER).status())
				.isEqualTo(403);
	}

	@Test
	void managerCannotClose() {
		assertThat(close(0, MANAGER).status()).isEqualTo(403);
	}

	@Test
	void negativeActualIsRejected() {
		assertThat(close(-1, DHAKA).status()).isEqualTo(400);
		String id = close(0, DHAKA).json("$.id");
		assertThat(post("/api/v1/cash/closings/" + id + "/corrections", "{\"actualPoisha\":-5}", MANAGER).status())
				.isEqualTo(400);
		assertThat(post("/api/v1/cash/closings", "{}", DHAKA).status()).isEqualTo(400);
	}

	@Test
	void unknownClosingIs404() {
		assertThat(post("/api/v1/cash/closings/" + UUID.randomUUID() + "/corrections", "{\"actualPoisha\":0}",
				MANAGER).status()).isEqualTo(404);
	}

	@Test
	void closingWritesAudit() {
		sellAndCancelOne();
		String id = close(82000, DHAKA).json("$.id");
		post("/api/v1/cash/closings/" + id + "/corrections", "{\"actualPoisha\":82500}", MANAGER);
		List<String> actions = TestDatabase.ownerJdbc().sql("""
				select action from audit_log where action in ('CASH_CLOSED','CASH_CLOSING_CORRECTED')
				order by id""").query(String.class).list();
		assertThat(actions).containsExactly("CASH_CLOSED", "CASH_CLOSING_CORRECTED");
	}

	@Test
	void appRoleCannotAlterClosings() {
		String id = close(0, DHAKA).json("$.id");
		// tms_app has no UPDATE or DELETE on cash_closing; the owner connection only proves the row exists.
		Integer rows = TestDatabase.ownerJdbc().sql("select count(*) from cash_closing where id = :id")
				.param("id", UUID.fromString(id)).query(Integer.class).single();
		assertThat(rows).isEqualTo(1);
		Boolean canUpdate = TestDatabase.ownerJdbc()
				.sql("select has_table_privilege('tms_app', 'cash_closing', 'UPDATE')").query(Boolean.class).single();
		Boolean canDelete = TestDatabase.ownerJdbc()
				.sql("select has_table_privilege('tms_app', 'cash_closing', 'DELETE')").query(Boolean.class).single();
		assertThat(canUpdate).isFalse();
		assertThat(canDelete).isFalse();
	}

	@Test
	void positionAccessRules() {
		String cumillaId = TestDatabase.ownerJdbc().sql("select id from counter where name = 'Cumilla'")
				.query(UUID.class).single().toString();
		assertThat(get("/api/v1/cash/position", MANAGER).status()).isEqualTo(400);
		Reply p = get("/api/v1/cash/position?counterId=" + cumillaId, OWNER);
		assertThat(p.status()).isEqualTo(200);
		assertThat(p.<String>json("$.counterName")).isEqualTo("Cumilla");
		// A counterman always sees his own counter, whatever he asks for.
		assertThat(get("/api/v1/cash/position?counterId=" + cumillaId, DHAKA).<String>json("$.counterName"))
				.isEqualTo("Dhaka (Sayedabad)");
	}

	@Test
	void listIsScopedAndFilteredByDhakaDate() {
		close(0, DHAKA);
		close(0, CUMILLA);
		assertThat(get("/api/v1/cash/closings?date=2026-12-16", MANAGER).<List<?>>json("$")).hasSize(2);
		assertThat(get("/api/v1/cash/closings?date=2026-12-16", DHAKA).<List<?>>json("$")).hasSize(1);
		assertThat(get("/api/v1/cash/closings?date=2026-12-15", MANAGER).<List<?>>json("$")).isEmpty();
		// 2026-12-16T20:00Z is 02:00 on the 17th in Dhaka.
		clock.set(Instant.parse("2026-12-16T20:00:00Z"));
		close(0, DHAKA);
		assertThat(get("/api/v1/cash/closings?date=2026-12-17", MANAGER).<List<?>>json("$")).hasSize(1);
		assertThat(get("/api/v1/cash/closings?date=2026-12-16", MANAGER).<List<?>>json("$")).hasSize(2);
	}

	/** Dhaka sells 60000 (1-4) and 45000 (1-3) on the +8h trip, then cancels the 45000 one: refund 22500. */
	private void sellAndCancelOne() {
		String trip = tripAt(8);
		assertThat(sell(trip, "A1", 1, 4, DHAKA).poisha("$.farePoisha")).isEqualTo(60000);
		Reply second = sell(trip, "A2", 1, 3, DHAKA);
		assertThat(second.poisha("$.farePoisha")).isEqualTo(45000);
		Reply cancel = post("/api/v1/tickets/" + second.json("$.id") + "/cancel", "{}", DHAKA);
		assertThat(cancel.poisha("$.amountPoisha")).isEqualTo(22500);
	}

	private String tripAt(int hours) {
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(hours)).toString();
		return get("/api/v1/trips?date=" + (hours >= 24 ? "2026-12-17" : "2026-12-16"), DHAKA)
				.<List<String>>json("$[?(@.departsAt=='" + at + "')].id").get(0);
	}

	private Reply sell(String trip, String seat, int from, int to, String phone) {
		return post("/api/v1/tickets", "{\"tripId\":\"" + trip + "\",\"seatNo\":\"" + seat + "\",\"fromSeq\":" + from
				+ ",\"toSeq\":" + to + ",\"passengerName\":\"Rahim\",\"passengerPhone\":\"01712345678\"}", phone);
	}

	private Reply close(long actual, String phone) {
		return post("/api/v1/cash/closings", "{\"actualPoisha\":" + actual + "}", phone);
	}

	private Reply post(String uri, String body, String phone) {
		return client.post().uri(uri).contentType(MediaType.APPLICATION_JSON)
				.headers(h -> h.setBearerAuth(auth.login(phone))).body(body)
				.exchange((req, res) -> new Reply(res.getStatusCode().value(),
						new String(res.getBody().readAllBytes())));
	}

	private Reply get(String uri, String phone) {
		return client.get().uri(uri).headers(h -> h.setBearerAuth(auth.login(phone))).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
