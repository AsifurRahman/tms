create table staff (
    id         uuid primary key,
    tenant_id  uuid not null references tenant (id),
    name       text not null,
    phone      varchar(11),
    type       text not null check (type in ('DRIVER', 'SUPERVISOR', 'HELPER')),
    licence_no text
);

alter table staff enable row level security;

create policy staff_isolation on staff
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table seat_layout (
    id        uuid primary key,
    tenant_id uuid not null references tenant (id),
    name      text not null,
    rows      int  not null check (rows >= 1),
    cols      int  not null check (cols >= 1)
);

alter table seat_layout enable row level security;

create policy seat_layout_isolation on seat_layout
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table seat (
    tenant_id uuid       not null references tenant (id),
    layout_id uuid       not null references seat_layout (id),
    seat_no   varchar(4) not null,
    row_no    int        not null,
    col_no    int        not null,
    primary key (layout_id, seat_no)
);

alter table seat enable row level security;

create policy seat_isolation on seat
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table bus (
    id              uuid primary key,
    tenant_id       uuid not null references tenant (id),
    registration_no text not null,
    layout_id       uuid not null references seat_layout (id),
    bus_type        text not null check (bus_type in ('AC', 'NON_AC'))
);

alter table bus enable row level security;

create policy bus_isolation on bus
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table route (
    id        uuid primary key,
    tenant_id uuid not null references tenant (id),
    name      text not null
);

alter table route enable row level security;

create policy route_isolation on route
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table route_stop (
    tenant_id           uuid not null references tenant (id),
    route_id            uuid not null references route (id),
    seq                 int  not null check (seq >= 1),
    stop_name           text not null,
    stop_name_bn        text not null,
    minutes_from_origin int  not null check (minutes_from_origin >= 0),
    primary key (route_id, seq)
);

alter table route_stop enable row level security;

create policy route_stop_isolation on route_stop
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table fare (
    tenant_id     uuid   not null references tenant (id),
    route_id      uuid   not null references route (id),
    bus_type      text   not null check (bus_type in ('AC', 'NON_AC')),
    from_seq      int    not null,
    to_seq        int    not null,
    amount_poisha bigint not null check (amount_poisha >= 0),
    primary key (route_id, bus_type, from_seq, to_seq),
    check (from_seq < to_seq)
);

alter table fare enable row level security;

create policy fare_isolation on fare
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

create table trip (
    id                  uuid primary key,
    tenant_id           uuid        not null references tenant (id),
    route_id            uuid        not null references route (id),
    bus_id              uuid        not null references bus (id),
    departs_at          timestamptz not null,
    driver_staff_id     uuid references staff (id),
    supervisor_staff_id uuid references staff (id),
    status              text        not null default 'SCHEDULED'
        check (status in ('SCHEDULED', 'DEPARTED', 'CANCELLED'))
);

alter table trip enable row level security;

create policy trip_isolation on trip
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);
