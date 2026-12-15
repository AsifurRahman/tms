create table audit_log (
    id          bigserial primary key,
    tenant_id   uuid        not null references tenant (id),
    user_id     uuid        not null references app_user (id),
    action      text        not null,
    entity_type text        not null,
    entity_id   uuid        not null,
    before_json jsonb,
    after_json  jsonb,
    at          timestamptz not null
);

alter table audit_log enable row level security;

create policy audit_log_isolation on audit_log
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Append-only: the application role may insert and read, never alter or remove.
revoke update, delete, truncate on audit_log from tms_app;
