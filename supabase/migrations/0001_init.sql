-- ============================================================================
-- Дашборд продаж — начальная схема Supabase
-- Выполнить целиком в Supabase Studio → SQL Editor (или через `supabase db push`)
-- ============================================================================

create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ПРОФИЛИ ПОЛЬЗОВАТЕЛЕЙ (роль + направление, привязка к auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'user' check (role in ('admin', 'user')),
  direction_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Автосоздание профиля при регистрации пользователя
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, new.raw_user_meta_data->>'full_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Хелпер для RLS: роль/направление текущего пользователя
create or replace function public.current_role_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.current_direction_code()
returns text language sql stable security definer set search_path = public as $$
  select direction_code from public.profiles where id = auth.uid();
$$;

-- ----------------------------------------------------------------------------
-- 2. СПРАВОЧНИКИ (Direction, SKU, Customer, Manager)
-- ----------------------------------------------------------------------------
create table if not exists public.directions (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  description text,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

create table if not exists public.skus (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  volume_liters numeric,
  direction_code text references public.directions(code) on update cascade,
  category text,
  is_new boolean not null default false,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  bin text,
  direction_code text references public.directions(code) on update cascade,
  manager_code text,
  is_new boolean not null default false,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

create table if not exists public.managers (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  direction_code text references public.directions(code) on update cascade,
  is_new boolean not null default false,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);

alter table public.customers
  add constraint customers_manager_code_fkey foreign key (manager_code)
  references public.managers(code) on update cascade deferrable initially deferred;

-- ----------------------------------------------------------------------------
-- 3. ФАКТ-ТАБЛИЦЫ
-- ----------------------------------------------------------------------------
create table if not exists public.sales_facts (
  id uuid primary key default gen_random_uuid(),
  period text not null,                  -- 'YYYY-MM'
  shipment_date date,
  document_id text,
  direction_code text,
  sku_code text,
  customer_code text,
  manager_code text,
  warehouse text,
  quantity numeric default 0,
  liters numeric default 0,
  revenue numeric default 0,
  upload_period_id uuid,
  created_date timestamptz not null default now()
);
create index if not exists sales_facts_period_idx on public.sales_facts(period);
create index if not exists sales_facts_direction_idx on public.sales_facts(direction_code);
create index if not exists sales_facts_sku_idx on public.sales_facts(sku_code);
create index if not exists sales_facts_customer_idx on public.sales_facts(customer_code);

create table if not exists public.stock_balances (
  id uuid primary key default gen_random_uuid(),
  period text not null,
  warehouse text,
  brand text,
  direction_code text,
  sku_code text,
  sku_name text,
  quantity numeric default 0,
  upload_period_id uuid,
  created_date timestamptz not null default now()
);
create index if not exists stock_balances_period_idx on public.stock_balances(period);
create index if not exists stock_balances_direction_idx on public.stock_balances(direction_code);

create table if not exists public.profit_facts (
  id uuid primary key default gen_random_uuid(),
  period text not null,
  direction_code text,
  sku_code text,
  customer_code text,
  quantity numeric default 0,
  revenue numeric default 0,
  cost numeric default 0,
  profit numeric default 0,
  upload_period_id uuid,
  created_date timestamptz not null default now()
);
create index if not exists profit_facts_period_idx on public.profit_facts(period);
create index if not exists profit_facts_direction_idx on public.profit_facts(direction_code);

-- ----------------------------------------------------------------------------
-- 4. ИМПОРТ: история загрузок + лог сборки (контроль качества)
-- ----------------------------------------------------------------------------
create table if not exists public.upload_periods (
  id uuid primary key default gen_random_uuid(),
  period text not null,
  report_type text not null check (report_type in ('sales', 'stock', 'profit')),
  file_name text,
  status text not null default 'processing' check (status in ('processing', 'success', 'error')),
  rows_processed integer default 0,
  revenue_total numeric,
  revenue_check_diff numeric,           -- расхождение с исходником, должно быть 0
  new_skus integer default 0,
  new_customers integer default 0,
  new_managers integer default 0,
  error_message text,
  created_by uuid references auth.users(id),
  created_date timestamptz not null default now()
);
create index if not exists upload_periods_period_idx on public.upload_periods(period);

alter table public.sales_facts add constraint sales_facts_upload_fk
  foreign key (upload_period_id) references public.upload_periods(id) on delete set null;
alter table public.stock_balances add constraint stock_balances_upload_fk
  foreign key (upload_period_id) references public.upload_periods(id) on delete set null;
alter table public.profit_facts add constraint profit_facts_upload_fk
  foreign key (upload_period_id) references public.upload_periods(id) on delete set null;

create table if not exists public.build_logs (
  id uuid primary key default gen_random_uuid(),
  upload_period_id uuid references public.upload_periods(id) on delete cascade,
  level text not null default 'info' check (level in ('info', 'warning', 'error')),
  message text not null,
  created_date timestamptz not null default now()
);
create index if not exists build_logs_upload_idx on public.build_logs(upload_period_id);

-- ----------------------------------------------------------------------------
-- 5. НАСТРАИВАЕМЫЕ ОТЧЁТЫ (Excel-подобный конструктор, сохранённые виды)
-- ----------------------------------------------------------------------------
create table if not exists public.report_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  report_type text not null check (report_type in ('sales', 'stock', 'profit')),
  config jsonb not null default '{}'::jsonb,   -- {rows:[], cols:[], measures:[], filters:{}, columnOrder:[], columnWidths:{}}
  owner uuid references auth.users(id) on delete cascade,
  is_shared boolean not null default false,
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now()
);
create index if not exists report_templates_owner_idx on public.report_templates(owner);

-- ============================================================================
-- ROW LEVEL SECURITY
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.directions enable row level security;
alter table public.skus enable row level security;
alter table public.customers enable row level security;
alter table public.managers enable row level security;
alter table public.sales_facts enable row level security;
alter table public.stock_balances enable row level security;
alter table public.profit_facts enable row level security;
alter table public.upload_periods enable row level security;
alter table public.build_logs enable row level security;
alter table public.report_templates enable row level security;

-- profiles: пользователь видит и правит только себя; админ видит всех
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.current_role_is_admin());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (id = auth.uid() or public.current_role_is_admin());
drop policy if exists profiles_admin_all on public.profiles;
create policy profiles_admin_insert on public.profiles for insert
  with check (id = auth.uid() or public.current_role_is_admin());

-- справочники: читать могут все авторизованные, писать — только admin
drop policy if exists directions_select on public.directions;
create policy directions_select on public.directions for select using (auth.role() = 'authenticated');
drop policy if exists directions_write on public.directions;
create policy directions_write on public.directions for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

drop policy if exists skus_select on public.skus;
create policy skus_select on public.skus for select using (auth.role() = 'authenticated');
drop policy if exists skus_write on public.skus;
create policy skus_write on public.skus for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

drop policy if exists customers_select on public.customers;
create policy customers_select on public.customers for select using (auth.role() = 'authenticated');
drop policy if exists customers_write on public.customers;
create policy customers_write on public.customers for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

drop policy if exists managers_select on public.managers;
create policy managers_select on public.managers for select using (auth.role() = 'authenticated');
drop policy if exists managers_write on public.managers;
create policy managers_write on public.managers for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

-- факт-таблицы: admin видит всё; обычный пользователь — только своё направление; писать — только admin
drop policy if exists sales_facts_select on public.sales_facts;
create policy sales_facts_select on public.sales_facts for select
  using (public.current_role_is_admin() or direction_code = public.current_direction_code());
drop policy if exists sales_facts_write on public.sales_facts;
create policy sales_facts_write on public.sales_facts for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

drop policy if exists stock_balances_select on public.stock_balances;
create policy stock_balances_select on public.stock_balances for select
  using (public.current_role_is_admin() or direction_code = public.current_direction_code());
drop policy if exists stock_balances_write on public.stock_balances;
create policy stock_balances_write on public.stock_balances for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

drop policy if exists profit_facts_select on public.profit_facts;
create policy profit_facts_select on public.profit_facts for select
  using (public.current_role_is_admin() or direction_code = public.current_direction_code());
drop policy if exists profit_facts_write on public.profit_facts;
create policy profit_facts_write on public.profit_facts for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

-- импорт/лог сборки — только admin
drop policy if exists upload_periods_all on public.upload_periods;
create policy upload_periods_all on public.upload_periods for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());
drop policy if exists build_logs_all on public.build_logs;
create policy build_logs_all on public.build_logs for all
  using (public.current_role_is_admin()) with check (public.current_role_is_admin());

-- шаблоны отчётов — владелец, либо общий (is_shared), либо admin
drop policy if exists report_templates_select on public.report_templates;
create policy report_templates_select on public.report_templates for select
  using (owner = auth.uid() or is_shared or public.current_role_is_admin());
drop policy if exists report_templates_write on public.report_templates;
create policy report_templates_write on public.report_templates for all
  using (owner = auth.uid() or public.current_role_is_admin())
  with check (owner = auth.uid() or public.current_role_is_admin());

-- ============================================================================
-- Первый администратор: выполнить вручную ПОСЛЕ регистрации первого пользователя:
-- update public.profiles set role = 'admin' where email = 'you@company.kz';
-- ============================================================================
