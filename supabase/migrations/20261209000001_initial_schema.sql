-- ZeroWaste Initial Schema, Row-Level Security, Realtime, and Transactional Allocation RPC

-- 1. Organizations (Donors & Recipient NGOs)
create table if not exists public.organizations (
  id text primary key,
  name text not null,
  role text not null check (role in ('donor', 'ngo')),
  institution_type text not null,
  neighborhood text not null,
  address_label text not null,
  contact_name text not null,
  contact_phone text not null,
  schematic_x double precision not null default 50,
  schematic_y double precision not null default 50,
  daily_capacity_servings integer check (daily_capacity_servings is null or daily_capacity_servings > 0),
  accepted_categories text[] not null default '{}',
  dietary_capabilities text[] not null default '{}',
  avoided_allergens text[] not null default '{}',
  operating_window_label text,
  operating_start_hour integer check (operating_start_hour is null or (operating_start_hour >= 0 and operating_start_hour <= 23)),
  operating_end_hour integer check (operating_end_hour is null or (operating_end_hour >= 0 and operating_end_hour <= 23)),
  has_cold_chain_transport boolean not null default false,
  created_at timestamptz not null default now()
);

-- 2. Authenticated User Profiles (links auth.users to an organization + role)
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null,
  role text not null check (role in ('donor', 'ngo')),
  organization_id text not null references public.organizations (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_organization_id on public.profiles (organization_id);

-- 3. Surplus Food Donations
create table if not exists public.donations (
  id text primary key,
  donor_id text not null references public.organizations (id) on delete restrict,
  title text not null,
  category text not null check (category in ('cooked_meals', 'bakery_pastry', 'fresh_produce', 'packaged_dry', 'dairy_chilled')),
  quantity_value double precision not null check (quantity_value > 0),
  quantity_unit text not null check (quantity_unit in ('kg', 'trays', 'portions', 'boxes')),
  total_servings integer not null check (total_servings > 0),
  remaining_servings integer not null check (remaining_servings >= 0 and remaining_servings <= total_servings),
  prepared_at timestamptz not null,
  pickup_window_start timestamptz not null,
  pickup_window_end timestamptz not null,
  expires_at timestamptz not null,
  storage_condition text not null check (storage_condition in ('hot_held_above_60c', 'refrigerated_below_5c', 'ambient_dry', 'frozen_below_minus18c')),
  allergens text[] not null default '{}',
  dietary_tags text[] not null default '{}',
  location_label text not null,
  handling_notes text not null default '',
  status text not null check (
    status in (
      'created',
      'screening',
      'available',
      'matched',
      'allocated',
      'pickup_scheduled',
      'collected',
      'distributed',
      'completed',
      'requires_review',
      'cancelled',
      'expired',
      'ineligible',
      'pickup_unsuccessful'
    )
  ),
  screening jsonb not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_donations_donor_id on public.donations (donor_id);
create index if not exists idx_donations_status_expires on public.donations (status, expires_at);
create index if not exists idx_donations_created_at on public.donations (created_at desc);

-- 4. Allocations (separate from donations to support multi-recipient partial shares)
create table if not exists public.allocations (
  id text primary key,
  donation_id text not null references public.donations (id) on delete cascade,
  ngo_id text not null references public.organizations (id) on delete restrict,
  allocated_servings integer not null check (allocated_servings > 0),
  status text not null check (
    status in (
      'reserved',
      'pickup_scheduled',
      'collected',
      'distributed',
      'completed',
      'cancelled',
      'pickup_unsuccessful'
    )
  ),
  reserved_at timestamptz not null default now(),
  notes text,
  reserved_by uuid references auth.users (id) on delete set null
);

create index if not exists idx_allocations_donation_id on public.allocations (donation_id);
create index if not exists idx_allocations_ngo_status on public.allocations (ngo_id, status);

-- 5. Pickups & Physical Handoff Verifications
create table if not exists public.pickups (
  id text primary key,
  allocation_id text not null unique references public.allocations (id) on delete cascade,
  donation_id text not null references public.donations (id) on delete cascade,
  ngo_id text not null references public.organizations (id) on delete restrict,
  scheduled_for timestamptz not null,
  vehicle_type text not null check (vehicle_type in ('insulated_van', 'cargo_bike', 'refrigerated_truck', 'sedan_totes')),
  courier_name text not null,
  insulated_containers_count integer not null check (insulated_containers_count >= 1),
  status text not null check (status in ('scheduled', 'collected', 'unsuccessful', 'cancelled')),
  verification jsonb,
  collected_at timestamptz,
  unsuccessful_reason text,
  distribution_notes text,
  distributed_servings integer check (distributed_servings is null or distributed_servings > 0),
  distributed_at timestamptz,
  completed_at timestamptz
);

create index if not exists idx_pickups_donation_id on public.pickups (donation_id);
create index if not exists idx_pickups_ngo_id on public.pickups (ngo_id);

-- 6. Immutable Lifecycle Audit Events
create table if not exists public.status_events (
  id text primary key,
  donation_id text not null references public.donations (id) on delete cascade,
  allocation_id text references public.allocations (id) on delete set null,
  from_status text,
  to_status text not null,
  actor_role text not null check (actor_role in ('donor', 'ngo', 'screening_rule', 'system')),
  actor_label text not null,
  note text not null default '',
  "timestamp" timestamptz not null default now()
);

create index if not exists idx_status_events_donation_ts on public.status_events (donation_id, "timestamp" desc);

-- 7. Notifications
create table if not exists public.notifications (
  id text primary key,
  recipient_role text not null check (recipient_role in ('donor', 'ngo', 'all')),
  recipient_org_id text references public.organizations (id) on delete cascade,
  title text not null,
  detail text not null,
  donation_id text references public.donations (id) on delete cascade,
  severity text not null check (severity in ('info', 'review', 'success', 'warning')),
  created_at timestamptz not null default now(),
  read boolean not null default false
);

create index if not exists idx_notifications_role_created on public.notifications (recipient_role, created_at desc);

-- Explicit Data API Grants
grant usage on schema public to anon, authenticated;
grant select on public.organizations, public.donations, public.allocations, public.pickups, public.status_events, public.notifications to anon, authenticated;
grant select, insert, update on public.profiles to authenticated;
grant insert, update on public.donations, public.allocations, public.pickups to authenticated;
grant insert on public.status_events to authenticated;
grant insert, update on public.notifications to authenticated;

-- Enable Row-Level Security on ALL exposed tables
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.donations enable row level security;
alter table public.allocations enable row level security;
alter table public.pickups enable row level security;
alter table public.status_events enable row level security;
alter table public.notifications enable row level security;

-- Organizations policies (public directory)
drop policy if exists "organizations_select_all" on public.organizations;
create policy "organizations_select_all"
  on public.organizations for select
  to anon, authenticated
  using (true);

-- Profiles policies (strict per-user ownership)
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own"
  on public.profiles for select
  to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- Donations policies
drop policy if exists "donations_select_all" on public.donations;
create policy "donations_select_all"
  on public.donations for select
  to anon, authenticated
  using (true);

drop policy if exists "donations_insert_donor" on public.donations;
create policy "donations_insert_donor"
  on public.donations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'donor'
        and p.organization_id = donor_id
    )
  );

drop policy if exists "donations_update_participants" on public.donations;
create policy "donations_update_participants"
  on public.donations for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'donor' and p.organization_id = donor_id)
          or (
            p.role = 'ngo'
            and (
              status in ('available', 'matched', 'allocated', 'pickup_scheduled')
              or exists (
                select 1 from public.allocations a
                where a.donation_id = public.donations.id
                  and a.ngo_id = p.organization_id
              )
            )
          )
        )
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'donor' and p.organization_id = donor_id)
          or (
            p.role = 'ngo'
            and exists (
              select 1 from public.allocations a
              where a.donation_id = public.donations.id
                and a.ngo_id = p.organization_id
            )
          )
        )
    )
  );

-- Allocations policies
drop policy if exists "allocations_select_all" on public.allocations;
create policy "allocations_select_all"
  on public.allocations for select
  to anon, authenticated
  using (true);

drop policy if exists "allocations_insert_ngo" on public.allocations;
create policy "allocations_insert_ngo"
  on public.allocations for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'ngo'
        and p.organization_id = ngo_id
    )
  );

drop policy if exists "allocations_update_participants" on public.allocations;
create policy "allocations_update_participants"
  on public.allocations for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'ngo' and p.organization_id = ngo_id)
          or (
            p.role = 'donor'
            and exists (
              select 1 from public.donations d
              where d.id = public.allocations.donation_id
                and d.donor_id = p.organization_id
            )
          )
        )
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'ngo' and p.organization_id = ngo_id)
          or (
            p.role = 'donor'
            and exists (
              select 1 from public.donations d
              where d.id = public.allocations.donation_id
                and d.donor_id = p.organization_id
            )
          )
        )
    )
  );

-- Pickups policies
drop policy if exists "pickups_select_all" on public.pickups;
create policy "pickups_select_all"
  on public.pickups for select
  to anon, authenticated
  using (true);

drop policy if exists "pickups_insert_ngo" on public.pickups;
create policy "pickups_insert_ngo"
  on public.pickups for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.role = 'ngo'
        and p.organization_id = ngo_id
    )
  );

drop policy if exists "pickups_update_participants" on public.pickups;
create policy "pickups_update_participants"
  on public.pickups for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'ngo' and p.organization_id = ngo_id)
          or (
            p.role = 'donor'
            and exists (
              select 1 from public.donations d
              where d.id = public.pickups.donation_id
                and d.donor_id = p.organization_id
            )
          )
        )
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          (p.role = 'ngo' and p.organization_id = ngo_id)
          or (
            p.role = 'donor'
            and exists (
              select 1 from public.donations d
              where d.id = public.pickups.donation_id
                and d.donor_id = p.organization_id
            )
          )
        )
    )
  );

-- Status events policies
drop policy if exists "status_events_select_all" on public.status_events;
create policy "status_events_select_all"
  on public.status_events for select
  to anon, authenticated
  using (true);

drop policy if exists "status_events_insert_participant" on public.status_events;
create policy "status_events_insert_participant"
  on public.status_events for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
    )
  );

-- Notifications policies
drop policy if exists "notifications_select_all" on public.notifications;
create policy "notifications_select_all"
  on public.notifications for select
  to anon, authenticated
  using (true);

drop policy if exists "notifications_insert_participant" on public.notifications;
create policy "notifications_insert_participant"
  on public.notifications for insert
  to authenticated
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
    )
  );

drop policy if exists "notifications_update_recipient" on public.notifications;
create policy "notifications_update_recipient"
  on public.notifications for update
  to authenticated
  using (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          recipient_role = 'all'
          or recipient_role = p.role
          or recipient_org_id = p.organization_id
        )
    )
  )
  with check (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and (
          recipient_role = 'all'
          or recipient_role = p.role
          or recipient_org_id = p.organization_id
        )
    )
  );

-- Atomic row-locked allocation reservation RPC (SECURITY INVOKER — honors RLS!)
create or replace function public.reserve_donation_allocation(
  p_allocation_id text,
  p_donation_id text,
  p_ngo_id text,
  p_requested_servings integer,
  p_notes text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_ngo public.organizations%rowtype;
  v_donation public.donations%rowtype;
  v_used_servings integer := 0;
  v_remaining_cap integer := 0;
  v_next_remaining integer;
  v_next_status text;
  v_now timestamptz := now();
  v_event_id text;
  v_notif_id text;
begin
  if v_user_id is null then
    raise exception 'Authentication required to reserve an allocation.';
  end if;

  if p_requested_servings is null or p_requested_servings <= 0 then
    raise exception 'Requested servings must be greater than zero.';
  end if;

  select * into v_profile
  from public.profiles
  where id = v_user_id;

  if not found or v_profile.role <> 'ngo' or v_profile.organization_id <> p_ngo_id then
    raise exception 'Active NGO profile does not match target NGO organization.';
  end if;

  select * into v_ngo
  from public.organizations
  where id = p_ngo_id and role = 'ngo';

  if not found then
    raise exception 'NGO organization not found.';
  end if;

  -- Lock donation row to prevent concurrent over-allocation
  select * into v_donation
  from public.donations
  where id = p_donation_id
  for update;

  if not found then
    raise exception 'Donation listing not found.';
  end if;

  if (v_donation.screening ->> 'outcome') <> 'eligible_for_consideration' then
    raise exception 'Only listings marked eligible for consideration can be allocated.';
  end if;

  if v_donation.status not in ('available', 'matched', 'allocated', 'pickup_scheduled') then
    raise exception 'Cannot reserve from a donation in % state.', v_donation.status;
  end if;

  if v_donation.expires_at <= v_now then
    raise exception 'This donation collection window has already elapsed.';
  end if;

  if p_requested_servings > v_donation.remaining_servings then
    raise exception 'Only % unallocated servings remain on this donation.', v_donation.remaining_servings;
  end if;

  select coalesce(sum(allocated_servings), 0) into v_used_servings
  from public.allocations
  where ngo_id = p_ngo_id
    and status not in ('cancelled', 'pickup_unsuccessful');

  v_remaining_cap := greatest(0, coalesce(v_ngo.daily_capacity_servings, 0) - v_used_servings);
  if p_requested_servings > v_remaining_cap then
    raise exception 'Exceeds % remaining daily capacity (% servings open).', v_ngo.name, v_remaining_cap;
  end if;

  -- Insert allocation BEFORE updating donation so donations_update_participants RLS sees the allocation
  insert into public.allocations (
    id, donation_id, ngo_id, allocated_servings, status, reserved_at, notes, reserved_by
  ) values (
    p_allocation_id, p_donation_id, p_ngo_id, p_requested_servings, 'reserved', v_now, nullif(trim(coalesce(p_notes, '')), ''), v_user_id
  );

  v_next_remaining := v_donation.remaining_servings - p_requested_servings;
  v_next_status := case
    when v_donation.status = 'pickup_scheduled' then 'pickup_scheduled'
    else 'allocated'
  end;

  update public.donations
  set remaining_servings = v_next_remaining,
      status = v_next_status,
      updated_at = v_now
  where id = p_donation_id;

  v_event_id := 'evt-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.status_events (
    id, donation_id, allocation_id, from_status, to_status, actor_role, actor_label, note, "timestamp"
  ) values (
    v_event_id,
    p_donation_id,
    p_allocation_id,
    v_donation.status,
    v_next_status,
    'ngo',
    v_ngo.name,
    format('Reserved %s servings (%s remaining unallocated).', p_requested_servings, v_next_remaining),
    v_now
  );

  v_notif_id := 'notif-' || replace(gen_random_uuid()::text, '-', '');
  insert into public.notifications (
    id, recipient_role, recipient_org_id, title, detail, donation_id, severity, created_at, read
  ) values (
    v_notif_id,
    'donor',
    v_donation.donor_id,
    format('Allocation reserved by %s', v_ngo.name),
    format('%s servings of "%s" reserved. Awaiting pickup scheduling.', p_requested_servings, v_donation.title),
    p_donation_id,
    'info',
    v_now,
    false
  );

  return jsonb_build_object(
    'allocation_id', p_allocation_id,
    'donation_id', p_donation_id,
    'remaining_servings', v_next_remaining,
    'donation_status', v_next_status
  );
end;
$$;

-- Enable Supabase Realtime on live operational tables
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'donations'
  ) then
    alter publication supabase_realtime add table public.donations;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'allocations'
  ) then
    alter publication supabase_realtime add table public.allocations;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pickups'
  ) then
    alter publication supabase_realtime add table public.pickups;
  end if;
end $$;
