-- ============================================================================
-- Takoyaki Sultan — RBAC User Management & Kasir Shift Migration (v1.2)
-- Roles: SUPER_ADMIN > OWNER > KASIR
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS TABLE (Synced with auth.users)
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  outlet_id uuid references public.outlets(id) on delete set null,
  name text not null,
  email text not null unique,
  username text not null unique,
  password_hash text not null default '',
  role text not null check (role in ('SUPER_ADMIN', 'OWNER', 'KASIR')),
  is_active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_users_role on public.users(role, is_active);
create index if not exists idx_users_outlet on public.users(outlet_id);

drop trigger if exists trg_users_updated on public.users;
create trigger trg_users_updated before update on public.users
  for each row execute function public.set_updated_at();

-- Track which cashier created a POS order
alter table public.orders
  add column if not exists created_by_user_id uuid default auth.uid();

-- ----------------------------------------------------------------------------
-- 2. KASIR SHIFTS TABLE (Buka / Tutup Shift)
-- ----------------------------------------------------------------------------
create table if not exists public.kasir_shifts (
  id uuid primary key default gen_random_uuid(),
  outlet_id uuid not null references public.outlets(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  user_name text not null,
  shift_date date not null default ((now() at time zone 'Asia/Jakarta')::date),
  opening_cash integer not null default 0 check (opening_cash >= 0),
  closing_cash integer check (closing_cash is null or closing_cash >= 0),
  notes text not null default '',
  status text not null default 'OPEN' check (status in ('OPEN', 'CLOSED')),
  opened_at timestamptz not null default now(),
  closed_at timestamptz
);

create index if not exists idx_kasir_shifts_user on public.kasir_shifts(user_id, shift_date desc);

-- ----------------------------------------------------------------------------
-- 3. RBAC AUTHORIZATION HELPERS
-- ----------------------------------------------------------------------------
create or replace function public.get_active_user_role(p_uid uuid default auth.uid())
returns text
language sql
security definer
stable
set search_path = public
as $$
  select u.role
  from public.users u
  where u.id = p_uid
    and u.is_active = true
  limit 1;
$$;

create or replace function public.is_active_super_admin(p_uid uuid default auth.uid())
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.id = p_uid
      and u.role = 'SUPER_ADMIN'
      and u.is_active = true
  );
$$;

create or replace function public.is_active_owner_or_admin(p_uid uuid default auth.uid())
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.users u
    where u.id = p_uid
      and u.role in ('SUPER_ADMIN', 'OWNER')
      and u.is_active = true
  );
$$;

-- ----------------------------------------------------------------------------
-- 4. RBAC RPCs (STRICT SERVER-SIDE AUTHORIZATION)
-- ----------------------------------------------------------------------------

-- Get current logged-in user's RBAC profile
create or replace function public.rbac_get_my_profile()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.users%rowtype;
begin
  if auth.uid() is null then
    return null;
  end if;

  select * into v_user
  from public.users
  where id = auth.uid();

  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'id', v_user.id,
    'outlet_id', v_user.outlet_id,
    'name', v_user.name,
    'email', v_user.email,
    'username', v_user.username,
    'role', v_user.role,
    'is_active', v_user.is_active,
    'created_by', v_user.created_by,
    'created_at', v_user.created_at
  );
end;
$$;

-- List users (SUPER_ADMIN ONLY — Owner & Kasir are blocked)
create or replace function public.rbac_list_users(
  p_role text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_result jsonb;
begin
  if not public.is_active_super_admin(auth.uid()) then
    raise exception 'Akses ditolak (403): hanya Super Admin yang dapat mengakses manajemen akun.'
      using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(row_data order by created_at desc), '[]'::jsonb)
  into v_result
  from (
    select
      u.id,
      u.outlet_id,
      u.name,
      u.email,
      u.username,
      u.role,
      u.is_active,
      u.created_by,
      creator.name as created_by_name,
      u.created_at,
      u.updated_at
    from public.users u
    left join public.users creator on creator.id = u.created_by
    where (p_role is null or p_role = '' or p_role = 'ALL' or u.role = p_role)
    order by u.created_at desc
  ) as row_data;

  return v_result;
end;
$$;

-- Create OWNER or KASIR user (SUPER_ADMIN ONLY)
create or replace function public.rbac_create_user(
  p_outlet_id uuid,
  p_name text,
  p_email text,
  p_username text,
  p_password text,
  p_role text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_email text;
  v_new_id uuid := gen_random_uuid();
  v_clean_email text := lower(trim(coalesce(p_email, '')));
  v_clean_username text := lower(trim(coalesce(p_username, '')));
  v_hash text;
begin
  if not public.is_active_super_admin(v_caller_id) then
    raise exception 'Akses ditolak (403): hanya Super Admin yang dapat membuat akun baru.'
      using errcode = '42501';
  end if;

  if p_role not in ('OWNER', 'KASIR') then
    raise exception 'Role tidak valid. Super Admin hanya dapat membuat akun OWNER atau KASIR.';
  end if;

  if coalesce(trim(p_name), '') = '' or v_clean_email = '' or v_clean_username = '' then
    raise exception 'Nama, email, dan username wajib diisi.';
  end if;

  if length(coalesce(p_password, '')) < 6 then
    raise exception 'Password minimal 6 karakter.';
  end if;

  if exists (select 1 from auth.users where lower(email) = v_clean_email)
     or exists (select 1 from public.users where lower(email) = v_clean_email or lower(username) = v_clean_username) then
    raise exception 'Email atau username sudah terdaftar.';
  end if;

  v_hash := crypt(p_password, gen_salt('bf'));

  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
    created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change
  ) values (
    v_new_id,
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    v_clean_email,
    v_hash,
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', trim(p_name), 'role', p_role),
    now(),
    now(),
    '', '', '', ''
  );

  insert into auth.identities (
    id, user_id, provider_id, identity_data, provider,
    last_sign_in_at, created_at, updated_at
  ) values (
    gen_random_uuid(),
    v_new_id,
    v_new_id::text,
    jsonb_build_object('sub', v_new_id::text, 'email', v_clean_email),
    'email',
    now(),
    now(),
    now()
  );

  insert into public.users (
    id, outlet_id, name, email, username, password_hash, role, is_active, created_by
  ) values (
    v_new_id, p_outlet_id, trim(p_name), v_clean_email, v_clean_username, v_hash, p_role, true, v_caller_id
  );

  select email into v_caller_email from public.users where id = v_caller_id;

  insert into public.activity_logs (outlet_id, actor_email, action, entity_type, entity_id, details)
  values (
    p_outlet_id,
    coalesce(v_caller_email, 'super_admin'),
    'USER_CREATE',
    'user',
    v_new_id::text,
    jsonb_build_object('target_email', v_clean_email, 'role', p_role)
  );

  return jsonb_build_object('id', v_new_id, 'email', v_clean_email, 'role', p_role);
end;
$$;

-- Update user data, role, or active status (SUPER_ADMIN ONLY)
create or replace function public.rbac_update_user(
  p_user_id uuid,
  p_name text,
  p_username text,
  p_role text,
  p_is_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_email text;
  v_target public.users%rowtype;
begin
  if not public.is_active_super_admin(v_caller_id) then
    raise exception 'Akses ditolak (403): hanya Super Admin yang dapat mengubah akun.'
      using errcode = '42501';
  end if;

  select * into v_target from public.users where id = p_user_id;
  if not found then
    raise exception 'Akun tidak ditemukan.';
  end if;

  -- Protect SUPER_ADMIN from demotion or suspension
  if v_target.role = 'SUPER_ADMIN' and (p_role <> 'SUPER_ADMIN' or not p_is_active) then
    raise exception 'Akun Super Admin tidak dapat diturunkan rolenya atau dinonaktifkan.';
  end if;

  if p_role not in ('SUPER_ADMIN', 'OWNER', 'KASIR') then
    raise exception 'Role tidak valid.';
  end if;

  update public.users
  set
    name = trim(p_name),
    username = lower(trim(p_username)),
    role = p_role,
    is_active = p_is_active
  where id = p_user_id;

  -- Sync suspension to auth.users banned_until
  update auth.users
  set
    banned_until = case when p_is_active then null else '2099-12-31 23:59:59+00'::timestamptz end,
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('name', trim(p_name), 'role', p_role)
  where id = p_user_id;

  select email into v_caller_email from public.users where id = v_caller_id;

  insert into public.activity_logs (outlet_id, actor_email, action, entity_type, entity_id, details)
  values (
    v_target.outlet_id,
    coalesce(v_caller_email, 'super_admin'),
    'USER_UPDATE',
    'user',
    p_user_id::text,
    jsonb_build_object('target_email', v_target.email, 'role', p_role, 'is_active', p_is_active)
  );

  return jsonb_build_object('id', p_user_id, 'role', p_role, 'is_active', p_is_active);
end;
$$;

-- Reset user password (SUPER_ADMIN ONLY)
create or replace function public.rbac_reset_user_password(
  p_user_id uuid,
  p_new_password text
)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_email text;
  v_target public.users%rowtype;
  v_hash text;
begin
  if not public.is_active_super_admin(v_caller_id) then
    raise exception 'Akses ditolak (403): hanya Super Admin yang dapat mereset password.'
      using errcode = '42501';
  end if;

  if length(coalesce(p_new_password, '')) < 6 then
    raise exception 'Password baru minimal 6 karakter.';
  end if;

  select * into v_target from public.users where id = p_user_id;
  if not found then
    raise exception 'Akun tidak ditemukan.';
  end if;

  v_hash := crypt(p_new_password, gen_salt('bf'));

  update auth.users set encrypted_password = v_hash where id = p_user_id;
  update public.users set password_hash = v_hash where id = p_user_id;

  select email into v_caller_email from public.users where id = v_caller_id;

  insert into public.activity_logs (outlet_id, actor_email, action, entity_type, entity_id, details)
  values (
    v_target.outlet_id,
    coalesce(v_caller_email, 'super_admin'),
    'USER_RESET_PASSWORD',
    'user',
    p_user_id::text,
    jsonb_build_object('target_email', v_target.email)
  );

  return jsonb_build_object('id', p_user_id, 'reset', true);
end;
$$;

-- Delete user (SUPER_ADMIN ONLY, cannot delete SUPER_ADMIN)
create or replace function public.rbac_delete_user(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_caller_email text;
  v_target public.users%rowtype;
begin
  if not public.is_active_super_admin(v_caller_id) then
    raise exception 'Akses ditolak (403): hanya Super Admin yang dapat menghapus akun.'
      using errcode = '42501';
  end if;

  select * into v_target from public.users where id = p_user_id;
  if not found then
    raise exception 'Akun tidak ditemukan.';
  end if;

  if v_target.role = 'SUPER_ADMIN' then
    raise exception 'Akun Super Admin dilindungi dan tidak dapat dihapus.';
  end if;

  select email into v_caller_email from public.users where id = v_caller_id;

  insert into public.activity_logs (outlet_id, actor_email, action, entity_type, entity_id, details)
  values (
    v_target.outlet_id,
    coalesce(v_caller_email, 'super_admin'),
    'USER_DELETE',
    'user',
    p_user_id::text,
    jsonb_build_object('deleted_email', v_target.email, 'deleted_role', v_target.role)
  );

  delete from auth.users where id = p_user_id;

  return jsonb_build_object('deleted', true, 'id', p_user_id);
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. RLS POLICIES FOR USERS, SHIFTS & ROLE-HARDENED TABLES
-- ----------------------------------------------------------------------------
alter table public.users enable row level security;
alter table public.kasir_shifts enable row level security;

grant select on public.users to authenticated;
grant select, insert, update on public.kasir_shifts to authenticated;

-- Users: self-read OR Super Admin read all (no direct insert/update/delete; must use RPC)
drop policy if exists "Users read self or super_admin" on public.users;
create policy "Users read self or super_admin" on public.users
  for select to authenticated
  using (id = auth.uid() or public.is_active_super_admin(auth.uid()));

-- Kasir Shifts: user manages own shift, Owner & Super Admin can read all
drop policy if exists "Shifts read own or owner_admin" on public.kasir_shifts;
create policy "Shifts read own or owner_admin" on public.kasir_shifts
  for select to authenticated
  using (user_id = auth.uid() or public.is_active_owner_or_admin(auth.uid()));

drop policy if exists "Shifts insert own" on public.kasir_shifts;
create policy "Shifts insert own" on public.kasir_shifts
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Shifts update own" on public.kasir_shifts;
create policy "Shifts update own" on public.kasir_shifts
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Harden activity_logs: Super Admin sees all, Owner sees non-user logs, Kasir blocked
drop policy if exists "Admin all activity_logs" on public.activity_logs;
drop policy if exists "RBAC read activity_logs" on public.activity_logs;
create policy "RBAC read activity_logs" on public.activity_logs
  for select to authenticated
  using (
    public.is_active_super_admin(auth.uid())
    or (
      public.get_active_user_role(auth.uid()) = 'OWNER'
      and entity_type <> 'user'
    )
  );

drop policy if exists "RBAC insert activity_logs" on public.activity_logs;
create policy "RBAC insert activity_logs" on public.activity_logs
  for insert to authenticated
  with check (public.get_active_user_role(auth.uid()) is not null);

-- Harden outlet_settings & outlets mutations to OWNER / SUPER_ADMIN only
drop policy if exists "Admin all outlets" on public.outlets;
create policy "Owner_Admin manage outlets" on public.outlets
  for all to authenticated
  using (public.is_active_owner_or_admin(auth.uid()))
  with check (public.is_active_owner_or_admin(auth.uid()));

drop policy if exists "Admin all outlet_settings" on public.outlet_settings;
create policy "Owner_Admin manage outlet_settings" on public.outlet_settings
  for all to authenticated
  using (public.is_active_owner_or_admin(auth.uid()))
  with check (public.is_active_owner_or_admin(auth.uid()));

-- Grant execute on RBAC RPCs to authenticated (RPCs themselves enforce SUPER_ADMIN)
grant execute on function public.get_active_user_role(uuid) to authenticated;
grant execute on function public.is_active_super_admin(uuid) to authenticated;
grant execute on function public.is_active_owner_or_admin(uuid) to authenticated;
grant execute on function public.rbac_get_my_profile() to authenticated;
grant execute on function public.rbac_list_users(text) to authenticated;
grant execute on function public.rbac_create_user(uuid, text, text, text, text, text) to authenticated;
grant execute on function public.rbac_update_user(uuid, text, text, text, boolean) to authenticated;
grant execute on function public.rbac_reset_user_password(uuid, text) to authenticated;
grant execute on function public.rbac_delete_user(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 6. BOOTSTRAP: SYNC EXISTING AUTH USERS AS SUPER_ADMIN IF TABLE IS EMPTY
-- (Safe one-time promotion for initial setup so existing admin isn't locked out)
-- ----------------------------------------------------------------------------
insert into public.users (id, outlet_id, name, email, username, role, is_active)
select
  au.id,
  (select id from public.outlets where slug = 'jagakarsa' limit 1),
  coalesce(au.raw_user_meta_data->>'name', split_part(au.email, '@', 1)),
  lower(au.email),
  lower(split_part(au.email, '@', 1)),
  'SUPER_ADMIN',
  true
from auth.users au
where not exists (select 1 from public.users)
on conflict (id) do nothing;
