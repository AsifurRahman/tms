package com.busfleet.tms.booking;

import static org.assertj.core.api.Assertions.assertThat;

import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestAuth;
import com.busfleet.tms.support.TestDatabase;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/** Proves a seat is never sold twice on overlapping segments, under real parallel HTTP contention. */
@IntegrationTest
class ConcurrentSaleTest {

	static final String DHAKA = "01700000003";
	static final String CUMILLA = "01700000004";

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	RestClient client;
	HttpHeaders dhaka;
	HttpHeaders cumilla;
	String trip;

	record Reply(int status, String code) {
	}

	record Sale(String seat, int from, int to, HttpHeaders auth) {
	}

	@BeforeEach
	void reset() {
		DemoFixture.resetAt(clock);
		client = RestClient.create("http://localhost:" + port);
		TestAuth auth = new TestAuth(port);
		dhaka = auth.bearer(DHAKA);
		cumilla = auth.bearer(CUMILLA);
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(8)).toString();
		String trips = client.get().uri("/api/v1/trips?date=2026-12-16").headers(h -> h.addAll(dhaka))
				.retrieve().body(String.class);
		trip = JsonPath.<List<String>>read(trips, "$[?(@.departsAt=='" + at + "')].id").get(0);
	}

	@AfterAll
	static void cleanup() {
		DemoFixture.seeder().deleteAll();
	}

	@Test
	void onlyOneOfManyOverlappingSalesWins() throws Exception {
		int[][] segments = { { 1, 4 }, { 1, 3 }, { 2, 4 } };
		List<Sale> sales = new ArrayList<>();
		for (int i = 0; i < 50; i++) {
			int[] s = segments[i % 3];
			sales.add(new Sale("C1", s[0], s[1], i % 2 == 0 ? dhaka : cumilla));
		}
		List<Reply> replies = runConcurrently(sales);

		assertThat(replies).filteredOn(r -> r.status() >= 500).as("5xx responses").isEmpty();
		assertThat(replies).filteredOn(r -> r.status() == 201).hasSize(1);
		assertThat(replies).filteredOn(r -> r.status() == 409 && "SEAT_TAKEN".equals(r.code())).hasSize(49);
		assertThat(soldCount("C1")).isEqualTo(1);
	}

	@Test
	void adjacentSegmentsBothWinUnderContention() throws Exception {
		List<Sale> sales = new ArrayList<>();
		for (int i = 0; i < 20; i++) {
			sales.add(new Sale("C2", 1, 2, i % 2 == 0 ? dhaka : cumilla));
			sales.add(new Sale("C2", 2, 4, i % 2 == 0 ? cumilla : dhaka));
		}
		List<Reply> replies = runConcurrently(sales);

		assertThat(replies).filteredOn(r -> r.status() >= 500).as("5xx responses").isEmpty();
		assertThat(replies).filteredOn(r -> r.status() == 201).hasSize(2);
		assertThat(replies).filteredOn(r -> r.status() == 409 && "SEAT_TAKEN".equals(r.code())).hasSize(38);
		assertThat(soldCount("C2")).isEqualTo(2);
		Integer segments = TestDatabase.ownerJdbc()
				.sql("select count(distinct from_seq) from seat_allocation where seat_no = 'C2' and status = 'SOLD'")
				.query(Integer.class).single();
		assertThat(segments).isEqualTo(2);
	}

	private List<Reply> runConcurrently(List<Sale> sales) throws Exception {
		ExecutorService pool = Executors.newFixedThreadPool(16);
		try {
			CountDownLatch gate = new CountDownLatch(1);
			List<Future<Reply>> futures = new ArrayList<>();
			for (Sale sale : sales) {
				Callable<Reply> task = () -> {
					if (!gate.await(30, TimeUnit.SECONDS)) {
						throw new IllegalStateException("start gate never opened");
					}
					return sell(sale);
				};
				futures.add(pool.submit(task));
			}
			gate.countDown();
			List<Reply> replies = new ArrayList<>();
			for (Future<Reply> f : futures) {
				replies.add(f.get(60, TimeUnit.SECONDS));
			}
			return replies;
		}
		finally {
			pool.shutdownNow();
		}
	}

	private Reply sell(Sale s) {
		String body = "{\"tripId\":\"" + trip + "\",\"seatNo\":\"" + s.seat() + "\",\"fromSeq\":" + s.from()
				+ ",\"toSeq\":" + s.to() + ",\"passengerName\":\"Rahim Uddin\",\"passengerPhone\":\"01712345678\"}";
		return client.post().uri("/api/v1/tickets").contentType(MediaType.APPLICATION_JSON)
				.headers(h -> h.addAll(s.auth())).body(body).exchange((req, res) -> {
					String text = new String(res.getBody().readAllBytes());
					String code = null;
					if (res.getStatusCode().value() >= 400) {
						try {
							code = JsonPath.read(text, "$.code");
						}
						catch (RuntimeException e) {
							code = "UNPARSEABLE:" + text;
						}
					}
					return new Reply(res.getStatusCode().value(), code);
				});
	}

	private int soldCount(String seat) {
		return TestDatabase.ownerJdbc()
				.sql("select count(*) from seat_allocation where seat_no = :s and status = 'SOLD'")
				.param("s", seat).query(Integer.class).single();
	}
}
