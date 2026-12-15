package com.busfleet.tms.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.busfleet.tms.support.IntegrationTest;
import com.busfleet.tms.support.TestAuth;
import com.busfleet.tms.support.TestDatabase;
import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.web.client.RestClient;

@IntegrationTest
class ErrorShapeTest {

	static final String PHONE = "01700000009";

	@LocalServerPort
	int port;

	RestClient client;
	UUID tenant;

	record Reply(int status, String body) {
		String json(String path) {
			return JsonPath.read(body, path);
		}
	}

	@BeforeEach
	void fixtures() {
		client = RestClient.create("http://localhost:" + port);
		tenant = UUID.randomUUID();
		var jdbc = TestDatabase.ownerJdbc();
		jdbc.sql("insert into tenant(id, name, ticket_prefix) values (:id, 'Err Tenant', :p)").param("id", tenant)
				.param("p", UUID.randomUUID().toString().substring(0, 4).toUpperCase()).update();
		jdbc.sql("""
				insert into app_user(id, tenant_id, name, phone, password_hash, role, active)
				values (:id, :t, 'Err', :phone, :hash, 'OWNER', true)""")
				.param("id", UUID.randomUUID()).param("t", tenant).param("phone", PHONE)
				.param("hash", PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(TestAuth.PASSWORD))
				.update();
	}

	@AfterEach
	void cleanup() {
		var jdbc = TestDatabase.ownerJdbc();
		jdbc.sql("delete from refresh_token where tenant_id = :t").param("t", tenant).update();
		jdbc.sql("delete from app_user where tenant_id = :t").param("t", tenant).update();
		jdbc.sql("delete from tenant where id = :t").param("t", tenant).update();
	}

	@Test
	void malformedLoginBodyIs400Validation() {
		Reply r = send("/api/v1/auth/login", "{", null);
		assertThat(r.status()).isEqualTo(400);
		assertThat(r.json("$.code")).isEqualTo("VALIDATION");
	}

	@Test
	void unexpectedExceptionIsJson500WithoutDetails() {
		Reply r = send("/api/v1/test/boom", null, new TestAuth(port).login(PHONE));
		assertThat(r.status()).isEqualTo(500);
		assertThat(r.json("$.code")).isEqualTo("INTERNAL");
		assertThat(r.body()).doesNotContain("secret");
	}

	@Test
	void nonExclusionIntegrityViolationIsJson500() {
		Reply r = send("/api/v1/test/unique", null, new TestAuth(port).login(PHONE));
		assertThat(r.status()).isEqualTo(500);
		assertThat(r.json("$.code")).isEqualTo("INTERNAL");
		assertThat(r.body()).doesNotContain("secret");
	}

	@Test
	void badUuidPathVariableIs400Validation() {
		Reply r = send("/api/v1/test/item/not-a-uuid", null, new TestAuth(port).login(PHONE));
		assertThat(r.status()).isEqualTo(400);
		assertThat(r.json("$.code")).isEqualTo("VALIDATION");
	}

	@Test
	void responseStatusExceptionKeepsStatus() {
		Reply r = send("/api/v1/test/status", null, new TestAuth(port).login(PHONE));
		assertThat(r.status()).isEqualTo(404);
		assertThat(r.json("$.code")).isEqualTo("NOT_FOUND");
	}

	@Test
	void unauthenticatedIsJson401() {
		Reply r = send("/api/v1/test/managers-only", null, null);
		assertThat(r.status()).isEqualTo(401);
		assertThat(r.json("$.code")).isEqualTo("UNAUTHORIZED");
	}

	@Test
	void forbiddenIsJson403() {
		Reply r = send("/api/v1/test/managers-only", null, new TestAuth(port).login(PHONE));
		assertThat(r.status()).isEqualTo(403);
		assertThat(r.json("$.code")).isEqualTo("FORBIDDEN");
	}

	/** POST with body when given, otherwise GET. */
	private Reply send(String uri, String body, String bearer) {
		RestClient.RequestHeadersSpec<?> spec = body == null ? client.get().uri(uri)
				: client.post().uri(uri).contentType(MediaType.APPLICATION_JSON).body(body);
		if (bearer != null) {
			spec = spec.headers(h -> h.setBearerAuth(bearer));
		}
		return spec.exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
