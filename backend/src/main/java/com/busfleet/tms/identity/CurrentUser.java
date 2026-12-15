package com.busfleet.tms.identity;

import com.busfleet.tms.common.ApiException;
import com.busfleet.tms.common.ErrorCode;
import java.util.UUID;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

/** The authenticated caller, derived from the verified access token. */
public record CurrentUser(UUID userId, UUID tenantId, Role role, UUID counterId) {

	public static CurrentUser get() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		if (auth == null || !(auth.getPrincipal() instanceof Jwt jwt)) {
			throw new ApiException(ErrorCode.UNAUTHORIZED, "Authentication required");
		}
		String cid = jwt.getClaimAsString("cid");
		return new CurrentUser(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getClaimAsString("tid")),
				Role.valueOf(jwt.getClaimAsString("role")), cid == null ? null : UUID.fromString(cid));
	}
}
