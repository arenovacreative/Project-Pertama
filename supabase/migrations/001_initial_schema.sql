-- ============================================================================
-- Takoyaki Sultan — Jagakarsa, Jakarta Selatan (Live Production Schema v1.1)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. OUTLETS & OUTLET SETTINGS
-- ----------------------------------------------------------------------------
create table if not exists public.outlets (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  area text not null,
  address text not null,
  maps_url text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.outlet_settings (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null unique references public.outlets(id) on delete cascade,
  status text not null default 'OPEN' check (status in ('OPEN', 'PRE_ORDER', 'CLOSED')),
  open_time text not null default '15:00',
  close_time text not null default '22:00',
  whatsapp_number text not null default '6281200000000',
  qris_image_url text not null default '',
  bank_info jsonb not null default '{"bank_name": "BCA", "account_number": "", "account_holder": "Takoyaki Sultan"}'::jsonb,
  delivery_fee_flat integer not null default 8000 check (delivery_fee_flat >= 0),
  preorder_notice text not null default 'Booth belum buka. Pesanan Anda akan diteruskan sebagai Pre-Order ke WhatsApp Admin.',
  closed_notice text not null default 'Maaf, booth sedang tutup atau adonan hari ini sudah habis.',
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. CATALOG: CATEGORIES, PRODUCTS, OPTION GROUPS, OPTIONS
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  name text not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_categories_outlet on public.categories(outlet_id, sort_order);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  name text not null,
  description text not null default '',
  base_price integer not null check (base_price >= 0),
  image_url text not null default '',
  is_best_seller boolean not null default false,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_products_outlet on public.products(outlet_id, category_id, sort_order);

create table if not exists public.product_option_groups (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null,
  group_type text not null check (group_type in ('REQUIRED', 'PREFERENCE', 'ADDON')),
  is_required boolean not null default false,
  min_select integer not null default 0 check (min_select >= 0),
  max_select integer not null default 1 check (max_select >= 1),
  sort_order integer not null default 0
);

create index if not exists idx_option_groups_product on public.product_option_groups(product_id, sort_order);

create table if not exists public.product_options (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  group_id uuid not null references public.product_option_groups(id) on delete cascade,
  name text not null,
  extra_price integer not null default 0 check (extra_price >= 0),
  is_available boolean not null default true,
  sort_order integer not null default 0
);

create index if not exists idx_options_group on public.product_options(group_id, sort_order);

-- ----------------------------------------------------------------------------
-- 3. COUPONS
-- ----------------------------------------------------------------------------
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  code text not null,
  discount_type text not null check (discount_type in ('PERCENT', 'FIXED')),
  discount_value integer not null check (discount_value > 0),
  min_order integer not null default 0 check (min_order >= 0),
  quota_limit integer check (quota_limit is null or quota_limit >= 1),
  used_count integer not null default 0 check (used_count >= 0),
  valid_until timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (outlet_id, code)
);

-- ----------------------------------------------------------------------------
-- 4. DAILY QUEUE COUNTERS, ORDERS & ORDER ITEMS
-- ----------------------------------------------------------------------------
create table if not exists public.daily_queue_counters (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  order_date date not null,
  last_number integer not null default 0 check (last_number >= 0),
  unique (outlet_id, order_date)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  order_date date not null,
  queue_number integer not null,
  ticket_code text not null,
  customer_name text not null,
  customer_whatsapp text not null default '',
  service_type text not null check (service_type in ('PICKUP', 'DINE_IN', 'DELIVERY')),
  delivery_address text not null default '',
  delivery_landmark text not null default '',
  notes text not null default '',
  payment_method text not null check (payment_method in ('QRIS', 'CASH', 'TRANSFER')),
  payment_status text not null default 'UNPAID' check (payment_status in ('UNPAID', 'PENDING_VERIFICATION', 'PAID', 'REJECTED')),
  payment_proof_url text not null default '',
  payment_expires_at timestamptz,
  cash_tendered integer,
  cash_change integer,
  order_status text not null default 'NEW' check (order_status in ('AWAITING_PAYMENT', 'NEW', 'COOKING', 'READY', 'COMPLETED', 'CANCELLED')),
  cancel_reason text not null default '',
  coupon_id uuid references public.coupons(id) on delete set null,
  coupon_code text not null default '',
  subtotal integer not null check (subtotal >= 0),
  discount_amount integer not null default 0 check (discount_amount >= 0),
  delivery_fee integer not null default 0 check (delivery_fee >= 0),
  grand_total integer not null check (grand_total >= 0),
  is_walkin_pos boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (outlet_id, order_date, queue_number)
);

create index if not exists idx_orders_outlet_date on public.orders(outlet_id, order_date desc, queue_number desc);
create index if not exists idx_orders_status on public.orders(outlet_id, order_status);
create index if not exists idx_orders_ticket on public.orders(outlet_id, ticket_code);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  base_price integer not null check (base_price >= 0),
  unit_price integer not null check (unit_price >= 0),
  quantity integer not null check (quantity >= 1),
  line_total integer not null check (line_total >= 0),
  selected_options jsonb not null default '[]'::jsonb,
  special_notes text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order on public.order_items(order_id);

-- ----------------------------------------------------------------------------
-- 5. ACTIVITY LOGS & SUPPORT REPORTS
-- ----------------------------------------------------------------------------
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  actor_email text not null default 'system',
  action text not null,
  entity_type text not null,
  entity_id text not null default '',
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_outlet on public.activity_logs(outlet_id, created_at desc);

create table if not exists public.support_reports (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  reporter_name text not null,
  reporter_whatsapp text not null default '',
  ticket_code text not null default '',
  category text not null default 'LAINNYA',
  message text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'IN_PROGRESS', 'RESOLVED')),
  admin_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_support_reports_outlet on public.support_reports(outlet_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 6. UPDATED_AT TRIGGER HELPER
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_outlets_updated on public.outlets;
create trigger trg_outlets_updated before update on public.outlets
  for each row execute function public.set_updated_at();

drop trigger if exists trg_outlet_settings_updated on public.outlet_settings;
create trigger trg_outlet_settings_updated before update on public.outlet_settings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_products_updated on public.products;
create trigger trg_products_updated before update on public.products
  for each row execute function public.set_updated_at();

drop trigger if exists trg_orders_updated on public.orders;
create trigger trg_orders_updated before update on public.orders
  for each row execute function public.set_updated_at();

drop trigger if exists trg_support_reports_updated on public.support_reports;
create trigger trg_support_reports_updated before update on public.support_reports
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. ATOMIC RPC: create_live_order
-- ----------------------------------------------------------------------------
create or replace function public.create_live_order(
  p_outlet_id uuid,
  p_customer_name text,
  p_customer_whatsapp text,
  p_service_type text,
  p_delivery_address text default '',
  p_delivery_landmark text default '',
  p_notes text default '',
  p_payment_method text default 'CASH',
  p_coupon_code text default '',
  p_cash_tendered integer default null,
  p_is_walkin_pos boolean default false,
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_settings public.outlet_settings%rowtype;
  v_order_date date := (now() at time zone 'Asia/Jakarta')::date;
  v_queue_num integer;
  v_ticket_code text;
  v_order_id uuid;
  v_item jsonb;
  v_product public.products%rowtype;
  v_group record;
  v_opt_id uuid;
  v_opt public.product_options%rowtype;
  v_selected_ids uuid[];
  v_addon_sum integer;
  v_unit_price integer;
  v_qty integer;
  v_line_total integer;
  v_subtotal integer := 0;
  v_discount integer := 0;
  v_delivery_fee integer := 0;
  v_grand_total integer := 0;
  v_coupon public.coupons%rowtype;
  v_coupon_id uuid := null;
  v_coupon_code text := '';
  v_payment_status text;
  v_order_status text;
  v_payment_expires timestamptz := null;
  v_cash_change integer := null;
  v_selected_snapshot jsonb;
  v_group_count integer;
begin
  if p_outlet_id is null then
    raise exception 'Outlet tidak valid.';
  end if;

  if coalesce(trim(p_customer_name), '') = '' then
    raise exception 'Nama pelanggan wajib diisi.';
  end if;

  if not p_is_walkin_pos and coalesce(trim(p_customer_whatsapp), '') = '' then
    raise exception 'Nomor WhatsApp wajib diisi.';
  end if;

  if p_service_type not in ('PICKUP', 'DINE_IN', 'DELIVERY') then
    raise exception 'Jenis layanan tidak valid.';
  end if;

  if p_service_type = 'DELIVERY' and coalesce(trim(p_delivery_address), '') = '' then
    raise exception 'Alamat pengiriman wajib diisi untuk layanan Delivery.';
  end if;

  if p_payment_method not in ('QRIS', 'CASH', 'TRANSFER') then
    raise exception 'Metode pembayaran tidak valid.';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Keranjang pesanan tidak boleh kosong.';
  end if;

  if p_is_walkin_pos and auth.uid() is null then
    raise exception 'Hanya kasir terautentikasi yang dapat membuat pesanan POS Walk-In.';
  end if;

  select * into v_settings
  from public.outlet_settings
  where outlet_id = p_outlet_id;

  if not found then
    raise exception 'Pengaturan outlet tidak ditemukan.';
  end if;

  if not p_is_walkin_pos and v_settings.status = 'CLOSED' then
    raise exception 'Maaf, booth sedang tutup atau adonan hari ini sudah habis.';
  end if;

  if not p_is_walkin_pos and v_settings.status = 'PRE_ORDER' then
    raise exception 'Booth sedang dalam mode Pre-Order. Silakan kirim pesanan via WhatsApp Admin.';
  end if;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid
      and outlet_id = p_outlet_id;

    if not found then
      raise exception 'Produk tidak ditemukan.';
    end if;

    if not v_product.is_available then
      raise exception 'Menu "%" sedang habis.', v_product.name;
    end if;

    v_qty := coalesce((v_item->>'quantity')::integer, 0);
    if v_qty < 1 then
      raise exception 'Kuantitas untuk "%" minimal 1.', v_product.name;
    end if;

    select coalesce(array_agg(elem::uuid), '{}'::uuid[])
    into v_selected_ids
    from jsonb_array_elements_text(coalesce(v_item->'selected_option_ids', '[]'::jsonb)) as elem;

    for v_group in
      select * from public.product_option_groups
      where product_id = v_product.id
    loop
      select count(*) into v_group_count
      from public.product_options o
      where o.group_id = v_group.id
        and o.id = any(v_selected_ids);

      if (v_group.is_required or v_group.min_select > 0) and v_group_count < greatest(1, v_group.min_select) then
        raise exception 'Opsi wajib "%" untuk menu "%" belum dipilih.', v_group.name, v_product.name;
      end if;

      if v_group_count > v_group.max_select then
        raise exception 'Pilihan pada "%" untuk menu "%" melebihi batas maksimal (%).', v_group.name, v_product.name, v_group.max_select;
      end if;
    end loop;

    v_addon_sum := 0;
    foreach v_opt_id in array v_selected_ids
    loop
      select o.* into v_opt
      from public.product_options o
      join public.product_option_groups g on g.id = o.group_id
      where o.id = v_opt_id
        and g.product_id = v_product.id;

      if not found then
        raise exception 'Opsi varian tidak valid untuk menu "%".', v_product.name;
      end if;

      if not v_opt.is_available then
        raise exception 'Varian "%" pada menu "%" sedang habis.', v_opt.name, v_product.name;
      end if;

      v_addon_sum := v_addon_sum + v_opt.extra_price;
    end loop;

    v_unit_price := v_product.base_price + v_addon_sum;
    v_line_total := v_unit_price * v_qty;
    v_subtotal := v_subtotal + v_line_total;
  end loop;

  if coalesce(trim(p_coupon_code), '') <> '' then
    select * into v_coupon
    from public.coupons
    where outlet_id = p_outlet_id
      and upper(code) = upper(trim(p_coupon_code))
    for update;

    if not found or not v_coupon.is_active then
      raise exception 'Kode kupon tidak ditemukan atau tidak aktif.';
    end if;

    if v_coupon.valid_until is not null and v_coupon.valid_until < now() then
      raise exception 'Kode kupon sudah kedaluwarsa.';
    end if;

    if v_subtotal < v_coupon.min_order then
      raise exception 'Minimal belanja untuk kupon ini adalah Rp %.', v_coupon.min_order;
    end if;

    if v_coupon.quota_limit is not null and v_coupon.used_count >= v_coupon.quota_limit then
      raise exception 'Kuota penggunaan kupon sudah habis.';
    end if;

    if v_coupon.discount_type = 'PERCENT' then
      v_discount := floor((v_subtotal::numeric * v_coupon.discount_value::numeric) / 100.0)::integer;
    else
      v_discount := v_coupon.discount_value;
    end if;

    v_discount := least(v_discount, v_subtotal);
    v_coupon_id := v_coupon.id;
    v_coupon_code := v_coupon.code;

    update public.coupons
    set used_count = used_count + 1
    where id = v_coupon.id;
  end if;

  if p_service_type = 'DELIVERY' then
    v_delivery_fee := v_settings.delivery_fee_flat;
  end if;

  v_grand_total := greatest(0, v_subtotal - v_discount + v_delivery_fee);

  if p_is_walkin_pos then
    v_payment_status := 'PAID';
    v_order_status := 'NEW';
    if p_payment_method = 'CASH' and p_cash_tendered is not null then
      v_cash_change := greatest(0, p_cash_tendered - v_grand_total);
    end if;
  elsif p_payment_method = 'CASH' then
    v_payment_status := 'UNPAID';
    v_order_status := 'NEW';
    if p_cash_tendered is not null then
      v_cash_change := greatest(0, p_cash_tendered - v_grand_total);
    end if;
  else
    v_payment_status := 'UNPAID';
    v_order_status := 'AWAITING_PAYMENT';
    v_payment_expires := now() + interval '15 minutes';
  end if;

  insert into public.daily_queue_counters (outlet_id, order_date, last_number)
  values (p_outlet_id, v_order_date, 1)
  on conflict (outlet_id, order_date)
  do update set last_number = public.daily_queue_counters.last_number + 1
  returning last_number into v_queue_num;

  v_ticket_code := 'TS-' || lpad(v_queue_num::text, 3, '0');

  insert into public.orders (
    outlet_id, order_date, queue_number, ticket_code,
    customer_name, customer_whatsapp, service_type,
    delivery_address, delivery_landmark, notes,
    payment_method, payment_status, payment_expires_at,
    cash_tendered, cash_change,
    order_status, coupon_id, coupon_code,
    subtotal, discount_amount, delivery_fee, grand_total,
    is_walkin_pos
  ) values (
    p_outlet_id, v_order_date, v_queue_num, v_ticket_code,
    trim(p_customer_name), trim(coalesce(p_customer_whatsapp, '')), p_service_type,
    trim(coalesce(p_delivery_address, '')), trim(coalesce(p_delivery_landmark, '')), trim(coalesce(p_notes, '')),
    p_payment_method, v_payment_status, v_payment_expires,
    p_cash_tendered, v_cash_change,
    v_order_status, v_coupon_id, v_coupon_code,
    v_subtotal, v_discount, v_delivery_fee, v_grand_total,
    p_is_walkin_pos
  )
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    select * into v_product
    from public.products
    where id = (v_item->>'product_id')::uuid;

    v_qty := (v_item->>'quantity')::integer;

    select coalesce(array_agg(elem::uuid), '{}'::uuid[])
    into v_selected_ids
    from jsonb_array_elements_text(coalesce(v_item->'selected_option_ids', '[]'::jsonb)) as elem;

    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'option_id', o.id,
          'group_name', g.name,
          'group_type', g.group_type,
          'name', o.name,
          'extra_price', o.extra_price
        )
        order by g.sort_order, o.sort_order
      ),
      '[]'::jsonb
    ),
    coalesce(sum(o.extra_price), 0)
    into v_selected_snapshot, v_addon_sum
    from public.product_options o
    join public.product_option_groups g on g.id = o.group_id
    where o.id = any(v_selected_ids);

    v_unit_price := v_product.base_price + v_addon_sum;
    v_line_total := v_unit_price * v_qty;

    insert into public.order_items (
      order_id, product_id, product_name, base_price, unit_price,
      quantity, line_total, selected_options, special_notes
    ) values (
      v_order_id, v_product.id, v_product.name, v_product.base_price, v_unit_price,
      v_qty, v_line_total, v_selected_snapshot, trim(coalesce(v_item->>'special_notes', ''))
    );
  end loop;

  return jsonb_build_object(
    'id', v_order_id,
    'outlet_id', p_outlet_id,
    'order_date', v_order_date,
    'queue_number', v_queue_num,
    'ticket_code', v_ticket_code,
    'payment_method', p_payment_method,
    'payment_status', v_payment_status,
    'payment_expires_at', v_payment_expires,
    'order_status', v_order_status,
    'subtotal', v_subtotal,
    'discount_amount', v_discount,
    'delivery_fee', v_delivery_fee,
    'grand_total', v_grand_total,
    'cash_change', v_cash_change
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. CUSTOMER HELPER RPCS (PROOF UPLOAD, LIVE QUEUE BOARD, ORDER LOOKUP)
-- ----------------------------------------------------------------------------
create or replace function public.attach_payment_proof(
  p_order_id uuid,
  p_proof_path text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
begin
  if p_order_id is null or coalesce(trim(p_proof_path), '') = '' then
    raise exception 'Data bukti pembayaran tidak valid.';
  end if;

  update public.orders
  set
    payment_proof_url = trim(p_proof_path),
    payment_status = 'PENDING_VERIFICATION'
  where id = p_order_id
    and payment_method in ('QRIS', 'TRANSFER')
    and order_status <> 'CANCELLED'
  returning * into v_order;

  if not found then
    raise exception 'Pesanan tidak ditemukan atau tidak mendukung unggah bukti bayar.';
  end if;

  return jsonb_build_object(
    'id', v_order.id,
    'payment_status', v_order.payment_status,
    'payment_proof_url', v_order.payment_proof_url
  );
end;
$$;

create or replace function public.get_live_queue_board(p_outlet_id uuid)
returns table (
  ticket_code text,
  queue_number integer,
  order_status text,
  service_type text,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    o.ticket_code,
    o.queue_number,
    o.order_status,
    o.service_type,
    o.updated_at
  from public.orders o
  where o.outlet_id = p_outlet_id
    and o.order_date = (now() at time zone 'Asia/Jakarta')::date
    and o.order_status in ('COOKING', 'READY')
  order by o.queue_number asc;
$$;

create or replace function public.lookup_customer_order(
  p_outlet_id uuid,
  p_query text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_clean text := trim(coalesce(p_query, ''));
  v_digits text := regexp_replace(v_clean, '\D', '', 'g');
  v_result jsonb;
begin
  if v_clean = '' then
    return '[]'::jsonb;
  end if;

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_result
  from (
    select
      o.id,
      o.ticket_code,
      o.order_date,
      o.queue_number,
      o.customer_name,
      o.service_type,
      o.payment_method,
      o.payment_status,
      o.order_status,
      o.cancel_reason,
      o.grand_total,
      o.created_at,
      o.updated_at,
      (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'product_name', oi.product_name,
            'quantity', oi.quantity,
            'line_total', oi.line_total,
            'selected_options', oi.selected_options,
            'special_notes', oi.special_notes
          )
        ), '[]'::jsonb)
        from public.order_items oi
        where oi.order_id = o.id
      ) as items
    from public.orders o
    where o.outlet_id = p_outlet_id
      and (
        upper(o.ticket_code) = upper(v_clean)
        or (v_digits <> '' and o.order_date = (now() at time zone 'Asia/Jakarta')::date and o.queue_number::text = v_digits)
        or (length(v_digits) >= 6 and regexp_replace(o.customer_whatsapp, '\D', '', 'g') like '%' || right(v_digits, 8))
      )
    order by o.created_at desc
    limit 5
  ) as row_data;

  return v_result;
end;
$$;

-- ----------------------------------------------------------------------------
-- 9. ROW LEVEL SECURITY (RLS) ON ALL TABLES
-- ----------------------------------------------------------------------------
alter table public.outlets enable row level security;
alter table public.outlet_settings enable row level security;
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.product_option_groups enable row level security;
alter table public.product_options enable row level security;
alter table public.coupons enable row level security;
alter table public.daily_queue_counters enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.activity_logs enable row level security;
alter table public.support_reports enable row level security;

-- Public Read Policies (Storefront)
drop policy if exists "Public read outlets" on public.outlets;
create policy "Public read outlets" on public.outlets
  for select to anon, authenticated using (is_active = true);

drop policy if exists "Public read outlet_settings" on public.outlet_settings;
create policy "Public read outlet_settings" on public.outlet_settings
  for select to anon, authenticated using (true);

drop policy if exists "Public read active categories" on public.categories;
create policy "Public read active categories" on public.categories
  for select to anon, authenticated using (is_active = true);

drop policy if exists "Public read products" on public.products;
create policy "Public read products" on public.products
  for select to anon, authenticated using (true);

drop policy if exists "Public read option groups" on public.product_option_groups;
create policy "Public read option groups" on public.product_option_groups
  for select to anon, authenticated using (true);

drop policy if exists "Public read options" on public.product_options;
create policy "Public read options" on public.product_options
  for select to anon, authenticated using (true);

drop policy if exists "Public read active coupons" on public.coupons;
create policy "Public read active coupons" on public.coupons
  for select to anon, authenticated using (is_active = true);

drop policy if exists "Public read recent orders for realtime tracking" on public.orders;
create policy "Public read recent orders for realtime tracking" on public.orders
  for select to anon using (order_date >= ((now() at time zone 'Asia/Jakarta')::date - 7));

drop policy if exists "Public read order_items for recent orders" on public.order_items;
create policy "Public read order_items for recent orders" on public.order_items
  for select to anon using (
    exists (
      select 1 from public.orders o
      where o.id = order_items.order_id
        and o.order_date >= ((now() at time zone 'Asia/Jakarta')::date - 7)
    )
  );

drop policy if exists "Public insert support_reports" on public.support_reports;
create policy "Public insert support_reports" on public.support_reports
  for insert to anon, authenticated with check (true);

-- Authenticated Admin Full Access Policies
drop policy if exists "Admin all outlets" on public.outlets;
create policy "Admin all outlets" on public.outlets
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all outlet_settings" on public.outlet_settings;
create policy "Admin all outlet_settings" on public.outlet_settings
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all categories" on public.categories;
create policy "Admin all categories" on public.categories
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all products" on public.products;
create policy "Admin all products" on public.products
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all option_groups" on public.product_option_groups;
create policy "Admin all option_groups" on public.product_option_groups
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all options" on public.product_options;
create policy "Admin all options" on public.product_options
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all coupons" on public.coupons;
create policy "Admin all coupons" on public.coupons
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all daily_queue_counters" on public.daily_queue_counters;
create policy "Admin all daily_queue_counters" on public.daily_queue_counters
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all orders" on public.orders;
create policy "Admin all orders" on public.orders
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all order_items" on public.order_items;
create policy "Admin all order_items" on public.order_items
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all activity_logs" on public.activity_logs;
create policy "Admin all activity_logs" on public.activity_logs
  for all to authenticated using (true) with check (true);

drop policy if exists "Admin all support_reports" on public.support_reports;
create policy "Admin all support_reports" on public.support_reports
  for all to authenticated using (true) with check (true);

-- Grant table-level privileges (RLS enforces row-level access)
grant usage on schema public to anon, authenticated;
grant select on public.outlets, public.outlet_settings, public.categories, public.products, public.product_option_groups, public.product_options, public.coupons, public.orders, public.order_items to anon;
grant insert on public.support_reports to anon;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;

-- Grant RPC execution to anon & authenticated
grant execute on function public.create_live_order(uuid, text, text, text, text, text, text, text, text, integer, boolean, jsonb) to anon, authenticated;
grant execute on function public.attach_payment_proof(uuid, text) to anon, authenticated;
grant execute on function public.get_live_queue_board(uuid) to anon, authenticated;
grant execute on function public.lookup_customer_order(uuid, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 10. STORAGE BUCKETS & POLICIES
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('menu-images', 'menu-images', true)
on conflict (id) do update set public = true;

insert into storage.buckets (id, name, public)
values ('payment-proofs', 'payment-proofs', false)
on conflict (id) do update set public = false;

-- Storage policies for menu-images
drop policy if exists "Public read menu-images" on storage.objects;
create policy "Public read menu-images" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'menu-images');

drop policy if exists "Admin manage menu-images" on storage.objects;
create policy "Admin manage menu-images" on storage.objects
  for all to authenticated
  using (bucket_id = 'menu-images')
  with check (bucket_id = 'menu-images');

-- Storage policies for payment-proofs
drop policy if exists "Anon upload payment-proofs" on storage.objects;
create policy "Anon upload payment-proofs" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'payment-proofs');

drop policy if exists "Admin read manage payment-proofs" on storage.objects;
create policy "Admin read manage payment-proofs" on storage.objects
  for all to authenticated
  using (bucket_id = 'payment-proofs')
  with check (bucket_id = 'payment-proofs');

-- ----------------------------------------------------------------------------
-- 11. ENABLE SUPABASE REALTIME
-- ----------------------------------------------------------------------------
do $$
begin
  alter publication supabase_realtime add table public.outlets;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.outlet_settings;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.products;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.product_options;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.orders;
exception when duplicate_object then null;
end $$;

-- ----------------------------------------------------------------------------
-- 12. PRODUCTION OUTLET IDENTITY (SINGLE-OUTLET JAGAKARSA)
-- ----------------------------------------------------------------------------
insert into public.outlets (slug, name, area, address, maps_url, is_active)
values (
  'jagakarsa',
  'Takoyaki Sultan',
  'Jagakarsa, Jakarta Selatan',
  'Jl. Raya Jagakarsa, RT.9/RW.3, Jagakarsa, Kec. Jagakarsa, Kota Jakarta Selatan, Daerah Khusus Ibukota Jakarta 12620 (Depan Familymart Jagakarsa)',
  'https://maps.app.goo.gl/HmWrh1SHkK9bPPwG9',
  true
)
on conflict (slug) do nothing;

insert into public.outlet_settings (outlet_id)
select id from public.outlets where slug = 'jagakarsa'
on conflict (outlet_id) do nothing;