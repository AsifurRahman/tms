package com.busfleet.tms.support;

import com.jayway.jsonpath.JsonPath;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;

/** Logs in over HTTP as a fixture user; pass the {@code @LocalServerPort}. All fixture users use {@link #PASSWORD}. */
public final class TestAuth {

	public static final String PASSWORD = "demo1234";

	private final RestClient client;

	public TestAuth(int port) {
		this.client = RestClient.create("http://localhost:" + port);
	}

	public String login(String phone) {
		String body = client.post().uri("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
				.body("{\"phone\":\"" + phone + "\",\"password\":\"" + PASSWORD + "\"}").retrieve()
				.body(String.class);
		return JsonPath.read(body, "$.accessToken");
	}

	public HttpHeaders bearer(String phone) {
		HttpHeaders headers = new HttpHeaders();
		headers.setBearerAuth(login(phone));
		return headers;
	}
}
