create extension if not exists btree_gist;

-- Tables created later by tms_owner are automatically usable by the app role.
alter default privileges for role tms_owner in schema public
    grant select, insert, update, delete on tables to tms_app;
alter default privileges for role tms_owner in schema public
    grant usage, select on sequences to tms_app;

create table tenant (
    id                           uuid primary key,
    name                         text        not null,
    ticket_prefix                varchar(4)  not null unique,
    segment_resale_enabled       boolean     not null default true,
    hold_minutes                 int         not null default 5,
    quota_cutoff_minutes         int         not null default 120,
    refund_approval_limit_poisha bigint      not null default 100000,
    is_demo                      boolean     not null default false,
    created_at                   timestamptz not null default now()
);

alter table tenant enable row level security;

create policy tenant_isolation on tenant
    using (id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (id = nullif(current_setting('app.tenant_id', true), '')::uuid);

grant select, insert, update, delete on tenant to tms_app;
