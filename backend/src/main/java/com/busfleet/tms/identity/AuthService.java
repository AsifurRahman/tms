package com.busfleet.tms.identity;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import com.busfleet.tms.tenant.TenantContext;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class AuthService {

	static final Duration REFRESH_TTL = Duration.ofDays(30);
	private static final String BAD_LOGIN = "Invalid phone or password";
	private static final String BAD_REFRESH = "Invalid refresh token";

	public record UserView(UUID id, String name, Role role, UUID tenantId, UUID counterId, String locale) {
	}

	public record AuthResult(String accessToken, String refreshToken, UserView user) {
	}

	private record Credentials(UUID userId, UUID tenantId, String passwordHash, boolean active) {
	}

	private record UserRow(String name, Role role, UUID counterId, String locale, boolean active) {
	}

	private final JdbcClient jdbc;
	private final TransactionTemplate tx;
	private final JwtService jwt;
	private final RefreshTokenRepository refreshTokens;
	private final Clock clock;
	private final PasswordEncoder encoder = PasswordEncoderFactories.createDelegatingPasswordEncoder();
	private final SecureRandom random = new SecureRandom();
	/** Verified against when the phone is unknown, so both failures cost the same. */
	private final String dummyHash = encoder.encode("not-a-real-password");

	AuthService(JdbcClient jdbc, PlatformTransactionManager txManager, JwtService jwt,
			RefreshTokenRepository refreshTokens, Clock clock) {
		this.jdbc = jdbc;
		this.tx = new TransactionTemplate(txManager);
		this.jwt = jwt;
		this.refreshTokens = refreshTokens;
		this.clock = clock;
	}

	public AuthResult login(String phone, String password) {
		Optional<Credentials> found = jdbc
				.sql("select user_id, tenant_id, password_hash, active from auth_lookup(:p)").param("p", phone)
				.query((rs, n) -> new Credentials(rs.getObject("user_id", UUID.class),
						rs.getObject("tenant_id", UUID.class), rs.getString("password_hash"), rs.getBoolean("active")))
				.optional();
		boolean matches = encoder.matches(password, found.map(Credentials::passwordHash).orElse(dummyHash));
		if (found.isEmpty() || !matches || !found.get().active()) {
			throw new ApiException(ErrorCode.UNAUTHORIZED, BAD_LOGIN);
		}
		Credentials c = found.get();
		return TenantContext.callAs(c.tenantId(), () -> tx.execute(s -> issue(c.userId(), c.tenantId())));
	}

	public AuthResult refresh(String refreshToken) {
		RefreshTokenRepository.Stored stored = refreshTokens.findByHash(hash(refreshToken))
				.orElseThrow(() -> new ApiException(ErrorCode.UNAUTHORIZED, BAD_REFRESH));
		Instant now = clock.instant();
		if (stored.revokedAt() != null || !stored.expiresAt().isAfter(now)) {
			throw new ApiException(ErrorCode.UNAUTHORIZED, BAD_REFRESH);
		}
		return TenantContext.callAs(stored.tenantId(), () -> tx.execute(s -> {
			if (!refreshTokens.revoke(stored.tokenId(), now)) {
				throw new ApiException(ErrorCode.UNAUTHORIZED, BAD_REFRESH);
			}
			return issue(stored.userId(), stored.tenantId());
		}));
	}

	/** Must run in a tenant transaction. */
	private AuthResult issue(UUID userId, UUID tenantId) {
		UserRow u = jdbc.sql("select name, role, counter_id, locale, active from app_user where id = :id and tenant_id = :tenantId")
				.param("id", userId).param("tenantId", tenantId)
				.query((rs, n) -> new UserRow(rs.getString("name"), Role.valueOf(rs.getString("role")),
						rs.getObject("counter_id", UUID.class), rs.getString("locale"), rs.getBoolean("active")))
				.optional().orElseThrow(() -> new ApiException(ErrorCode.UNAUTHORIZED, BAD_REFRESH));
		if (!u.active()) {
			throw new ApiException(ErrorCode.UNAUTHORIZED, BAD_REFRESH);
		}
		byte[] raw = new byte[32];
		random.nextBytes(raw);
		String refresh = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
		refreshTokens.insert(tenantId, userId, hash(refresh), clock.instant().plus(REFRESH_TTL));
		return new AuthResult(jwt.accessToken(userId, tenantId, u.role(), u.counterId()), refresh,
				new UserView(userId, u.name(), u.role(), tenantId, u.counterId(), u.locale()));
	}

	static String hash(String token) {
		try {
			return HexFormat.of()
					.formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
		}
		catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException(e);
		}
	}
}
