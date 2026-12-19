-- =====================================================================
-- ParkSmart 2.0 - migrations_2_0.sql
-- Adds AI Parking Cause Detector, Reverse Parking Request System,
-- and Self-Healing Parking Data System on top of schema/functions/rls.
-- =====================================================================

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in (
  'submission_status', 'claim_decision', 'complaint_update', 'role_changed',
  'zone_complaint', 'zone_closed', 'welcome',
  'parking_request_new', 'parking_offer_received', 'parking_offer_accepted', 'data_conflict_escalated',
  'submission_pending_admin', 'complaint_new_admin', 'high_full_reports',
  'saved_lane_status', 'report_thanks', 'test_notification'
));

-- ---------------------------------------------------------------------
-- 1. parking_cause_reports
-- ---------------------------------------------------------------------
create table if not exists public.parking_cause_reports (
  id          uuid primary key default gen_random_uuid(),
  zone_id     uuid not null references public.parking_zones (id) on delete cascade,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason      text not null check (reason in (
    'shopping_sale', 'festival_event', 'wedding_event', 'office_rush',
    'road_closure', 'traffic_diversion', 'market_crowd', 'other'
  )),
  description text check (description is null or char_length(description) <= 300),
  source      public.report_source not null default 'driver',
  is_flagged  boolean not null default false,
  admin_note  text check (admin_note is null or char_length(admin_note) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  expires_at  timestamptz not null default (now() + interval '2 hours'),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists cause_reports_zone_idx on public.parking_cause_reports (zone_id, created_at desc);
create index if not exists cause_reports_reporter_idx on public.parking_cause_reports (reporter_id, created_at desc);

drop trigger if exists trg_cause_reports_updated on public.parking_cause_reports;
create trigger trg_cause_reports_updated
  before update on public.parking_cause_reports
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. parking_requests (Reverse Parking Request System)
-- ---------------------------------------------------------------------
create table if not exists public.parking_requests (
  id                uuid primary key default gen_random_uuid(),
  driver_id         uuid not null references public.profiles (id) on delete cascade,
  area              text not null check (area in ('Sitabuldi', 'Dharampeth', 'Sadar')),
  location_note     text check (location_note is null or char_length(location_note) <= 200),
  vehicle           public.vehicle_type not null default '2w',
  duration_minutes  integer not null check (duration_minutes between 15 and 480),
  preferred_arrival timestamptz not null default now(),
  budget_inr        integer check (budget_inr is null or budget_inr between 0 and 5000),
  instructions      text check (instructions is null or char_length(instructions) <= 400),
  status            text not null default 'open' check (status in (
    'open', 'offers_received', 'accepted', 'completed', 'cancelled', 'expired'
  )),
  accepted_offer_id uuid,
  expires_at        timestamptz not null default (now() + interval '2 hours'),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists parking_requests_driver_idx on public.parking_requests (driver_id, created_at desc);
create index if not exists parking_requests_area_status_idx on public.parking_requests (area, status, created_at desc);

drop trigger if exists trg_parking_requests_updated on public.parking_requests;
create trigger trg_parking_requests_updated
  before update on public.parking_requests
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- 3. parking_request_offers
-- ---------------------------------------------------------------------
create table if not exists public.parking_request_offers (
  id                  uuid primary key default gen_random_uuid(),
  request_id          uuid not null references public.parking_requests (id) on delete cascade,
  zone_id             uuid not null references public.parking_zones (id) on delete cascade,
  partner_id          uuid not null references public.profiles (id) on delete cascade,
  estimated_price_inr integer check (estimated_price_inr is null or estimated_price_inr between 0 and 5000),
  message             text check (message is null or char_length(message) <= 300),
  status              text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'withdrawn')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (request_id, zone_id)
);
create index if not exists offers_request_idx on public.parking_request_offers (request_id, created_at desc);
create index if not exists offers_partner_idx on public.parking_request_offers (partner_id, created_at desc);

drop trigger if exists trg_parking_offers_updated on public.parking_request_offers;
create trigger trg_parking_offers_updated
  before update on public.parking_request_offers
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. data_confirmation_requests & 5. data_confirmation_responses
-- ---------------------------------------------------------------------
create table if not exists public.data_confirmation_requests (
  id              uuid primary key default gen_random_uuid(),
  zone_id         uuid not null references public.parking_zones (id) on delete cascade,
  trigger_reason  text not null check (trigger_reason in ('conflict', 'unusual_change', 'stale')),
  previous_status public.availability_status not null default 'unknown',
  proposed_status public.availability_status not null default 'unknown',
  status          text not null default 'open' check (status in ('open', 'confirmed', 'inconclusive', 'escalated', 'resolved')),
  yes_count       integer not null default 0 check (yes_count >= 0),
  no_count        integer not null default 0 check (no_count >= 0),
  not_sure_count  integer not null default 0 check (not_sure_count >= 0),
  confidence      numeric(5, 2) not null default 0,
  resolved_status public.availability_status,
  admin_note      text check (admin_note is null or char_length(admin_note) <= 300),
  resolved_by     uuid references public.profiles (id) on delete set null,
  resolved_at     timestamptz,
  expires_at      timestamptz not null default (now() + interval '30 minutes'),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists data_conf_zone_status_idx on public.data_confirmation_requests (zone_id, status, created_at desc);

drop trigger if exists trg_data_conf_updated on public.data_confirmation_requests;
create trigger trg_data_conf_updated
  before update on public.data_confirmation_requests
  for each row execute function private.set_updated_at();

create table if not exists public.data_confirmation_responses (
  id              uuid primary key default gen_random_uuid(),
  confirmation_id uuid not null references public.data_confirmation_requests (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  response        text not null check (response in ('yes', 'no', 'not_sure')),
  created_at      timestamptz not null default now(),
  unique (confirmation_id, user_id)
);
create index if not exists data_conf_resp_user_idx on public.data_confirmation_responses (user_id, created_at desc);

-- =====================================================================
-- RLS & Table Privileges
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array[
    'parking_cause_reports',
    'parking_requests',
    'parking_request_offers',
    'data_confirmation_requests',
    'data_confirmation_responses'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Cause reports: public read of non-flagged reports; admins see all. Writes via RPC.
grant select (id, zone_id, reason, description, source, is_flagged, admin_note, reviewed_at, expires_at, created_at)
  on public.parking_cause_reports to anon, authenticated;

create policy cause_reports_public_read on public.parking_cause_reports
  for select to anon, authenticated
  using (not is_flagged);

create policy cause_reports_admin_read on public.parking_cause_reports
  for select to authenticated
  using (private.is_admin());

-- Parking requests: driver sees own; partners see open/offers_received (no PII); admins see all.
grant select (id, driver_id, area, location_note, vehicle, duration_minutes, preferred_arrival,
              budget_inr, instructions, status, accepted_offer_id, expires_at, created_at, updated_at)
  on public.parking_requests to authenticated;

create policy requests_driver_read on public.parking_requests
  for select to authenticated
  using (driver_id = auth.uid());

create policy requests_partner_read on public.parking_requests
  for select to authenticated
  using (
    private.caller_role() = 'partner'
    and private.is_active_user()
    and status in ('open', 'offers_received')
    and expires_at > now()
  );

create policy requests_admin_read on public.parking_requests
  for select to authenticated
  using (private.is_admin());

-- Parking offers: driver of request, offering partner, and admin can read.
grant select on public.parking_request_offers to authenticated;

create policy offers_partner_read on public.parking_request_offers
  for select to authenticated
  using (partner_id = auth.uid());

create policy offers_driver_read on public.parking_request_offers
  for select to authenticated
  using (exists (
    select 1 from public.parking_requests r
    where r.id = request_id and r.driver_id = auth.uid()
  ));

create policy offers_admin_read on public.parking_request_offers
  for select to authenticated
  using (private.is_admin());

-- Data confirmation requests: public read for approved active zones; admins read all.
grant select on public.data_confirmation_requests to anon, authenticated;

create policy data_conf_public_read on public.data_confirmation_requests
  for select to anon, authenticated
  using (exists (
    select 1 from public.parking_zones z
    where z.id = zone_id and z.verification_status = 'approved' and z.is_active
  ));

create policy data_conf_admin_read on public.data_confirmation_requests
  for select to authenticated
  using (private.is_admin());

-- Data confirmation responses: user reads own; admins read all.
grant select on public.data_confirmation_responses to authenticated;

create policy data_conf_resp_own on public.data_confirmation_responses
  for select to authenticated
  using (user_id = auth.uid());

create policy data_conf_resp_admin on public.data_confirmation_responses
  for select to authenticated
  using (private.is_admin());

-- =====================================================================
-- SECURITY DEFINER RPCs
-- =====================================================================

-- ---------------------------------------------------------------------
-- Feature 1: report_parking_cause & admin_review_cause_report
-- ---------------------------------------------------------------------
create or replace function public.report_parking_cause(
  p_zone_id uuid,
  p_reason text,
  p_description text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_role   public.app_role;
  v_source public.report_source;
  v_desc   text;
  v_id     uuid;
begin
  perform private.require_user();
  v_role := private.caller_role();

  if not exists (
    select 1 from public.parking_zones
    where id = p_zone_id and verification_status = 'approved' and is_active
  ) then
    perform private.fail('not_found', 'zone_id');
  end if;

  if p_reason not in (
    'shopping_sale', 'festival_event', 'wedding_event', 'office_rush',
    'road_closure', 'traffic_diversion', 'market_crowd', 'other'
  ) then
    perform private.fail('invalid_input', 'reason');
  end if;

  v_desc := private.optional_text(p_description, 'description', 300);

  -- Anti-spam: 2-minute per-zone cooldown + max 20/hour
  if exists (
    select 1 from public.parking_cause_reports
    where reporter_id = v_uid and zone_id = p_zone_id and created_at > now() - interval '2 minutes'
  ) then
    perform private.fail('cooldown');
  end if;

  if (
    select count(*) from public.parking_cause_reports
    where reporter_id = v_uid and created_at > now() - interval '1 hour'
  ) >= 20 then
    perform private.fail('rate_limited');
  end if;

  v_source := case
    when v_role = 'partner' and private.is_zone_partner(p_zone_id) then 'partner'::public.report_source
    when v_role = 'admin' then 'admin'::public.report_source
    when v_role = 'contributor' then 'contributor'::public.report_source
    else 'driver'::public.report_source
  end;

  insert into public.parking_cause_reports (zone_id, reporter_id, reason, description, source)
  values (p_zone_id, v_uid, p_reason, v_desc, v_source)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'zone_id', p_zone_id, 'reason', p_reason);
end;
$$;

create or replace function public.admin_review_cause_report(
  p_id uuid,
  p_flagged boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
begin
  perform private.require_user();
  if not private.is_admin() then return private.deny('admin_review_cause_report'); end if;

  v_note := private.optional_text(p_note, 'note', 300);
  update public.parking_cause_reports
  set is_flagged = p_flagged,
      admin_note = v_note,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id;
  if not found then perform private.fail('not_found', 'id'); end if;

  perform private.audit('cause_report.reviewed', 'parking_cause_report', p_id::text, jsonb_build_object('flagged', p_flagged));
  return jsonb_build_object('id', p_id, 'is_flagged', p_flagged);
end;
$$;

-- ---------------------------------------------------------------------
-- Feature 2: Reverse Parking Request System RPCs
-- ---------------------------------------------------------------------
create or replace function public.create_parking_request(
  p_area text,
  p_location_note text default null,
  p_vehicle public.vehicle_type default '2w',
  p_duration_minutes integer default 60,
  p_preferred_arrival timestamptz default now(),
  p_budget_inr integer default null,
  p_instructions text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_id    uuid;
  v_loc   text;
  v_instr text;
  v_arr   timestamptz := coalesce(p_preferred_arrival, now());
begin
  perform private.require_user();

  if p_area not in ('Sitabuldi', 'Dharampeth', 'Sadar') then
    perform private.fail('invalid_input', 'area');
  end if;
  if p_duration_minutes is null or p_duration_minutes < 15 or p_duration_minutes > 480 then
    perform private.fail('invalid_input', 'duration_minutes');
  end if;
  if p_budget_inr is not null and (p_budget_inr < 0 or p_budget_inr > 5000) then
    perform private.fail('invalid_input', 'budget_inr');
  end if;

  v_loc := private.optional_text(p_location_note, 'location_note', 200);
  v_instr := private.optional_text(p_instructions, 'instructions', 400);

  -- Anti-spam: max 3 active open requests per driver
  if (
    select count(*) from public.parking_requests
    where driver_id = v_uid and status in ('open', 'offers_received') and expires_at > now()
  ) >= 3 then
    perform private.fail('rate_limited');
  end if;

  insert into public.parking_requests (
    driver_id, area, location_note, vehicle, duration_minutes, preferred_arrival, budget_inr, instructions
  ) values (
    v_uid, p_area, v_loc, p_vehicle, p_duration_minutes, v_arr, p_budget_inr, v_instr
  ) returning id into v_id;

  -- Notify active partners who have approved lanes in that area
  insert into public.notifications (user_id, kind, params, link)
  select distinct z.partner_id, 'parking_request_new',
    jsonb_build_object('area', p_area, 'vehicle', p_vehicle::text),
    '/partner'
  from public.parking_zones z
  where z.partner_id is not null
    and z.partner_id <> v_uid
    and z.area = p_area
    and z.verification_status = 'approved'
    and z.is_active;

  return jsonb_build_object('id', v_id, 'status', 'open');
end;
$$;

create or replace function public.submit_parking_offer(
  p_request_id uuid,
  p_zone_id uuid,
  p_estimated_price_inr integer default null,
  p_message text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.parking_requests%rowtype;
  v_msg text;
  v_id  uuid;
begin
  perform private.require_user();
  if not private.is_zone_partner(p_zone_id) then
    return private.deny('submit_parking_offer');
  end if;

  if not exists (
    select 1 from public.parking_zones
    where id = p_zone_id and verification_status = 'approved' and is_active
  ) then
    perform private.fail('not_found', 'zone_id');
  end if;

  select * into v_req from public.parking_requests where id = p_request_id for update;
  if not found then perform private.fail('not_found', 'request_id'); end if;
  if v_req.status not in ('open', 'offers_received') or v_req.expires_at <= now() then
    perform private.fail('invalid_state');
  end if;
  if v_req.driver_id = v_uid then
    perform private.fail('invalid_input', 'request_id');
  end if;
  if p_estimated_price_inr is not null and (p_estimated_price_inr < 0 or p_estimated_price_inr > 5000) then
    perform private.fail('invalid_input', 'estimated_price_inr');
  end if;

  v_msg := private.optional_text(p_message, 'message', 300);

  insert into public.parking_request_offers (request_id, zone_id, partner_id, estimated_price_inr, message)
  values (p_request_id, p_zone_id, v_uid, p_estimated_price_inr, v_msg)
  returning id into v_id;

  if v_req.status = 'open' then
    update public.parking_requests set status = 'offers_received' where id = p_request_id;
  end if;

  perform private.notify(
    v_req.driver_id,
    'parking_offer_received',
    jsonb_build_object('area', v_req.area),
    '/requests'
  );

  return jsonb_build_object('id', v_id, 'status', 'pending');
end;
$$;

create or replace function public.respond_to_parking_offer(
  p_offer_id uuid,
  p_accept boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_offer public.parking_request_offers%rowtype;
  v_req   public.parking_requests%rowtype;
begin
  perform private.require_user();
  select * into v_offer from public.parking_request_offers where id = p_offer_id for update;
  if not found then perform private.fail('not_found', 'offer_id'); end if;

  select * into v_req from public.parking_requests where id = v_offer.request_id for update;
  if v_req.driver_id is distinct from v_uid then perform private.fail('not_found', 'offer_id'); end if;
  if v_req.status not in ('open', 'offers_received') or v_offer.status <> 'pending' then
    perform private.fail('invalid_state');
  end if;

  if p_accept then
    update public.parking_request_offers set status = 'accepted' where id = p_offer_id;
    update public.parking_request_offers set status = 'rejected' where request_id = v_req.id and id <> p_offer_id and status = 'pending';
    update public.parking_requests set status = 'accepted', accepted_offer_id = p_offer_id where id = v_req.id;
    perform private.notify(v_offer.partner_id, 'parking_offer_accepted', jsonb_build_object('area', v_req.area), '/partner');
    return jsonb_build_object('id', p_offer_id, 'status', 'accepted');
  else
    update public.parking_request_offers set status = 'rejected' where id = p_offer_id;
    return jsonb_build_object('id', p_offer_id, 'status', 'rejected');
  end if;
end;
$$;

create or replace function public.update_parking_request_status(
  p_request_id uuid,
  p_status text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_req public.parking_requests%rowtype;
begin
  perform private.require_user();
  if p_status not in ('cancelled', 'completed') then perform private.fail('invalid_input', 'status'); end if;

  select * into v_req from public.parking_requests where id = p_request_id for update;
  if not found or (v_req.driver_id is distinct from v_uid and not private.is_admin()) then
    perform private.fail('not_found', 'request_id');
  end if;

  if p_status = 'cancelled' and v_req.status not in ('open', 'offers_received', 'accepted') then
    perform private.fail('invalid_state');
  end if;
  if p_status = 'completed' and v_req.status <> 'accepted' then
    perform private.fail('invalid_state');
  end if;

  update public.parking_requests set status = p_status where id = p_request_id;
  return jsonb_build_object('id', p_request_id, 'status', p_status);
end;
$$;

-- ---------------------------------------------------------------------
-- Feature 3: Self-Healing Parking Data System RPCs
-- ---------------------------------------------------------------------
create or replace function public.detect_and_open_confirmation(p_zone_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_existing uuid;
  v_distinct integer;
  v_prev     public.availability_status;
  v_prop     public.availability_status;
  v_id       uuid;
begin
  perform private.require_user();
  if not exists (
    select 1 from public.parking_zones where id = p_zone_id and verification_status = 'approved' and is_active
  ) then
    perform private.fail('not_found', 'zone_id');
  end if;

  -- Return existing open confirmation if already active
  select id into v_existing
  from public.data_confirmation_requests
  where zone_id = p_zone_id and status = 'open' and expires_at > now()
  order by created_at desc limit 1;
  if v_existing is not null then
    return jsonb_build_object('id', v_existing, 'opened', false);
  end if;

  -- Check recent 30-minute reports for conflict (>= 2 distinct non-unknown statuses)
  select count(distinct status) into v_distinct
  from public.parking_reports
  where zone_id = p_zone_id and expires_at > now() and status <> 'unknown';

  if v_distinct < 2 then
    return jsonb_build_object('id', null, 'opened', false);
  end if;

  select status into v_prop from public.parking_reports
  where zone_id = p_zone_id and expires_at > now() and status <> 'unknown'
  order by created_at desc limit 1;

  select status into v_prev from public.parking_reports
  where zone_id = p_zone_id and expires_at > now() and status <> 'unknown' and status <> v_prop
  order by created_at desc limit 1;

  insert into public.data_confirmation_requests (
    zone_id, trigger_reason, previous_status, proposed_status
  ) values (
    p_zone_id, 'conflict', coalesce(v_prev, 'unknown'), coalesce(v_prop, 'unknown')
  ) returning id into v_id;

  return jsonb_build_object('id', v_id, 'opened', true);
end;
$$;

create or replace function public.submit_confirmation_response(
  p_confirmation_id uuid,
  p_response text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_conf  public.data_confirmation_requests%rowtype;
  v_yes   integer;
  v_no    integer;
  v_unsure integer;
  v_total integer;
  v_conf_pct numeric(5, 2);
  v_next_status text;
  v_resolved public.availability_status := null;
begin
  perform private.require_user();
  if p_response not in ('yes', 'no', 'not_sure') then
    perform private.fail('invalid_input', 'response');
  end if;

  select * into v_conf from public.data_confirmation_requests where id = p_confirmation_id for update;
  if not found then perform private.fail('not_found', 'confirmation_id'); end if;
  if v_conf.status <> 'open' or v_conf.expires_at <= now() then
    perform private.fail('invalid_state');
  end if;

  -- Unique constraint prevents duplicate responses from the same user
  begin
    insert into public.data_confirmation_responses (confirmation_id, user_id, response)
    values (p_confirmation_id, v_uid, p_response);
  exception when unique_violation then
    perform private.fail('duplicate', 'response');
  end;

  select
    count(*) filter (where response = 'yes'),
    count(*) filter (where response = 'no'),
    count(*) filter (where response = 'not_sure')
  into v_yes, v_no, v_unsure
  from public.data_confirmation_responses
  where confirmation_id = p_confirmation_id;

  v_total := v_yes + v_no + v_unsure;
  v_conf_pct := case when v_total > 0 then round((greatest(v_yes, v_no)::numeric / v_total::numeric) * 100, 2) else 0 end;
  v_next_status := v_conf.status;

  if v_total >= 3 then
    if (v_yes::numeric / v_total::numeric) >= 0.60 then
      v_next_status := 'confirmed';
      v_resolved := v_conf.proposed_status;
      -- Record a community-confirmed availability report (never alters verification_status!)
      insert into public.parking_reports (zone_id, reporter_id, status, source, note)
      values (v_conf.zone_id, v_uid, v_resolved, 'driver', 'Community-confirmed');
    elsif (v_no::numeric / v_total::numeric) >= 0.60 then
      v_next_status := 'confirmed';
      v_resolved := v_conf.previous_status;
    else
      v_next_status := 'escalated';
      -- Notify admins on unresolved conflict
      insert into public.notifications (user_id, kind, params, link)
      select p.id, 'data_conflict_escalated', jsonb_build_object('zone_id', v_conf.zone_id::text), '/admin/intelligence'
      from public.profiles p where p.role = 'admin' and not p.is_disabled;
    end if;
  end if;

  update public.data_confirmation_requests
  set yes_count = v_yes,
      no_count = v_no,
      not_sure_count = v_unsure,
      confidence = v_conf_pct,
      status = v_next_status,
      resolved_status = v_resolved
  where id = p_confirmation_id;

  return jsonb_build_object(
    'id', p_confirmation_id,
    'status', v_next_status,
    'yes_count', v_yes,
    'no_count', v_no,
    'not_sure_count', v_unsure,
    'confidence', v_conf_pct,
    'resolved_status', v_resolved
  );
end;
$$;

create or replace function public.admin_resolve_confirmation(
  p_confirmation_id uuid,
  p_resolved_status public.availability_status,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_note text;
begin
  perform private.require_user();
  if not private.is_admin() then return private.deny('admin_resolve_confirmation'); end if;
  v_note := private.optional_text(p_note, 'note', 300);

  update public.data_confirmation_requests
  set status = 'resolved',
      resolved_status = p_resolved_status,
      admin_note = v_note,
      resolved_by = auth.uid(),
      resolved_at = now()
  where id = p_confirmation_id;
  if not found then perform private.fail('not_found', 'confirmation_id'); end if;

  perform private.audit('data_confirmation.resolved', 'data_confirmation_request', p_confirmation_id::text,
    jsonb_build_object('resolved_status', p_resolved_status));
  return jsonb_build_object('id', p_confirmation_id, 'status', 'resolved');
end;
$$;

-- ---------------------------------------------------------------------
-- Admin Intelligence Analytics RPC
-- ---------------------------------------------------------------------
create or replace function public.admin_intelligence_stats(
  p_area text default null,
  p_vehicle public.vehicle_type default null,
  p_days integer default 30
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_since timestamptz := now() - make_interval(days => greatest(1, least(365, coalesce(p_days, 30))));
  v_res   jsonb;
begin
  perform private.require_user();
  if not private.is_admin() then return private.deny('admin_intelligence_stats'); end if;

  select jsonb_build_object(
    'total_cause_reports', (
      select count(*) from public.parking_cause_reports c
      join public.parking_zones z on z.id = c.zone_id
      where c.created_at >= v_since
        and (p_area is null or z.area = p_area)
    ),
    'top_causes', coalesce((
      select jsonb_agg(row_to_json(t)) from (
        select c.reason, count(*)::int as count
        from public.parking_cause_reports c
        join public.parking_zones z on z.id = c.zone_id
        where c.created_at >= v_since and not c.is_flagged
          and (p_area is null or z.area = p_area)
        group by c.reason
        order by count desc
        limit 8
      ) t
    ), '[]'::jsonb),
    'active_requests', (
      select count(*) from public.parking_requests r
      where r.status in ('open', 'offers_received') and r.expires_at > now()
        and (p_area is null or r.area = p_area)
        and (p_vehicle is null or r.vehicle = p_vehicle)
    ),
    'total_offers', (
      select count(*) from public.parking_request_offers o
      join public.parking_requests r on r.id = o.request_id
      where o.created_at >= v_since
        and (p_area is null or r.area = p_area)
        and (p_vehicle is null or r.vehicle = p_vehicle)
    ),
    'accepted_requests', (
      select count(*) from public.parking_requests r
      where r.created_at >= v_since and r.status in ('accepted', 'completed')
        and (p_area is null or r.area = p_area)
        and (p_vehicle is null or r.vehicle = p_vehicle)
    ),
    'pending_confirmations', (
      select count(*) from public.data_confirmation_requests d
      join public.parking_zones z on z.id = d.zone_id
      where d.status in ('open', 'escalated')
        and (p_area is null or z.area = p_area)
    ),
    'confirmed_count', (
      select count(*) from public.data_confirmation_requests d
      join public.parking_zones z on z.id = d.zone_id
      where d.created_at >= v_since and d.status in ('confirmed', 'resolved')
        and (p_area is null or z.area = p_area)
    ),
    'total_confirmations', (
      select count(*) from public.data_confirmation_requests d
      join public.parking_zones z on z.id = d.zone_id
      where d.created_at >= v_since
        and (p_area is null or z.area = p_area)
    )
  ) into v_res;

  return v_res;
end;
$$;

-- Grants for all new RPCs
grant execute on function public.report_parking_cause(uuid, text, text) to authenticated;
grant execute on function public.admin_review_cause_report(uuid, boolean, text) to authenticated;
grant execute on function public.create_parking_request(text, text, public.vehicle_type, integer, timestamptz, integer, text) to authenticated;
grant execute on function public.submit_parking_offer(uuid, uuid, integer, text) to authenticated;
grant execute on function public.respond_to_parking_offer(uuid, boolean) to authenticated;
grant execute on function public.update_parking_request_status(uuid, text) to authenticated;
grant execute on function public.detect_and_open_confirmation(uuid) to authenticated;
grant execute on function public.submit_confirmation_response(uuid, text) to authenticated;
grant execute on function public.admin_resolve_confirmation(uuid, public.availability_status, text) to authenticated;
grant execute on function public.admin_intelligence_stats(text, public.vehicle_type, integer) to authenticated;

-- ---------------------------------------------------------------------
-- Contributor QR Sticker Generation (for own approved submissions only)
-- ---------------------------------------------------------------------
create or replace function public.contributor_qr_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := auth.uid();
  v_role public.app_role;
begin
  perform private.require_user();
  v_role := private.caller_role();
  if v_role not in ('contributor', 'partner', 'admin') then
    return private.deny('contributor_qr_overview');
  end if;

  return jsonb_build_object('zones', coalesce((
    select jsonb_agg(jsonb_build_object(
      'zone_id', z.id,
      'name', z.name,
      'area', z.area,
      'is_active', z.is_active,
      'qr_active', q.id is not null,
      'qr_created_at', q.created_at
    ) order by z.area, z.name)
    from public.parking_zones z
    join public.zone_submissions s on s.id = z.submission_id
    left join public.zone_qr_codes q on q.zone_id = z.id and q.is_active
    where z.verification_status = 'approved'
      and s.contributor_id = v_uid
  ), '[]'::jsonb));
end;
$$;

create or replace function public.contributor_generate_qr(p_zone_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_role  public.app_role;
  v_token text;
begin
  perform private.require_user();
  v_role := private.caller_role();
  if v_role not in ('contributor', 'partner', 'admin') then
    return private.deny('contributor_generate_qr');
  end if;

  if not exists (
    select 1
    from public.parking_zones z
    join public.zone_submissions s on s.id = z.submission_id
    where z.id = p_zone_id
      and z.verification_status = 'approved'
      and s.contributor_id = v_uid
  ) then
    return private.deny('contributor_generate_qr');
  end if;

  update public.zone_qr_codes
  set is_active = false, revoked_at = now(), revoked_by = v_uid
  where zone_id = p_zone_id and is_active;

  v_token := private.new_qr_token();
  insert into public.zone_qr_codes (zone_id, token_hash, created_by)
  values (p_zone_id, private.hash_qr_token(v_token), v_uid);

  perform private.audit('qr.regenerated', 'parking_zone', p_zone_id::text, jsonb_build_object('by', 'contributor'));
  return jsonb_build_object('zone_id', p_zone_id, 'token', v_token);
end;
$$;

grant execute on function public.contributor_qr_overview() to authenticated;
grant execute on function public.contributor_generate_qr(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- ParkSmart 2.0 Notifications: metadata, preferences, dedupe, triggers
-- ---------------------------------------------------------------------
alter table public.notifications
  add column if not exists entity_type text,
  add column if not exists entity_id text,
  add column if not exists priority text not null default 'normal' check (priority in ('normal', 'high'));

alter table public.notifications
  drop column if exists is_read;
alter table public.notifications
  add column is_read boolean generated always as (read_at is not null) stored;

create index if not exists notifications_user_read_idx
  on public.notifications (user_id, is_read, created_at desc);

create table if not exists public.notification_preferences (
  user_id        uuid primary key references public.profiles (id) on delete cascade,
  submissions    boolean not null default true,
  complaints     boolean not null default true,
  status_changes boolean not null default true,
  summaries      boolean not null default true,
  in_app         boolean not null default true,
  browser_push   boolean not null default false,
  email          boolean not null default false,
  sound          boolean not null default false,
  updated_at     timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;
revoke all on table public.notification_preferences from anon, authenticated;
grant select, insert, update on public.notification_preferences to authenticated;

drop policy if exists notif_prefs_own on public.notification_preferences;
create policy notif_prefs_own on public.notification_preferences
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Allow users to delete their own notifications via RLS or RPC
grant delete on public.notifications to authenticated;
drop policy if exists notifications_delete_own on public.notifications;
create policy notifications_delete_own on public.notifications
  for delete to authenticated
  using (user_id = auth.uid());

-- Deduplicated & preference-aware notification helper
create or replace function private.notify_smart(
  p_user uuid,
  p_kind text,
  p_params jsonb default '{}'::jsonb,
  p_link text default null,
  p_entity_type text default null,
  p_entity_id text default null,
  p_priority text default 'normal'
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_prefs public.notification_preferences%rowtype;
begin
  if p_user is null then return; end if;

  select * into v_prefs from public.notification_preferences where user_id = p_user;
  if found then
    if not v_prefs.in_app then return; end if;
    if p_kind in ('submission_status', 'submission_pending_admin') and not v_prefs.submissions then return; end if;
    if p_kind in ('complaint_update', 'zone_complaint', 'complaint_new_admin') and not v_prefs.complaints then return; end if;
    if p_kind in ('saved_lane_status', 'high_full_reports', 'zone_closed') and not v_prefs.status_changes then return; end if;
  end if;

  -- Deduplicate identical entity+event within 5 minutes
  if p_entity_type is not null and p_entity_id is not null then
    if exists (
      select 1 from public.notifications n
      where n.user_id = p_user
        and n.kind = p_kind
        and n.entity_type = p_entity_type
        and n.entity_id = p_entity_id
        and n.created_at > now() - interval '5 minutes'
    ) then
      return;
    end if;
  end if;

  insert into public.notifications (user_id, kind, params, link, entity_type, entity_id, priority)
  values (p_user, p_kind, coalesce(p_params, '{}'::jsonb), p_link, p_entity_type, p_entity_id, coalesce(p_priority, 'normal'));
end;
$$;

create or replace function public.send_test_notification()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_user();
  perform private.notify_smart(
    auth.uid(),
    'test_notification',
    jsonb_build_object('at', to_char(now(), 'HH24:MI')),
    '/notifications',
    'test',
    auth.uid()::text,
    'normal'
  );
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.cleanup_old_notifications()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare v_deleted integer;
begin
  delete from public.notifications
  where read_at is not null and created_at < now() - interval '60 days';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

-- Trigger: notify admins on new submission
create or replace function private.trg_notify_submission_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_admin uuid;
begin
  for v_admin in select id from public.profiles where role = 'admin' and not is_disabled loop
    perform private.notify_smart(
      v_admin,
      'submission_pending_admin',
      jsonb_build_object('lane', new.lane_name),
      '/admin/verification/' || new.id::text,
      'zone_submission',
      new.id::text,
      'normal'
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_submission_notify_admin on public.zone_submissions;
create trigger trg_submission_notify_admin
  after insert on public.zone_submissions
  for each row execute function private.trg_notify_submission_admin();

-- Trigger: notify admins on new complaint
create or replace function private.trg_notify_complaint_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_admin uuid;
begin
  for v_admin in select id from public.profiles where role = 'admin' and not is_disabled loop
    perform private.notify_smart(
      v_admin,
      'complaint_new_admin',
      jsonb_build_object('category', new.category::text),
      '/admin/complaints',
      'complaint',
      new.id::text,
      'high'
    );
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_complaint_notify_admin on public.complaints;
create trigger trg_complaint_notify_admin
  after insert on public.complaints
  for each row execute function private.trg_notify_complaint_admin();

-- Trigger: notify drivers who saved the lane + alert admins on high "full" report volume
create or replace function private.trg_notify_report_events()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fav   record;
  v_admin uuid;
  v_name  text;
  v_full  integer;
begin
  select name into v_name from public.parking_zones where id = new.zone_id;

  if new.status in ('available', 'full') then
    for v_fav in
      select user_id from public.favourites
      where zone_id = new.zone_id and user_id <> coalesce(new.reporter_id, '00000000-0000-0000-0000-000000000000'::uuid)
    loop
      perform private.notify_smart(
        v_fav.user_id,
        'saved_lane_status',
        jsonb_build_object('lane', coalesce(v_name, ''), 'status', new.status::text),
        '/lane/' || new.zone_id::text,
        'parking_zone',
        new.zone_id::text,
        'normal'
      );
    end loop;
  end if;

  if new.status = 'full' then
    select count(*) into v_full
    from public.parking_reports
    where zone_id = new.zone_id and status = 'full' and created_at > now() - interval '15 minutes';
    if v_full >= 3 then
      for v_admin in select id from public.profiles where role = 'admin' and not is_disabled loop
        perform private.notify_smart(
          v_admin,
          'high_full_reports',
          jsonb_build_object('lane', coalesce(v_name, ''), 'count', v_full),
          '/lane/' || new.zone_id::text,
          'parking_zone_full',
          new.zone_id::text,
          'high'
        );
      end loop;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_report_notify_events on public.parking_reports;
create trigger trg_report_notify_events
  after insert on public.parking_reports
  for each row execute function private.trg_notify_report_events();

grant execute on function public.send_test_notification() to authenticated;
