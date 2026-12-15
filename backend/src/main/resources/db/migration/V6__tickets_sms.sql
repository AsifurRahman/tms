create table ticket (
    id              uuid primary key,
    tenant_id       uuid         not null references tenant (id),
    allocation_id   uuid         not null unique references seat_allocation (id),
    ticket_no       varchar(20)  not null,
    trip_id         uuid         not null references trip (id),
    seat_no         varchar(4)   not null,
    from_seq        int          not null,
    to_seq          int          not null check (from_seq < to_seq),
    passenger_name  varchar(100) not null,
    passenger_phone varchar(11)  not null,
    fare_poisha     bigint       not null check (fare_poisha >= 0),
    sold_by_user    uuid         not null references app_user (id),
    sold_by_counter uuid references counter (id),
    sold_at         timestamptz  not null,
    unique (tenant_id, ticket_no)
);

create index ticket_trip_idx on ticket (tenant_id, trip_id);

alter table ticket enable row level security;

create policy ticket_isolation on ticket
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table ticket_sequence (
    tenant_id  uuid   primary key references tenant (id),
    next_value bigint not null check (next_value >= 1)
);

alter table ticket_sequence enable row level security;

create policy ticket_sequence_isolation on ticket_sequence
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table sms_log (
    id           uuid primary key,
    tenant_id    uuid         not null references tenant (id),
    ticket_id    uuid references ticket (id),
    phone        varchar(11)  not null,
    body         text         not null,
    provider     varchar(30)  not null,
    status       varchar(10)  not null check (status in ('SENT', 'FAILED')),
    cost_poisha  bigint       not null default 0,
    created_at   timestamptz  not null
);

create index sms_log_ticket_idx on sms_log (tenant_id, ticket_id);

alter table sms_log enable row level security;

create policy sms_log_isolation on sms_log
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
