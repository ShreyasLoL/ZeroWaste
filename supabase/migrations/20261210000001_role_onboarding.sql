-- Phase 1: Role-based onboarding RPC, organization coordinates, and profiles privilege-escalation fix
-- Written with non-destructive DDL (ALTER POLICY + CREATE OR REPLACE TRIGGER) so it applies cleanly and idempotently.

-- 1. Fix privilege-escalation on public.profiles:
-- Block direct client INSERTs and lock UPDATE so role, organization_id, and email are immutable.
alter policy "profiles_insert_own" on public.profiles
  with check (false);

alter policy "profiles_update_own" on public.profiles
  using ((select auth.uid()) = id)
  with check (
    (select auth.uid()) = id
    and role = (select p.role from public.profiles p where p.id = (select auth.uid()))
    and organization_id = (select p.organization_id from public.profiles p where p.id = (select auth.uid()))
    and email = (select p.email from public.profiles p where p.id = (select auth.uid()))
  );

create or replace function public.guard_profile_immutable_columns()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if auth.uid() is not null and (
    new.role is distinct from old.role
    or new.organization_id is distinct from old.organization_id
    or new.email is distinct from old.email
  ) then
    raise exception 'Updating role, organization_id, or email on profiles is not permitted.'
      using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace trigger trg_guard_profile_immutable_columns
  before update on public.profiles
  for each row
  execute function public.guard_profile_immutable_columns();

-- 2. Add geographic coordinates to public.organizations (nullable for legacy rows)
alter table public.organizations
  add column if not exists lat double precision check (lat is null or (lat >= -90 and lat <= 90)),
  add column if not exists lng double precision check (lng is null or (lng >= -180 and lng <= 180));

-- Backfill seeded Bengaluru organizations
update public.organizations set lat = 12.9916, lng = 77.5946 where id = 'donor-deccan';
update public.organizations set lat = 13.0218, lng = 77.5671 where id = 'donor-northgate';
update public.organizations set lat = 13.0068, lng = 77.5920 where id = 'donor-civic';
update public.organizations set lat = 12.9982, lng = 77.6147 where id = 'donor-aurelia';
update public.organizations set lat = 12.9912, lng = 77.6164 where id = 'ngo-seva';
update public.organizations set lat = 12.9817, lng = 77.6245 where id = 'ngo-harborview';
update public.organizations set lat = 12.9784, lng = 77.6408 where id = 'ngo-eastside';
update public.organizations set lat = 12.9430, lng = 77.6152 where id = 'ngo-mercy';

-- 3. Atomic self-onboarding RPC creating the organization and linking the caller's profile
create or replace function public.register_organization(
  p_role text,
  p_name text,
  p_institution_type text,
  p_address_label text,
  p_neighborhood text,
  p_lat double precision,
  p_lng double precision,
  p_contact_name text,
  p_contact_phone text,
  p_display_name text,
  p_daily_capacity_servings integer default null,
  p_accepted_categories text[] default '{}',
  p_dietary_capabilities text[] default '{}',
  p_operating_start_hour integer default null,
  p_operating_end_hour integer default null,
  p_has_cold_chain_transport boolean default false
)
returns public.organizations
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  v_org_id text;
  v_org public.organizations%rowtype;
  v_schematic_x double precision;
  v_schematic_y double precision;
  v_window_label text;
  v_display text;
begin
  if v_uid is null then
    raise exception 'Authentication required to register an organization.'
      using errcode = '42501';
  end if;

  if exists (select 1 from public.profiles where id = v_uid) then
    raise exception 'Your account is already linked to an organization.'
      using errcode = '23505';
  end if;

  if p_role is null or p_role not in ('donor', 'ngo') then
    raise exception 'Role must be either donor or ngo.'
      using errcode = '22023';
  end if;

  if nullif(trim(coalesce(p_name, '')), '') is null
     or nullif(trim(coalesce(p_address_label, '')), '') is null
     or nullif(trim(coalesce(p_contact_name, '')), '') is null
     or nullif(trim(coalesce(p_contact_phone, '')), '') is null then
    raise exception 'Organization name, address, contact name, and phone number are required.'
      using errcode = '22023';
  end if;

  if p_lat is null or p_lat < -90 or p_lat > 90
     or p_lng is null or p_lng < -180 or p_lng > 180 then
    raise exception 'Valid map latitude and longitude are required.'
      using errcode = '22023';
  end if;

  if p_role = 'ngo' then
    if p_daily_capacity_servings is null or p_daily_capacity_servings <= 0 then
      raise exception 'Daily capacity (servings) must be greater than zero for NGOs.'
        using errcode = '22023';
    end if;
    if p_operating_start_hour is null or p_operating_start_hour < 0 or p_operating_start_hour > 23
       or p_operating_end_hour is null or p_operating_end_hour < 0 or p_operating_end_hour > 23
       or p_operating_end_hour <= p_operating_start_hour then
      raise exception 'NGO operating hours must have a valid start and later closing hour.'
        using errcode = '22023';
    end if;
    v_window_label := lpad(p_operating_start_hour::text, 2, '0') || ':00 – ' || lpad(p_operating_end_hour::text, 2, '0') || ':00';
  else
    v_window_label := null;
  end if;

  select u.email into v_email
  from auth.users u
  where u.id = v_uid;

  if v_email is null then
    raise exception 'Authenticated user email could not be resolved.'
      using errcode = '42501';
  end if;

  v_org_id := p_role || '-' || replace(gen_random_uuid()::text, '-', '');
  v_display := coalesce(nullif(trim(coalesce(p_display_name, '')), ''), trim(p_contact_name), split_part(v_email, '@', 1));

  -- Project Bengaluru lat/lng onto non-overlapping schematic preview sides (left=donor, right=ngo)
  if p_role = 'donor' then
    v_schematic_x := greatest(12, least(30, 18 + (p_lng - 77.5946) * 85));
  else
    v_schematic_x := greatest(70, least(88, 78 + (p_lng - 77.5946) * 85));
  end if;
  v_schematic_y := greatest(14, least(86, 50 - (p_lat - 12.9716) * 420));

  insert into public.organizations (
    id, name, role, institution_type, neighborhood, address_label,
    contact_name, contact_phone, lat, lng, schematic_x, schematic_y,
    daily_capacity_servings, accepted_categories, dietary_capabilities,
    avoided_allergens, operating_window_label, operating_start_hour, operating_end_hour,
    has_cold_chain_transport
  ) values (
    v_org_id,
    trim(p_name),
    p_role,
    coalesce(nullif(trim(coalesce(p_institution_type, '')), ''), case when p_role = 'donor' then 'Restaurant' else 'NGO / Shelter' end),
    coalesce(nullif(trim(coalesce(p_neighborhood, '')), ''), 'Bengaluru'),
    trim(p_address_label),
    trim(p_contact_name),
    trim(p_contact_phone),
    p_lat,
    p_lng,
    v_schematic_x,
    v_schematic_y,
    case when p_role = 'ngo' then p_daily_capacity_servings else null end,
    case when p_role = 'ngo' then coalesce(p_accepted_categories, '{}') else '{}' end,
    case when p_role = 'ngo' then coalesce(p_dietary_capabilities, '{}') else '{}' end,
    '{}',
    v_window_label,
    case when p_role = 'ngo' then p_operating_start_hour else null end,
    case when p_role = 'ngo' then p_operating_end_hour else null end,
    case when p_role = 'ngo' then coalesce(p_has_cold_chain_transport, false) else false end
  )
  returning * into v_org;

  insert into public.profiles (id, email, display_name, role, organization_id)
  values (v_uid, v_email, v_display, p_role, v_org_id);

  return v_org;
end;
$$;

grant execute on function public.register_organization(
  text, text, text, text, text, double precision, double precision,
  text, text, text, integer, text[], text[], integer, integer, boolean
) to authenticated;
