-- Run once as migration owner. Set the application role password separately.
begin;
create role labs_daar_app login noinherit nosuperuser nocreatedb nocreaterole nobypassrls;
create schema labs_daar;
revoke all on schema labs_daar from public;
grant usage on schema labs_daar to labs_daar_app;
create table labs_daar.workspaces (
 workspace text primary key check(length(workspace)=64),
 version uuid not null,
 state jsonb not null,
 saved_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 days'
);
create index on labs_daar.workspaces(expires_at);

alter table labs_daar.workspaces enable row level security;
create policy isolate_workspace on labs_daar.workspaces for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.workspaces to labs_daar_app;
create table labs_daar.rate_limits (
 bucket text primary key, hits integer not null default 1, created_at timestamptz not null default now()
);
alter table labs_daar.rate_limits enable row level security;
create policy throttle on labs_daar.rate_limits for all to labs_daar_app using(true) with check(true);
grant select,insert,update on labs_daar.rate_limits to labs_daar_app;

create table labs_daar.products (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.products enable row level security;
create policy isolate_workspace on labs_daar.products for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.products to labs_daar_app;

create table labs_daar.designers (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.designers enable row level security;
create policy isolate_workspace on labs_daar.designers for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.designers to labs_daar_app;

create table labs_daar.inventory (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.inventory enable row level security;
create policy isolate_workspace on labs_daar.inventory for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.inventory to labs_daar_app;

create table labs_daar.carts (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.carts enable row level security;
create policy isolate_workspace on labs_daar.carts for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.carts to labs_daar_app;

create table labs_daar.favorites (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.favorites enable row level security;
create policy isolate_workspace on labs_daar.favorites for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.favorites to labs_daar_app;

create table labs_daar.orders (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.orders enable row level security;
create policy isolate_workspace on labs_daar.orders for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.orders to labs_daar_app;

create table labs_daar.order_items (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.order_items enable row level security;
create policy isolate_workspace on labs_daar.order_items for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.order_items to labs_daar_app;

create table labs_daar.rooms (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.rooms enable row level security;
create policy isolate_workspace on labs_daar.rooms for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.rooms to labs_daar_app;

create table labs_daar.returns (
 workspace text not null references labs_daar.workspaces(workspace) on delete cascade,
 ordinal integer not null check(ordinal between 1 and 2500),
 payload jsonb not null,
 primary key(workspace,ordinal)
);

alter table labs_daar.returns enable row level security;
create policy isolate_workspace on labs_daar.returns for all to labs_daar_app
 using (workspace = nullif(current_setting('labs.owner',true),''))
 with check (workspace = nullif(current_setting('labs.owner',true),''));
grant select,insert,update,delete on labs_daar.returns to labs_daar_app;
commit;
