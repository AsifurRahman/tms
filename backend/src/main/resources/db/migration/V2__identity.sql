create table counter (
    id        uuid primary key,
    tenant_id uuid not null references tenant (id),
    name      text not null,
    stop_name text not null
);

alter table counter enable row level security;

create policy counter_isolation on counter
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table app_user (
    id              uuid primary key,
    tenant_id       uuid        not null references tenant (id),
    name            text        not null,
    phone           varchar(11) not null unique,
    password_hash   text        not null,
    role            text        not null check (role in ('OWNER', 'MANAGER', 'COUNTERMAN', 'SUPERVISOR', 'AGENT')),
    counter_id      uuid references counter (id),
    locale          varchar(2)  not null default 'bn',
    bangla_numerals boolean     not null default true,
    active          boolean     not null default true
);

alter table app_user enable row level security;

create policy app_user_isolation on app_user
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table refresh_token (
    id         uuid primary key,
    tenant_id  uuid        not null references tenant (id),
    user_id    uuid        not null references app_user (id),
    token_hash text        not null unique,
    expires_at timestamptz not null,
    revoked_at timestamptz
);

alter table refresh_token enable row level security;

create policy refresh_token_isolation on refresh_token
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- The only cross-tenant reads: login and refresh happen before the tenant is known.
-- Owned by tms_owner (Flyway user), which is not subject to RLS on its own tables.
create function auth_lookup(p_phone text)
    returns table (user_id uuid, tenant_id uuid, password_hash text, role text, counter_id uuid, active boolean)
    language sql stable security definer set search_path = public, pg_temp
as $$
    select u.id, u.tenant_id, u.password_hash, u.role, u.counter_id, u.active
    from app_user u where u.phone = p_phone
$$;

create function auth_refresh_lookup(p_token_hash text)
    returns table (token_id uuid, user_id uuid, tenant_id uuid, expires_at timestamptz, revoked_at timestamptz)
    language sql stable security definer set search_path = public, pg_temp
as $$
    select t.id, t.user_id, t.tenant_id, t.expires_at, t.revoked_at
    from refresh_token t where t.token_hash = p_token_hash
$$;

revoke all on function auth_lookup(text) from public;
revoke all on function auth_refresh_lookup(text) from public;
grant execute on function auth_lookup(text) to tms_app;
grant execute on function auth_refresh_lookup(text) to tms_app;
