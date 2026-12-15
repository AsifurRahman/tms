package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;

import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestAuth;
import com.busfleet.tms.support.TestDatabase;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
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
class CancelTicketTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";
	static final String MANAGER = "01700000002";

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
	void cancelGivesBandRefund() {
		int[] hours = { 30, 8, 1 };
		long[] expected = { 54000, 30000, 0 };
		for (int i = 0; i < hours.length; i++) {
			String id = sell(tripAt(hours[i]), "A1", DHAKA).json("$.id");
			Reply r = cancel(id, "changed plans", DHAKA);
			assertThat(r.status()).isEqualTo(200);
			assertThat(r.<Number>json("$.amountPoisha").longValue()).isEqualTo(expected[i]);
		}
		Integer audits = TestDatabase.ownerJdbc()
				.sql("select count(*) from audit_log where action in ('TICKET_CANCELLED','REFUND_PAID')")
				.query(Integer.class).single();
		assertThat(audits).isEqualTo(6);
	}

	@Test
	void seatIsFreeAfterCancel() {
		String trip = tripAt(8);
		String id = sell(trip, "A1", DHAKA).json("$.id");
		assertThat(hold(trip, "A1", DHAKA).status()).isEqualTo(409);
		assertThat(cancel(id, null, DHAKA).status()).isEqualTo(200);
		assertThat(hold(trip, "A1", DHAKA).status()).isEqualTo(201);
	}

	@Test
	void otherCounterCanCancel() {
		String id = sell(tripAt(8), "A1", DHAKA).json("$.id");
		Reply r = cancel(id, "", CUMILLA);
		assertThat(r.status()).isEqualTo(200);
		String paidBy = TestDatabase.ownerJdbc().sql("""
				select c.name from refund r join counter c on c.id = r.paid_by_counter where r.ticket_id = :id""")
				.param("id", UUID.fromString(id)).query(String.class).single();
		assertThat(paidBy).isEqualTo("Cumilla");
	}

	@Test
	void cancelTwiceIsRefused() {
		String id = sell(tripAt(8), "A1", DHAKA).json("$.id");
		assertThat(cancel(id, null, DHAKA).status()).isEqualTo(200);
		Reply r = cancel(id, null, DHAKA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("ALREADY_CANCELLED");
	}

	@Test
	void cancelAfterBoardingDepartureIsRefused() {
		String id = sell(tripAt(1), "A1", DHAKA).json("$.id");
		clock.set(DemoFixture.BASELINE.plus(Duration.ofHours(1)));
		Reply r = cancel(id, null, DHAKA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("TRIP_DEPARTED");
	}

	@Test
	void cancelledTicketAfterDepartureStillReportsAlreadyCancelled() {
		String id = sell(tripAt(1), "A1", DHAKA).json("$.id");
		assertThat(cancel(id, null, DHAKA).status()).isEqualTo(200);
		clock.set(DemoFixture.BASELINE.plus(Duration.ofHours(2)));
		assertThat(cancel(id, null, DHAKA).<String>json("$.code")).isEqualTo("ALREADY_CANCELLED");
	}

	@Test
	void nonCountermanIsForbidden() {
		String id = sell(tripAt(8), "A1", DHAKA).json("$.id");
		assertThat(cancel(id, null, MANAGER).status()).isEqualTo(403);
	}

	@Test
	void unknownTicketIs404() {
		assertThat(cancel(UUID.randomUUID().toString(), null, DHAKA).status()).isEqualTo(404);
	}

	@Test
	void tooLongReasonIsRejected() {
		String id = sell(tripAt(8), "A1", DHAKA).json("$.id");
		assertThat(cancel(id, "x".repeat(201), DHAKA).status()).isEqualTo(400);
	}

	@Test
	void ticketShowsCancelled() {
		String id = sell(tripAt(8), "A1", DHAKA).json("$.id");
		cancel(id, null, DHAKA);
		Reply r = get("/api/v1/tickets/" + id, DHAKA);
		assertThat(r.<String>json("$.status")).isEqualTo("CANCELLED");
	}

	@Test
	void countermanWithoutCounterCannotSellOrCancel() {
		String trip = tripAt(8);
		String id = sell(trip, "A1", DHAKA).json("$.id");
		TestDatabase.ownerJdbc().sql("update app_user set counter_id = null where phone = :p")
				.param("p", DHAKA).update();
		Reply sale = sell(trip, "A2", DHAKA);
		assertThat(sale.status()).isEqualTo(403);
		assertThat(sale.<String>json("$.code")).isEqualTo("FORBIDDEN");
		Reply cancel = cancel(id, null, DHAKA);
		assertThat(cancel.status()).isEqualTo(403);
		assertThat(cancel.<String>json("$.code")).isEqualTo("FORBIDDEN");
	}

	private String tripAt(int hours) {
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(hours)).toString();
		return get("/api/v1/trips?date=" + (hours >= 24 ? "2026-12-17" : "2026-12-16"), DHAKA)
				.<List<String>>json("$[?(@.departsAt=='" + at + "')].id").get(0);
	}

	private Reply sell(String trip, String seat, String phone) {
		return post("/api/v1/tickets", "{\"tripId\":\"" + trip + "\",\"seatNo\":\"" + seat
				+ "\",\"fromSeq\":1,\"toSeq\":4,\"passengerName\":\"Rahim\",\"passengerPhone\":\"01712345678\"}", phone);
	}

	private Reply hold(String trip, String seat, String phone) {
		return post("/api/v1/trips/" + trip + "/holds",
				"{\"seatNo\":\"" + seat + "\",\"fromSeq\":1,\"toSeq\":4}", phone);
	}

	private Reply cancel(String id, String reason, String phone) {
		String body = reason == null ? "{}" : "{\"reason\":\"" + reason + "\"}";
		return post("/api/v1/tickets/" + id + "/cancel", body, phone);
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
