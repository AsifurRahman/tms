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
class SellTicketTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";
	static final String TEST_COUNTERMAN = "01800000001";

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
	void sellFromHold() {
		String trip = tripAt(8, DHAKA);
		String allocationId = hold(trip, "A1", 1, 4, DHAKA).json("$.allocationId");
		Reply r = sell("{\"allocationId\":\"" + allocationId + "\"," + passenger() + "}", DHAKA);
		assertThat(r.status()).isEqualTo(201);
		assertThat(r.<String>json("$.ticketNo")).isEqualTo("DP-000001");
		assertThat(r.<Integer>json("$.farePoisha")).isEqualTo(60000);
		assertThat(r.<String>json("$.status")).isEqualTo("SOLD");
		String status = TestDatabase.ownerJdbc().sql("select status from seat_allocation where id = :id")
				.param("id", UUID.fromString(allocationId)).query(String.class).single();
		assertThat(status).isEqualTo("SOLD");
	}

	@Test
	void sellDirectWithoutHold() {
		String trip = tripAt(8, DHAKA);
		Reply r = sell(direct(trip, "B1", 2, 3), DHAKA);
		assertThat(r.status()).isEqualTo(201);
		assertThat(r.<Integer>json("$.farePoisha")).isEqualTo(20000);
		assertThat(r.<String>json("$.boardingStop")).isEqualTo("Cumilla");
		assertThat(r.<String>json("$.droppingStop")).isEqualTo("Feni");
		assertThat(r.<String>json("$.passengerPhone")).isEqualTo("01712345678");
		assertThat(r.<String>json("$.counterName")).isEqualTo("Dhaka (Sayedabad)");
		Reply again = get("/api/v1/tickets/" + r.json("$.id"), CUMILLA);
		assertThat(again.status()).isEqualTo(200);
		assertThat(get("/api/v1/tickets?ticketNo=DP-000001", CUMILLA).<String>json("$.seatNo")).isEqualTo("B1");
	}

	@Test
	void directSaleOnTakenSeatIsSeatTaken() {
		String trip = tripAt(8, DHAKA);
		assertThat(sell(direct(trip, "B1", 1, 3), DHAKA).status()).isEqualTo(201);
		Reply r = sell(direct(trip, "B1", 2, 4), CUMILLA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("SEAT_TAKEN");
	}

	@Test
	void sellWithAnotherUsersHoldIsRefused() {
		String trip = tripAt(8, DHAKA);
		String allocationId = hold(trip, "A1", 1, 4, DHAKA).json("$.allocationId");
		Reply r = sell("{\"allocationId\":\"" + allocationId + "\"," + passenger() + "}", CUMILLA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("HOLD_NOT_YOURS");
	}

	@Test
	void sellWithExpiredHoldIsRefused() {
		String trip = tripAt(8, DHAKA);
		String allocationId = hold(trip, "A1", 1, 4, DHAKA).json("$.allocationId");
		clock.set(DemoFixture.BASELINE.plus(Duration.ofMinutes(6)));
		Reply r = sell("{\"allocationId\":\"" + allocationId + "\"," + passenger() + "}", DHAKA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("HOLD_NOT_ACTIVE");
	}

	@Test
	void holdFieldsMustMatchTheRequest() {
		String trip = tripAt(8, DHAKA);
		String allocationId = hold(trip, "A1", 1, 4, DHAKA).json("$.allocationId");
		Reply r = sell("{\"allocationId\":\"" + allocationId + "\",\"tripId\":\"" + trip
				+ "\",\"seatNo\":\"A2\",\"fromSeq\":1,\"toSeq\":4," + passenger() + "}", DHAKA);
		assertThat(r.status()).isEqualTo(400);
		assertThat(r.<String>json("$.code")).isEqualTo("VALIDATION");
	}

	@Test
	void invalidPassengerIsRejected() {
		String trip = tripAt(8, DHAKA);
		String base = "{\"tripId\":\"" + trip + "\",\"seatNo\":\"C1\",\"fromSeq\":1,\"toSeq\":4,";
		assertThat(sell(base + "\"passengerName\":\" \",\"passengerPhone\":\"01712345678\"}", DHAKA).status())
				.isEqualTo(400);
		Reply badPhone = sell(base + "\"passengerName\":\"Rahim\",\"passengerPhone\":\"0212345678\"}", DHAKA);
		assertThat(badPhone.status()).isEqualTo(400);
		assertThat(badPhone.<String>json("$.code")).isEqualTo("VALIDATION");
	}

	@Test
	void ticketNumbersIncrementPerTenant() {
		String trip = tripAt(8, DHAKA);
		assertThat(sell(direct(trip, "A1", 1, 4), DHAKA).<String>json("$.ticketNo")).isEqualTo("DP-000001");
		assertThat(sell(direct(trip, "A2", 1, 4), DHAKA).<String>json("$.ticketNo")).isEqualTo("DP-000002");
		String testTrip = tripAt(4, TEST_COUNTERMAN);
		Reply tp = sell(direct(testTrip, "A1", 1, 2), TEST_COUNTERMAN);
		assertThat(tp.status()).isEqualTo(201);
		assertThat(tp.<String>json("$.ticketNo")).isEqualTo("TP-000001");
	}

	@Test
	void saleWritesAuditRow() {
		String trip = tripAt(8, DHAKA);
		String id = sell(direct(trip, "A1", 1, 4), DHAKA).json("$.id");
		Integer n = TestDatabase.ownerJdbc()
				.sql("select count(*) from audit_log where action = 'TICKET_SOLD' and entity_id = :id")
				.param("id", UUID.fromString(id)).query(Integer.class).single();
		assertThat(n).isEqualTo(1);
	}

	@Test
	void tripListCountsSoldSeats() {
		String trip = tripAt(8, DHAKA);
		assertThat(sell(direct(trip, "A1", 1, 4), DHAKA).status()).isEqualTo(201);
		assertThat(sell(direct(trip, "A2", 1, 4), DHAKA).status()).isEqualTo(201);
		assertThat(hold(trip, "A3", 1, 4, DHAKA).status()).isEqualTo(201);
		List<Integer> sold = get("/api/v1/trips?date=2026-12-16", DHAKA)
				.json("$[?(@.id=='" + trip + "')].seatsSold");
		assertThat(sold).containsExactly(2);
	}

	private static String passenger() {
		return "\"passengerName\":\"Rahim Uddin\",\"passengerPhone\":\"+8801712345678\"";
	}

	private static String direct(String trip, String seat, int from, int to) {
		return "{\"tripId\":\"" + trip + "\",\"seatNo\":\"" + seat + "\",\"fromSeq\":" + from + ",\"toSeq\":" + to
				+ "," + passenger() + "}";
	}

	private String tripAt(int hours, String phone) {
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(hours)).toString();
		return get("/api/v1/trips?date=2026-12-16", phone).<List<String>>json("$[?(@.departsAt=='" + at + "')].id")
				.get(0);
	}

	private Reply hold(String trip, String seat, int from, int to, String phone) {
		return client.post().uri("/api/v1/trips/" + trip + "/holds").contentType(MediaType.APPLICATION_JSON)
				.headers(h -> h.setBearerAuth(auth.login(phone)))
				.body("{\"seatNo\":\"" + seat + "\",\"fromSeq\":" + from + ",\"toSeq\":" + to + "}")
				.exchange((req, res) -> new Reply(res.getStatusCode().value(),
						new String(res.getBody().readAllBytes())));
	}

	private Reply sell(String body, String phone) {
		return client.post().uri("/api/v1/tickets").contentType(MediaType.APPLICATION_JSON)
				.headers(h -> h.setBearerAuth(auth.login(phone))).body(body)
				.exchange((req, res) -> new Reply(res.getStatusCode().value(),
						new String(res.getBody().readAllBytes())));
	}

	private Reply get(String uri, String phone) {
		return client.get().uri(uri).headers(h -> h.setBearerAuth(auth.login(phone))).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
