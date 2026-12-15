package com.busfleet.tms.trip;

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
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.web.client.RestClient;

@IntegrationTest
class TripApiTest {

	static final String DHAKA_COUNTERMAN = "01700000003";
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
	void listsTripsByDhakaDate() {
		Reply today = get("/api/v1/trips?date=2026-12-16", DHAKA_COUNTERMAN);
		assertThat(today.status()).isEqualTo(200);
		assertThat(today.<Integer>json("$.length()")).isEqualTo(3);
		List<String> departs = today.json("$[*].departsAt");
		assertThat(departs).containsExactly(
				DemoFixture.BASELINE.plus(Duration.ofHours(1)).toString(),
				DemoFixture.BASELINE.plus(Duration.ofHours(4)).toString(),
				DemoFixture.BASELINE.plus(Duration.ofHours(8)).toString());
		assertThat(today.<String>json("$[0].routeName")).isEqualTo("Dhaka - Chattogram");
		assertThat(today.<String>json("$[0].busType")).isEqualTo("NON_AC");
		assertThat(today.<String>json("$[0].status")).isEqualTo("SCHEDULED");
		assertThat(today.<Integer>json("$[0].seatsTotal")).isEqualTo(40);
		assertThat(today.<Integer>json("$[0].seatsSold")).isEqualTo(0);

		Reply tomorrow = get("/api/v1/trips?date=2026-12-17", DHAKA_COUNTERMAN);
		assertThat(tomorrow.<Integer>json("$.length()")).isEqualTo(4);
		List<String> tomorrowDeparts = tomorrow.json("$[*].departsAt");
		assertThat(tomorrowDeparts).isSorted();
	}

	@Test
	void defaultsToTodayInDhaka() {
		Reply r = get("/api/v1/trips", DHAKA_COUNTERMAN);
		assertThat(r.<Integer>json("$.length()")).isEqualTo(3);
	}

	@Test
	void badDateIs400() {
		Reply r = get("/api/v1/trips?date=16-12-2026", DHAKA_COUNTERMAN);
		assertThat(r.status()).isEqualTo(400);
		assertThat(r.<String>json("$.code")).isEqualTo("VALIDATION");
	}

	@Test
	void detailHasStopTimes() {
		String id = get("/api/v1/trips?date=2026-12-16", DHAKA_COUNTERMAN).json("$[0].id");
		Reply r = get("/api/v1/trips/" + id, DHAKA_COUNTERMAN);
		assertThat(r.status()).isEqualTo(200);
		Instant departs = Instant.parse(r.json("$.departsAt"));
		assertThat(r.<Integer>json("$.stops.length()")).isEqualTo(4);
		assertThat(r.<Integer>json("$.stops[1].seq")).isEqualTo(2);
		assertThat(r.<String>json("$.stops[1].name")).isEqualTo("Cumilla");
		assertThat(r.<String>json("$.stops[1].nameBn")).isEqualTo("কুমিল্লা");
		assertThat(Instant.parse(r.json("$.stops[1].departsAt"))).isEqualTo(departs.plus(Duration.ofMinutes(120)));
		assertThat(r.<String>json("$.bus.registrationNo")).isEqualTo("DHAKA METRO-BA 11-0001");
		assertThat(r.<String>json("$.bus.busType")).isEqualTo("NON_AC");
		assertThat(r.<Integer>json("$.layout.rows")).isEqualTo(10);
		assertThat(r.<Integer>json("$.layout.cols")).isEqualTo(4);
		assertThat(r.<Integer>json("$.layout.seats.length()")).isEqualTo(40);
		assertThat(r.<Integer>json("$.layout.seats[0].row")).isEqualTo(1);
		assertThat(r.<Integer>json("$.layout.seats[0].col")).isEqualTo(1);
		assertThat(r.<Boolean>json("$.segmentResaleEnabled")).isNotNull();
	}

	@Test
	void otherTenantTripIs404() {
		String id = get("/api/v1/trips?date=2026-12-16", DHAKA_COUNTERMAN).json("$[0].id");
		Reply r = get("/api/v1/trips/" + id, TEST_COUNTERMAN);
		assertThat(r.status()).isEqualTo(404);
		assertThat(r.<String>json("$.code")).isEqualTo("NOT_FOUND");
	}

	private Reply get(String uri, String phone) {
		return client.get().uri(uri).headers(h -> h.setBearerAuth(auth.login(phone))).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
