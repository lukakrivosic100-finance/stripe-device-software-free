-- FreePOS isolated tables. Existing unrelated project tables are left untouched.
create table if not exists public.freepos_businesses (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 1 and 120),
  currency text not null default 'gbp' check (currency ~ '^[a-z]{3}$'),
  country_code text not null default 'GB' check (country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.freepos_products (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.freepos_businesses(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '',
  price_minor integer not null check (price_minor > 0),
  currency text not null default 'gbp' check (currency ~ '^[a-z]{3}$'),
  sku text,
  category text not null default 'General',
  stock_quantity integer check (stock_quantity is null or stock_quantity >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists freepos_products_business_idx on public.freepos_products(business_id);
create table if not exists public.freepos_stripe_accounts (
  business_id uuid primary key references public.freepos_businesses(id) on delete cascade,
  stripe_account_id text unique,
  onboarding_complete boolean not null default false,
  charges_enabled boolean not null default false,
  payouts_enabled boolean not null default false,
  details_submitted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.freepos_sales (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.freepos_businesses(id) on delete restrict,
  created_by uuid references auth.users(id) on delete set null,
  amount_minor integer not null check (amount_minor > 0),
  currency text not null default 'gbp' check (currency ~ '^[a-z]{3}$'),
  payment_method text not null check (payment_method in ('cash','card','external_reader','tap_to_pay')),
  payment_status text not null default 'pending' check (payment_status in ('pending','succeeded','failed','refunded','cancelled')),
  stripe_payment_intent_id text unique,
  device_label text,
  created_at timestamptz not null default now()
);
create index if not exists freepos_sales_business_created_idx on public.freepos_sales(business_id, created_at desc);
create table if not exists public.freepos_sale_items (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.freepos_sales(id) on delete cascade,
  product_id uuid references public.freepos_products(id) on delete set null,
  product_name text not null,
  quantity integer not null check (quantity > 0),
  unit_price_minor integer not null check (unit_price_minor > 0),
  line_total_minor integer not null check (line_total_minor > 0)
);
create index if not exists freepos_sale_items_sale_idx on public.freepos_sale_items(sale_id);
alter table public.freepos_businesses enable row level security;
alter table public.freepos_products enable row level security;
alter table public.freepos_stripe_accounts enable row level security;
alter table public.freepos_sales enable row level security;
alter table public.freepos_sale_items enable row level security;
drop policy if exists freepos_business_owner_all on public.freepos_businesses;
create policy freepos_business_owner_all on public.freepos_businesses for all to authenticated using (owner_user_id = (select auth.uid())) with check (owner_user_id = (select auth.uid()));
drop policy if exists freepos_products_owner_all on public.freepos_products;
create policy freepos_products_owner_all on public.freepos_products for all to authenticated using (exists (select 1 from public.freepos_businesses b where b.id = business_id and b.owner_user_id = (select auth.uid()))) with check (exists (select 1 from public.freepos_businesses b where b.id = business_id and b.owner_user_id = (select auth.uid())));
drop policy if exists freepos_stripe_owner_select on public.freepos_stripe_accounts;
create policy freepos_stripe_owner_select on public.freepos_stripe_accounts for select to authenticated using (exists (select 1 from public.freepos_businesses b where b.id = business_id and b.owner_user_id = (select auth.uid())));
drop policy if exists freepos_sales_owner_select on public.freepos_sales;
create policy freepos_sales_owner_select on public.freepos_sales for select to authenticated using (exists (select 1 from public.freepos_businesses b where b.id = business_id and b.owner_user_id = (select auth.uid())));
drop policy if exists freepos_sale_items_owner_select on public.freepos_sale_items;
create policy freepos_sale_items_owner_select on public.freepos_sale_items for select to authenticated using (exists (select 1 from public.freepos_sales s join public.freepos_businesses b on b.id = s.business_id where s.id = sale_id and b.owner_user_id = (select auth.uid())));
grant select, insert, update, delete on public.freepos_businesses to authenticated;
grant select, insert, update, delete on public.freepos_products to authenticated;
grant select on public.freepos_stripe_accounts to authenticated;
grant select on public.freepos_sales to authenticated;
grant select on public.freepos_sale_items to authenticated;
