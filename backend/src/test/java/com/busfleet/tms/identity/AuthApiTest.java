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
class AuthApiTest {

	static final String PHONE = "01700000003";

	@LocalServerPort
	int port;

	RestClient client;
	UUID tenant;
	UUID counter;
	UUID user;

	record Reply(int status, String body) {
		String json(String path) {
			return JsonPath.read(body, path);
		}
	}

	@BeforeEach
	void fixtures() {
		client = RestClient.create("http://localhost:" + port);
		tenant = UUID.randomUUID();
		counter = UUID.randomUUID();
		user = UUID.randomUUID();
		var jdbc = TestDatabase.ownerJdbc();
		jdbc.sql("insert into tenant(id, name, ticket_prefix) values (:id, 'Auth Tenant', :p)").param("id", tenant)
				.param("p", UUID.randomUUID().toString().substring(0, 4).toUpperCase()).update();
		jdbc.sql("insert into counter(id, tenant_id, name, stop_name) values (:id, :t, 'Counter 1', 'Gabtoli')")
				.param("id", counter).param("t", tenant).update();
		jdbc.sql("""
				insert into app_user(id, tenant_id, name, phone, password_hash, role, counter_id, active)
				values (:id, :t, 'Rahim', :phone, :hash, 'COUNTERMAN', :c, true)""")
				.param("id", user).param("t", tenant).param("phone", PHONE)
				.param("hash", PasswordEncoderFactories.createDelegatingPasswordEncoder().encode(TestAuth.PASSWORD))
				.param("c", counter).update();
	}

	@AfterEach
	void cleanup() {
		var jdbc = TestDatabase.ownerJdbc();
		jdbc.sql("delete from refresh_token where tenant_id = :t").param("t", tenant).update();
		jdbc.sql("delete from app_user where tenant_id = :t").param("t", tenant).update();
		jdbc.sql("delete from counter where tenant_id = :t").param("t", tenant).update();
		jdbc.sql("delete from tenant where id = :t").param("t", tenant).update();
	}

	@Test
	void loginReturnsTokensAndUser() {
		Reply r = post("/api/v1/auth/login", login(PHONE, TestAuth.PASSWORD));
		assertThat(r.status()).isEqualTo(200);
		assertThat(r.json("$.accessToken")).isNotBlank();
		assertThat(r.json("$.refreshToken")).isNotBlank();
		assertThat(r.json("$.user.role")).isEqualTo("COUNTERMAN");
		assertThat(r.json("$.user.counterId")).isEqualTo(counter.toString());
		assertThat(r.json("$.user.tenantId")).isEqualTo(tenant.toString());
		assertThat(r.json("$.user.locale")).isEqualTo("bn");
	}

	@Test
	void wrongPasswordIs401() {
		Reply r = post("/api/v1/auth/login", login(PHONE, "wrong-password"));
		assertThat(r.status()).isEqualTo(401);
		assertThat(r.json("$.code")).isEqualTo("UNAUTHORIZED");
	}

	@Test
	void unknownPhoneIs401WithSameMessage() {
		Reply wrong = post("/api/v1/auth/login", login(PHONE, "wrong-password"));
		Reply unknown = post("/api/v1/auth/login", login("01799999999", TestAuth.PASSWORD));
		assertThat(unknown.status()).isEqualTo(401);
		assertThat(unknown.json("$.message")).isEqualTo(wrong.json("$.message"));
	}

	@Test
	void apiWithoutTokenIs401() {
		Reply r = get("/api/v1/trips", null);
		assertThat(r.status()).isEqualTo(401);
		assertThat(r.json("$.code")).isEqualTo("UNAUTHORIZED");
	}

	@Test
	void accessTokenIsAcceptedByTheApi() {
		String token = new TestAuth(port).login(PHONE);
		// no /api/v1/trips controller yet: an authenticated request gets past security and reaches routing (404)
		assertThat(get("/api/v1/trips", token).status()).isEqualTo(404);
	}

	@Test
	void refreshRotatesToken() {
		String refresh = post("/api/v1/auth/login", login(PHONE, TestAuth.PASSWORD)).json("$.refreshToken");
		Reply first = post("/api/v1/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}");
		assertThat(first.status()).isEqualTo(200);
		assertThat(first.json("$.refreshToken")).isNotEqualTo(refresh);
		Reply second = post("/api/v1/auth/refresh", "{\"refreshToken\":\"" + refresh + "\"}");
		assertThat(second.status()).isEqualTo(401);
		assertThat(second.json("$.code")).isEqualTo("UNAUTHORIZED");
	}

	@Test
	void inactiveUserCannotLogin() {
		TestDatabase.ownerJdbc().sql("update app_user set active = false where id = :id").param("id", user).update();
		assertThat(post("/api/v1/auth/login", login(PHONE, TestAuth.PASSWORD)).status()).isEqualTo(401);
	}

	@Test
	void blankPhoneIsValidationError() {
		Reply r = post("/api/v1/auth/login", login("", TestAuth.PASSWORD));
		assertThat(r.status()).isEqualTo(400);
		assertThat(r.json("$.code")).isEqualTo("VALIDATION");
	}

	private static String login(String phone, String password) {
		return "{\"phone\":\"" + phone + "\",\"password\":\"" + password + "\"}";
	}

	private Reply post(String uri, String json) {
		return client.post().uri(uri).contentType(MediaType.APPLICATION_JSON).body(json).exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}

	private Reply get(String uri, String bearer) {
		var spec = client.get().uri(uri);
		if (bearer != null) {
			spec.headers(h -> h.setBearerAuth(bearer));
		}
		return spec.exchange(
				(req, res) -> new Reply(res.getStatusCode().value(), new String(res.getBody().readAllBytes())));
	}
}
