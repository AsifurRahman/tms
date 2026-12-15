create table cash_closing (
    id              uuid primary key,
    tenant_id       uuid        not null references tenant (id),
    counter_id      uuid        not null references counter (id),
    period_start    timestamptz not null,
    period_end      timestamptz not null,
    expected_poisha bigint      not null,
    actual_poisha   bigint      not null check (actual_poisha >= 0),
    difference_poisha bigint    not null,
    closed_by       uuid        not null references app_user (id),
    supersedes_id   uuid unique references cash_closing (id),
    created_at      timestamptz not null,
    check (period_start <= period_end),
    check (difference_poisha = actual_poisha - expected_poisha)
);

create index cash_closing_counter_idx on cash_closing (tenant_id, counter_id, period_end);

-- Cash position sums sales per counter over a time window.
create index ticket_counter_sold_idx on ticket (tenant_id, sold_by_counter, sold_at);

alter table cash_closing enable row level security;

create policy cash_closing_isolation on cash_closing
    using (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid)
    with check (tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid);

-- Corrections are new rows: the application role may insert and read, never alter or remove.
revoke update, delete, truncate on cash_closing from tms_app;
