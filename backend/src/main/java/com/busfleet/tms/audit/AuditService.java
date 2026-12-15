package com.busfleet.tms.audit;

import com.busfleet.tms.identity.CurrentUser;
import java.sql.Timestamp;
import java.time.Clock;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Writes the append-only audit trail inside the caller's transaction, so it commits or rolls back with the action. */
@Service
public class AuditService {

	private final JdbcClient jdbc;
	private final JsonMapper json;
	private final Clock clock;

	AuditService(JdbcClient jdbc, JsonMapper json, Clock clock) {
		this.jdbc = jdbc;
		this.json = json;
		this.clock = clock;
	}

	@Transactional(propagation = Propagation.MANDATORY)
	public void record(AuditAction action, String entityType, UUID entityId, Object before, Object after) {
		CurrentUser user = CurrentUser.get();
		jdbc.sql("""
				insert into audit_log(tenant_id, user_id, action, entity_type, entity_id, before_json, after_json, at)
				values (:tenant, :user, :action, :type, :entity, cast(:before as jsonb), cast(:after as jsonb), :at)""")
				.param("tenant", user.tenantId()).param("user", user.userId()).param("action", action.name())
				.param("type", entityType).param("entity", entityId).param("before", toJson(before))
				.param("after", toJson(after)).param("at", Timestamp.from(clock.instant())).update();
	}

	private String toJson(Object value) {
		return value == null ? null : json.writeValueAsString(value);
	}
}
