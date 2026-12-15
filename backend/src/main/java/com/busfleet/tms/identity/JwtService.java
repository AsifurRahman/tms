package com.busfleet.tms.identity;

import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

	public static final Duration ACCESS_TTL = Duration.ofMinutes(15);

	private final JwtEncoder encoder;
	private final Clock clock;

	public JwtService(@Value("${tms.jwt.secret}") String secret, Clock clock) {
		this.encoder = new NimbusJwtEncoder(new ImmutableSecret<>(hmacKey(secret)));
		this.clock = clock;
	}

	static SecretKey hmacKey(String secret) {
		return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	public String accessToken(UUID userId, UUID tenantId, Role role, UUID counterId) {
		Instant now = clock.instant();
		JwtClaimsSet.Builder claims = JwtClaimsSet.builder().subject(userId.toString()).issuedAt(now)
				.expiresAt(now.plus(ACCESS_TTL)).claim("tid", tenantId.toString()).claim("role", role.name());
		if (counterId != null) {
			claims.claim("cid", counterId.toString());
		}
		JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
		return encoder.encode(JwtEncoderParameters.from(header, claims.build())).getTokenValue();
	}
}
