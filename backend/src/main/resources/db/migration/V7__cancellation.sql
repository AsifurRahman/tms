create table cancellation_policy (
    id                 uuid primary key,
    tenant_id          uuid not null references tenant (id),
    min_minutes_before int  not null check (min_minutes_before >= 0),
    max_minutes_before int check (max_minutes_before is null or max_minutes_before > min_minutes_before),
    refund_percent     int  not null check (refund_percent between 0 and 100)
);

create index cancellation_policy_tenant_idx on cancellation_policy (tenant_id);

alter table cancellation_policy enable row level security;

create policy cancellation_policy_isolation on cancellation_policy
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table refund (
    id                uuid primary key,
    tenant_id         uuid         not null references tenant (id),
    ticket_id         uuid         not null unique references ticket (id),
    amount_poisha     bigint       not null check (amount_poisha >= 0),
    percent           int          not null check (percent between 0 and 100),
    reason            varchar(200),
    requested_by      uuid         not null references app_user (id),
    approved_by       uuid references app_user (id),
    paid_by_counter   uuid references counter (id),
    status            varchar(10)  not null check (status in ('PAID')),
    created_at        timestamptz  not null
);

create index refund_counter_idx on refund (tenant_id, paid_by_counter, created_at);

alter table refund enable row level security;

create policy refund_isolation on refund
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
