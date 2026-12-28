-- REBELY STORE: run this entire file in Supabase SQL Editor.
-- Safe to re-run on an existing project (uses IF NOT EXISTS / DROP IF EXISTS / ON CONFLICT).
-- Never expose the service_role / secret key in website files.

create extension if not exists pgcrypto;

-- 1. Profiles (admin role control)
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'customer' check (role in ('admin','customer')),
  created_at timestamptz not null default now()
);

-- 2. Products
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 90),
  category text not null check (category in ('pfp','cc','shake','amv','effects')),
  description text not null default '',
  price numeric(10,2) not null check (price > 0),
  image_url text,
  file_formats text[] not null default '{}'::text[],
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products
  add column if not exists file_formats text[] not null default '{}'::text[];

-- 3. Private project files attached to products (.zip, .xml, .aep)
create table if not exists public.product_files (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 200),
  file_ext text not null check (file_ext in ('zip','xml','aep')),
  file_size bigint not null default 0 check (file_size >= 0),
  storage_path text not null unique,
  created_at timestamptz not null default now()
);

-- 4. Orders & Order Items
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  contact text not null,
  total numeric(10,2) not null check (total >= 0),
  status text not null default 'pending' check (status in ('pending','paid','delivered','cancelled')),
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid,
  product_name text not null,
  quantity integer not null check (quantity between 1 and 20),
  unit_price numeric(10,2) not null check (unit_price > 0),
  download_links jsonb not null default '[]'::jsonb,
  download_expires_at timestamptz
);

alter table public.order_items
  add column if not exists download_links jsonb not null default '[]'::jsonb;
alter table public.order_items
  add column if not exists download_expires_at timestamptz;

-- 5. Store Settings (UPI, QR Scanner image, BGM song, News Ticker)
-- Single row (id = 1) editable only by Admin, readable by public store.
create table if not exists public.site_settings (
  id integer primary key check (id = 1),
  upi_id text not null default '',
  payee_name text not null default 'Rebely Store',
  qr_image_url text,
  bgm_url text,
  bgm_title text not null default 'Rebely BGM',
  bgm_enabled boolean not null default false,
  news_text text not null default 'COLOUR CORRECTIONS ✦ SHAKE PRESETS ✦ XML & NOVA AEP ✦ AMV ZIP PACKS ✦ PFPS ✦',
  news_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

insert into public.site_settings (id)
values (1)
on conflict (id) do nothing;

-- 6. Fund / Quick UPI Payment Requests
create table if not exists public.fund_requests (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  contact text not null,
  amount numeric(10,2) not null check (amount > 0 and amount <= 100000),
  utr text not null default '',
  note text not null default '',
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);

-- 7. Admin helper function
create or replace function public.is_admin()
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- 8. Automatically keep products.file_formats in sync
create or replace function public.sync_product_file_formats()
returns trigger language plpgsql security definer
set search_path = public
as $$
declare
  v_product_id uuid;
begin
  v_product_id := coalesce(new.product_id, old.product_id);
  update public.products
  set file_formats = coalesce(
    (select array_agg(distinct pf.file_ext order by pf.file_ext)
     from public.product_files pf
     where pf.product_id = v_product_id),
    '{}'::text[]
  ),
  updated_at = now()
  where id = v_product_id;
  return coalesce(new, old);
end;
$$;

drop trigger if exists trg_sync_product_file_formats on public.product_files;
create trigger trg_sync_product_file_formats
after insert or update or delete on public.product_files
for each row execute function public.sync_product_file_formats();

-- 9. Enable Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.product_files enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.site_settings enable row level security;
alter table public.fund_requests enable row level security;

-- Profiles policies
drop policy if exists "Users read own profile" on public.profiles;
create policy "Users read own profile" on public.profiles
for select to authenticated using (user_id = (select auth.uid()) or public.is_admin());

-- Products policies
drop policy if exists "Public read active products" on public.products;
create policy "Public read active products" on public.products
for select to anon, authenticated using (active = true or public.is_admin());

drop policy if exists "Admins manage products" on public.products;
create policy "Admins manage products" on public.products
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Product files policies (PRIVATE: admins only)
drop policy if exists "Admins manage product files" on public.product_files;
create policy "Admins manage product files" on public.product_files
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Orders policies
drop policy if exists "Admins read orders" on public.orders;
create policy "Admins read orders" on public.orders
for select to authenticated using (public.is_admin());

drop policy if exists "Admins update orders" on public.orders;
create policy "Admins update orders" on public.orders
for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Order items policies
drop policy if exists "Admins read order items" on public.order_items;
create policy "Admins read order items" on public.order_items
for select to authenticated using (public.is_admin());

drop policy if exists "Admins update order items" on public.order_items;
create policy "Admins update order items" on public.order_items
for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Site settings policies (public read, admin write)
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
drop policy if exists "Public read site settings" on public.site_settings;
create policy "Public read site settings" on public.site_settings
for select to anon, authenticated using (true);

drop policy if exists "Admins manage site settings" on public.site_settings;
create policy "Admins manage site settings" on public.site_settings
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Fund requests policies (admins only read/update/delete; public inserts via RPC)
grant select, update, delete on public.fund_requests to authenticated;
drop policy if exists "Admins manage fund requests" on public.fund_requests;
create policy "Admins manage fund requests" on public.fund_requests
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 10. Public checkout RPC
create or replace function public.place_order(
  p_customer_name text,
  p_contact text,
  p_items jsonb
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid := gen_random_uuid();
  v_total numeric(10,2) := 0;
  v_item jsonb;
  v_product public.products%rowtype;
  v_qty integer;
begin
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Please enter a valid name';
  end if;
  if length(trim(coalesce(p_contact,''))) < 3 or length(trim(coalesce(p_contact,''))) > 160 then
    raise exception 'Please enter valid contact details';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 30 then
    raise exception 'Invalid order items';
  end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    if v_qty < 1 or v_qty > 20 then raise exception 'Invalid quantity'; end if;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and active = true;
    if not found then raise exception 'A selected product is unavailable'; end if;
    v_total := v_total + v_product.price * v_qty;
  end loop;

  if v_total <= 0 then raise exception 'Invalid total'; end if;
  insert into public.orders(id,customer_name,contact,total,status)
  values(v_order_id,trim(p_customer_name),trim(p_contact),v_total,'pending');

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := (v_item->>'quantity')::integer;
    select * into v_product from public.products
      where id = (v_item->>'product_id')::uuid and active = true;
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price)
    values(v_order_id,v_product.id,v_product.name,v_qty,v_product.price);
  end loop;
  return v_order_id;
end;
$$;

revoke all on function public.place_order(text,text,jsonb) from public;
grant execute on function public.place_order(text,text,jsonb) to anon, authenticated;

-- 11. Public Add Funds / UPI Payment request RPC
create or replace function public.submit_fund_request(
  p_customer_name text,
  p_contact text,
  p_amount numeric,
  p_utr text default '',
  p_note text default ''
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := gen_random_uuid();
begin
  if length(trim(coalesce(p_customer_name,''))) < 2 or length(trim(coalesce(p_customer_name,''))) > 100 then
    raise exception 'Please enter a valid name';
  end if;
  if length(trim(coalesce(p_contact,''))) < 3 or length(trim(coalesce(p_contact,''))) > 160 then
    raise exception 'Please enter valid contact details';
  end if;
  if p_amount is null or p_amount < 1 or p_amount > 100000 then
    raise exception 'Amount must be between ₹1 and ₹1,00,000';
  end if;
  if length(trim(coalesce(p_utr,''))) > 80 then
    raise exception 'UTR/Reference is too long';
  end if;
  if length(trim(coalesce(p_note,''))) > 300 then
    raise exception 'Note is too long';
  end if;

  insert into public.fund_requests(id, customer_name, contact, amount, utr, note, status)
  values(
    v_id,
    trim(p_customer_name),
    trim(p_contact),
    round(p_amount, 2),
    trim(coalesce(p_utr, '')),
    trim(coalesce(p_note, '')),
    'pending'
  );
  return v_id;
end;
$$;

revoke all on function public.submit_fund_request(text,text,numeric,text,text) from public;
grant execute on function public.submit_fund_request(text,text,numeric,text,text) to anon, authenticated;

-- 12. Customer download lookup RPC
create or replace function public.get_order_downloads(
  p_order_id uuid,
  p_contact text
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_items jsonb;
begin
  select * into v_order
  from public.orders
  where id = p_order_id
    and lower(trim(contact)) = lower(trim(coalesce(p_contact, '')));

  if not found then
    return jsonb_build_object('found', false);
  end if;

  if v_order.status not in ('paid', 'delivered') then
    return jsonb_build_object(
      'found', true,
      'order_id', v_order.id,
      'status', v_order.status,
      'total', v_order.total,
      'created_at', v_order.created_at,
      'items', '[]'::jsonb
    );
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'product_name', oi.product_name,
    'quantity', oi.quantity,
    'unit_price', oi.unit_price,
    'download_links', coalesce(oi.download_links, '[]'::jsonb),
    'download_expires_at', oi.download_expires_at
  ) order by oi.id), '[]'::jsonb)
  into v_items
  from public.order_items oi
  where oi.order_id = v_order.id;

  return jsonb_build_object(
    'found', true,
    'order_id', v_order.id,
    'status', v_order.status,
    'total', v_order.total,
    'created_at', v_order.created_at,
    'items', v_items
  );
end;
$$;

revoke all on function public.get_order_downloads(uuid,text) from public;
grant execute on function public.get_order_downloads(uuid,text) to anon, authenticated;

-- 13. Storage Bucket: product-images (PUBLIC previews)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-images','product-images',true,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=array['image/png','image/jpeg','image/webp'];

drop policy if exists "Public view product images" on storage.objects;
create policy "Public view product images" on storage.objects
for select to public using (bucket_id='product-images');

drop policy if exists "Admins upload product images" on storage.objects;
create policy "Admins upload product images" on storage.objects
for insert to authenticated with check (bucket_id='product-images' and public.is_admin());

drop policy if exists "Admins update product images" on storage.objects;
create policy "Admins update product images" on storage.objects
for update to authenticated using (bucket_id='product-images' and public.is_admin())
with check (bucket_id='product-images' and public.is_admin());

drop policy if exists "Admins delete product images" on storage.objects;
create policy "Admins delete product images" on storage.objects
for delete to authenticated using (bucket_id='product-images' and public.is_admin());

-- 14. Storage Bucket: product-files (PRIVATE project files: .zip, .xml, .aep)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('product-files','product-files',false,52428800,null)
on conflict (id) do update set public=false,file_size_limit=52428800,allowed_mime_types=null;

drop policy if exists "Admins view product files" on storage.objects;
create policy "Admins view product files" on storage.objects
for select to authenticated using (bucket_id='product-files' and public.is_admin());

drop policy if exists "Admins upload product files" on storage.objects;
create policy "Admins upload product files" on storage.objects
for insert to authenticated with check (bucket_id='product-files' and public.is_admin());

drop policy if exists "Admins update product files" on storage.objects;
create policy "Admins update product files" on storage.objects
for update to authenticated using (bucket_id='product-files' and public.is_admin())
with check (bucket_id='product-files' and public.is_admin());

drop policy if exists "Admins delete product files" on storage.objects;
create policy "Admins delete product files" on storage.objects
for delete to authenticated using (bucket_id='product-files' and public.is_admin());

-- 15. Storage Bucket: store-media (PUBLIC QR Scanner image & BGM song)
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('store-media','store-media',true,15728640,null)
on conflict (id) do update set public=true,file_size_limit=15728640,allowed_mime_types=null;

drop policy if exists "Public view store media" on storage.objects;
create policy "Public view store media" on storage.objects
for select to public using (bucket_id='store-media');

drop policy if exists "Admins upload store media" on storage.objects;
create policy "Admins upload store media" on storage.objects
for insert to authenticated with check (bucket_id='store-media' and public.is_admin());

drop policy if exists "Admins update store media" on storage.objects;
create policy "Admins update store media" on storage.objects
for update to authenticated using (bucket_id='store-media' and public.is_admin())
with check (bucket_id='store-media' and public.is_admin());

drop policy if exists "Admins delete store media" on storage.objects;
create policy "Admins delete store media" on storage.objects
for delete to authenticated using (bucket_id='store-media' and public.is_admin());

-- 16. Grant admin role to your Supabase Auth user UUID.
insert into public.profiles(user_id, role)
select id, 'admin'
from auth.users
where id = '901250ba-5b82-4827-92ba-cddcbf45c8c0'::uuid
on conflict (user_id) do update set role = 'admin';
