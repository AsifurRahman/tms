create table seat_allocation (
    id         uuid primary key,
    tenant_id  uuid        not null references tenant (id),
    trip_id    uuid        not null references trip (id),
    seat_no    varchar(4)  not null,
    from_seq   int         not null,
    to_seq     int         not null check (from_seq < to_seq),
    status     varchar(10) not null check (status in ('HELD', 'SOLD', 'CANCELLED', 'EXPIRED')),
    held_by    uuid        not null references app_user (id),
    expires_at timestamptz,
    client_id  uuid unique,
    created_at timestamptz not null,
    exclude using gist (trip_id with =, seat_no with =, int4range(from_seq, to_seq) with &&)
        where (status in ('HELD', 'SOLD'))
);

create index seat_allocation_trip_idx on seat_allocation (tenant_id, trip_id);

alter table seat_allocation enable row level security;

create policy seat_allocation_isolation on seat_allocation
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Reserved for agent/counter quotas (spec non-goal for the MVP slice); created but unused.
create table counter_quota (
    id         uuid primary key,
    tenant_id  uuid        not null references tenant (id),
    trip_id    uuid        not null references trip (id),
    counter_id uuid references counter (id),
    agent_id   uuid references app_user (id),
    seat_nos   text[]      not null,
    cutoff_at  timestamptz not null,
    status     varchar(10) not null check (status in ('ACTIVE', 'RELEASED'))
);

alter table counter_quota enable row level security;

create policy counter_quota_isolation on counter_quota
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Background sweeper runs without a tenant, so it is the one cross-tenant write; owned by tms_owner.
create function expire_stale_holds(p_now timestamptz)
    returns int
    language plpgsql security definer set search_path = public, pg_temp
as $$
declare
    n int;
begin
    update seat_allocation set status = 'EXPIRED'
    where status = 'HELD' and expires_at < p_now;
    get diagnostics n = row_count;
    return n;
end
$$;

revoke all on function expire_stale_holds(timestamptz) from public;
grant execute on function expire_stale_holds(timestamptz) to tms_app;
