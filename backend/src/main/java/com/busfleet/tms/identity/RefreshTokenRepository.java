package com.busfleet.tms.identity;

import com.busfleet.tms.tenant.TenantContext;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class RefreshTokenRepository {

	record Stored(UUID tokenId, UUID userId, UUID tenantId, Instant expiresAt, Instant revokedAt) {
	}

	private final JdbcClient jdbc;

	RefreshTokenRepository(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	/** Cross-tenant lookup through the SECURITY DEFINER function; needs no tenant context. */
	Optional<Stored> findByHash(String tokenHash) {
		return jdbc.sql("select token_id, user_id, tenant_id, expires_at, revoked_at from auth_refresh_lookup(:h)")
				.param("h", tokenHash).query((rs, n) -> {
					Timestamp revoked = rs.getTimestamp("revoked_at");
					return new Stored(rs.getObject("token_id", UUID.class), rs.getObject("user_id", UUID.class),
							rs.getObject("tenant_id", UUID.class), rs.getTimestamp("expires_at").toInstant(),
							revoked == null ? null : revoked.toInstant());
				}).optional();
	}

	/** Requires a tenant transaction. */
	void insert(UUID tenantId, UUID userId, String tokenHash, Instant expiresAt) {
		jdbc.sql("""
				insert into refresh_token(id, tenant_id, user_id, token_hash, expires_at)
				values (:id, :t, :u, :h, :e)""")
				.param("id", UUID.randomUUID()).param("t", tenantId).param("u", userId).param("h", tokenHash)
				.param("e", Timestamp.from(expiresAt)).update();
	}

	/** Requires a tenant transaction. Returns false when the token was already revoked (reuse or lost race). */
	boolean revoke(UUID tokenId, Instant now) {
		return jdbc.sql("update refresh_token set revoked_at = :now where id = :id and tenant_id = :tenantId and revoked_at is null")
				.param("now", Timestamp.from(now)).param("id", tokenId)
				.param("tenantId", TenantContext.required()).update() == 1;
	}
}
