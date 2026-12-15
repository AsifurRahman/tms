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
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

@IntegrationTest
class SeatHoldTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";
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
	void holdThenOverlappingHoldIsSeatTaken() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 3, DHAKA).status()).isEqualTo(201);
		Reply r = hold(trip, "A1", 2, 4, CUMILLA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("SEAT_TAKEN");
	}

	@Test
	void adjacentSegmentsBothSucceed() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 2, DHAKA).status()).isEqualTo(201);
		assertThat(hold(trip, "A1", 2, 4, DHAKA).status()).isEqualTo(201);
	}

	@Test
	void staleHoldDoesNotBlockNewHold() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 4, DHAKA).status()).isEqualTo(201);
		clock.set(DemoFixture.BASELINE.plus(Duration.ofMinutes(6)));
		assertThat(hold(trip, "A1", 2, 3, CUMILLA).status()).isEqualTo(201);
	}

	@Test
	void sweeperExpiresAcrossTenants() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 4, DHAKA).status()).isEqualTo(201);
		String testTrip = tripAt(4, "01800000001");
		assertThat(hold(testTrip, "A1", 1, 2, "01800000001").status()).isEqualTo(201);
		clock.set(DemoFixture.BASELINE.plus(Duration.ofMinutes(6)));
		Integer n = TestDatabase.ownerJdbc().sql("select expire_stale_holds(:now)")
				.param("now", java.sql.Timestamp.from(clock.instant())).query(Integer.class).single();
		assertThat(n).isEqualTo(2);
		List<String> statuses = TestDatabase.ownerJdbc().sql("select status from seat_allocation")
				.query(String.class).list();
		assertThat(statuses).containsOnly("EXPIRED").hasSize(2);
	}

	@Test
	void seatMapStates() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 3, DHAKA).status()).isEqualTo(201);
		assertThat(hold(trip, "A2", 1, 4, CUMILLA).status()).isEqualTo(201);
		Reply map = get("/api/v1/trips/" + trip + "/seats?fromSeq=1&toSeq=3", DHAKA);
		assertThat(map.status()).isEqualTo(200);
		assertThat(state(map, "A1")).isEqualTo("HELD_BY_ME");
		assertThat(state(map, "A2")).isEqualTo("HELD");
		assertThat(state(map, "A3")).isEqualTo("FREE");
		Reply later = get("/api/v1/trips/" + trip + "/seats?fromSeq=3&toSeq=4", DHAKA);
		assertThat(state(later, "A1")).isEqualTo("FREE");
	}

	@Test
	void seatMapPriorityOtherHoldBeatsMineAndPartialMineIsHeld() {
		String trip = tripAt(8);
		assertThat(hold(trip, "A1", 1, 2, DHAKA).status()).isEqualTo(201);
		assertThat(hold(trip, "A1", 2, 3, CUMILLA).status()).isEqualTo(201);
		Reply both = get("/api/v1/trips/" + trip + "/seats?fromSeq=1&toSeq=3", DHAKA);
		assertThat(state(both, "A1")).isEqualTo("HELD");

		assertThat(hold(trip, "A2", 1, 3, DHAKA).status()).isEqualTo(201);
		Reply exact = get("/api/v1/trips/" + trip + "/seats?fromSeq=1&toSeq=3", DHAKA);
		assertThat(state(exact, "A2")).isEqualTo("HELD_BY_ME");
		Reply wider = get("/api/v1/trips/" + trip + "/seats?fromSeq=1&toSeq=4", DHAKA);
		assertThat(state(wider, "A2")).isEqualTo("HELD");
	}

	@Test
	void holdAfterBoardingDepartureIsSalesClosed() {
		String trip = tripAt(1);
		clock.set(DemoFixture.BASELINE.plus(Duration.ofHours(1)));
		Reply closed = hold(trip, "A1", 1, 4, DHAKA);
		assertThat(closed.status()).isEqualTo(409);
		assertThat(closed.<String>json("$.code")).isEqualTo("SALES_CLOSED");
		assertThat(hold(trip, "A1", 2, 4, CUMILLA).status()).isEqualTo(201);
	}

	@Test
	void releaseOthersHoldIsRefused() {
		String trip = tripAt(8);
		String id = hold(trip, "A1", 1, 2, DHAKA).json("$.allocationId");
		Reply r = delete("/api/v1/holds/" + id, CUMILLA);
		assertThat(r.status()).isEqualTo(409);
		assertThat(r.<String>json("$.code")).isEqualTo("HOLD_NOT_YOURS");
		assertThat(delete("/api/v1/holds/" + id, DHAKA).status()).isEqualTo(204);
		assertThat(delete("/api/v1/holds/" + id, DHAKA).<String>json("$.code")).isEqualTo("HOLD_NOT_ACTIVE");
	}

	@Test
	void ownerCannotHold() {
		Reply r = hold(tripAt(8), "A1", 1, 2, OWNER);
		assertThat(r.status()).isEqualTo(403);
		assertThat(r.<String>json("$.code")).isEqualTo("FORBIDDEN");
	}

	private String state(Reply map, String seatNo) {
		List<String> s = map.json("$.seats[?(@.seatNo=='" + seatNo + "')].state");
		return s.get(0);
	}

	private String tripAt(int hours) {
		return tripAt(hours, DHAKA);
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

	private Reply get(String uri, String phone) {
		return client.get().uri(uri).headers(h -> h.setBearerAuth(auth.login(phone))).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}

	private Reply delete(String uri, String phone) {
		return client.delete().uri(uri).headers(h -> h.setBearerAuth(auth.login(phone))).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
