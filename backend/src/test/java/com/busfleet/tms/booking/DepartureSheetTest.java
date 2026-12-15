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
class DepartureSheetTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";
	static final String SUPERVISOR = "01700000005";
	static final String MANAGER = "01700000002";

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	RestClient client;
	TestAuth auth;
	String trip;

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
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(8)).toString();
		trip = get("/api/v1/trips?date=2026-12-16", DHAKA).<List<String>>json("$[?(@.departsAt=='" + at + "')].id")
				.get(0);
	}

	@AfterAll
	static void cleanup() {
		DemoFixture.seeder().deleteAll();
	}

	@Test
	void sheetListsSoldSeatsOnly() {
		sell("B1", 1, 4, DHAKA);
		sell("A1", 1, 4, CUMILLA);
		String cancelled = sell("C1", 1, 4, DHAKA);
		post("/api/v1/tickets/" + cancelled + "/cancel", "{}", DHAKA);
		post("/api/v1/trips/" + trip + "/holds", "{\"seatNo\":\"D1\",\"fromSeq\":1,\"toSeq\":4}", DHAKA);
		Reply r = get(sheetUri(), DHAKA);
		assertThat(r.status()).isEqualTo(200);
		assertThat(r.<List<String>>json("$.lines[*].seatNo")).containsExactly("A1", "B1");
		assertThat(r.<Integer>json("$.totalTickets")).isEqualTo(2);
		assertThat(r.<Number>json("$.totalFarePoisha").longValue()).isEqualTo(120000);
		assertThat(r.<String>json("$.lines[0].boardingStop")).isEqualTo("Dhaka");
		assertThat(r.<String>json("$.lines[0].droppingStop")).isEqualTo("Chattogram");
		assertThat(r.<String>json("$.printedAt")).isEqualTo(DemoFixture.BASELINE.toString());
	}

	@Test
	void totalsByCounter() {
		sell("A1", 1, 4, DHAKA);
		sell("A2", 2, 4, CUMILLA);
		Reply r = get(sheetUri(), MANAGER);
		assertThat(r.<List<String>>json("$.totalsByCounter[*].counterName")).containsExactly("Cumilla", "Dhaka (Sayedabad)");
		assertThat(r.<Number>json("$.totalsByCounter[0].farePoisha").longValue()).isEqualTo(40000);
		assertThat(r.<Integer>json("$.totalsByCounter[0].tickets")).isEqualTo(1);
		assertThat(r.<Number>json("$.totalsByCounter[1].farePoisha").longValue()).isEqualTo(60000);
		assertThat(r.<Integer>json("$.totalsByCounter[1].tickets")).isEqualTo(1);
	}

	@Test
	void emptySeatSegmentsCountsGaps() {
		sell("A1", 2, 3, DHAKA);
		assertThat(get(sheetUri(), DHAKA).<Integer>json("$.emptySeatSegments")).isEqualTo(41);
	}

	@Test
	void sheetHasCrewNames() {
		Reply r = get(sheetUri(), DHAKA);
		assertThat(r.<String>json("$.driverName")).isNotBlank();
		assertThat(r.<String>json("$.supervisorName")).isNotBlank();
		assertThat(r.<String>json("$.busRegistrationNo")).isNotBlank();
		assertThat(r.<String>json("$.routeName")).isNotBlank();
	}

	@Test
	void supervisorCannotReadSheet() {
		assertThat(get(sheetUri(), SUPERVISOR).status()).isEqualTo(403);
	}

	@Test
	void unknownTripIs404() {
		Reply r = get("/api/v1/trips/" + UUID.randomUUID() + "/departure-sheet", DHAKA);
		assertThat(r.status()).isEqualTo(404);
		assertThat(r.<String>json("$.code")).isEqualTo("NOT_FOUND");
	}

	@Test
	void ticketWithoutCounterIsItsOwnLastBucket() {
		String id = sell("A1", 1, 4, DHAKA);
		sell("A2", 1, 4, CUMILLA);
		TestDatabase.ownerJdbc().sql("update ticket set sold_by_counter = null where id = :id")
				.param("id", UUID.fromString(id)).update();
		Reply r = get(sheetUri(), DHAKA);
		assertThat(r.<List<String>>json("$.totalsByCounter[*].counterName")).containsExactly("Cumilla", null);
		assertThat(r.<Integer>json("$.totalsByCounter[1].tickets")).isEqualTo(1);
		assertThat(r.<Number>json("$.totalsByCounter[1].farePoisha").longValue()).isEqualTo(60000);
		assertThat(r.<String>json("$.lines[0].counterName")).isNull();
	}

	@Test
	void otherTenantTripIs404() {
		Reply r = get(sheetUri(), "01800000001");
		assertThat(r.status()).isEqualTo(404);
		assertThat(r.<String>json("$.code")).isEqualTo("NOT_FOUND");
	}

	private String sheetUri() {
		return "/api/v1/trips/" + trip + "/departure-sheet";
	}

	private String sell(String seat, int from, int to, String phone) {
		return post("/api/v1/tickets", "{\"tripId\":\"" + trip + "\",\"seatNo\":\"" + seat + "\",\"fromSeq\":" + from
				+ ",\"toSeq\":" + to + ",\"passengerName\":\"Rahim\",\"passengerPhone\":\"01712345678\"}", phone)
				.json("$.id");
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
