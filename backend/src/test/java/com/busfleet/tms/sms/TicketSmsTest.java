package com.busfleet.tms.sms;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doThrow;

import com.busfleet.tms.support.DemoFixture;
import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.MutableClock;
import com.busfleet.tms.support.TestAuth;
import com.busfleet.tms.support.TestDatabase;
import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.web.client.RestClient;

@IntegrationTest
class TicketSmsTest {

	static final String DHAKA = "01700000003";

	@LocalServerPort
	int port;

	@Autowired
	MutableClock clock;

	@MockitoSpyBean
	SmsGateway gateway;

	RestClient client;
	TestAuth auth;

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
	void smsLoggedAfterSale() throws Exception {
		assertThat(sellA1()).isEqualTo(201);
		Map<String, Object> row = awaitLog();
		assertThat(row.get("status")).isEqualTo("SENT");
		assertThat(row.get("phone")).isEqualTo("01712345678");
		String body = (String) row.get("body");
		assertThat(body).contains("DP-000001").contains("আসন A1").contains("ঢাকা থেকে চট্টগ্রাম")
				.contains("ভাড়া ৳600").contains("Demo Paribahan");
		assertThat(body).containsPattern("\\d{1,2} \\w{3} \\d{1,2}:\\d{2} (AM|PM)");
	}

	@Test
	void smsFailureDoesNotFailSale() throws Exception {
		doThrow(new IllegalStateException("gateway down")).when(gateway).send(anyString(), anyString());
		assertThat(sellA1()).isEqualTo(201);
		Map<String, Object> row = awaitLog();
		assertThat(row.get("status")).isEqualTo("FAILED");
		assertThat((String) row.get("body")).contains("DP-000001");
	}

	private Map<String, Object> awaitLog() throws InterruptedException {
		long deadline = System.nanoTime() + Duration.ofSeconds(5).toNanos();
		while (System.nanoTime() < deadline) {
			List<Map<String, Object>> rows = TestDatabase.ownerJdbc()
					.sql("select status, phone, body from sms_log").query().listOfRows();
			if (!rows.isEmpty()) {
				assertThat(rows).hasSize(1);
				return rows.get(0);
			}
			Thread.sleep(50);
		}
		throw new AssertionError("no sms_log row within 5s");
	}

	private int sellA1() {
		String at = DemoFixture.BASELINE.plus(Duration.ofHours(8)).toString();
		String token = auth.login(DHAKA);
		String trips = client.get().uri("/api/v1/trips?date=2026-12-16").headers(h -> h.setBearerAuth(token))
				.retrieve().body(String.class);
		String trip = JsonPath.<List<String>>read(trips, "$[?(@.departsAt=='" + at + "')].id").get(0);
		return client.post().uri("/api/v1/tickets").contentType(MediaType.APPLICATION_JSON)
				.headers(h -> h.setBearerAuth(token))
				.body("{\"tripId\":\"" + trip + "\",\"seatNo\":\"A1\",\"fromSeq\":1,\"toSeq\":4,"
						+ "\"passengerName\":\"Rahim Uddin\",\"passengerPhone\":\"01712345678\"}")
				.exchange((req, res) -> res.getStatusCode().value());
	}
}
