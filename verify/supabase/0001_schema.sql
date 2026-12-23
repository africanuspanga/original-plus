-- Original Plus Verify: tables, access rules and the check engine.
--
-- One row in "units" is one physical jar or bottle. The QR on the label only
-- finds that row. The code under the scratch panel is what proves the product.
--
-- Everything lives in its own schema, "originalplus", because the database is
-- shared with another company. This file never touches any other schema. The
-- website signs in as "originalplus_app" (0002), which can open this schema
-- and nothing else.

begin;

create schema originalplus;

-- ---------------------------------------------------------------- tables

-- Its own login list, separate from every other login in this database.
create table originalplus.admins (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique check (email = lower(email)),
  full_name      text,
  password_hash  text not null,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

create table originalplus.sessions (
  token_hash  text primary key,
  admin_id    uuid not null references originalplus.admins(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null
);

create table originalplus.products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  sku         text not null unique,
  size        text,
  image_url   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Photos the owner uploads, already shrunk by the browser to about 100 KB.
create table originalplus.photos (
  id          uuid primary key default gen_random_uuid(),
  mime        text not null check (mime in ('image/jpeg','image/webp','image/png')),
  bytes       bytea not null check (octet_length(bytes) <= 1000000),
  created_at  timestamptz not null default now()
);

create table originalplus.batches (
  id                 uuid primary key default gen_random_uuid(),
  product_id         uuid not null references originalplus.products(id) on delete restrict,
  batch_code         text not null unique,
  planned_quantity   integer not null check (planned_quantity between 1 and 200000),
  generated_quantity integer not null default 0,
  code_length        integer not null default 10 check (code_length between 8 and 14),
  expires_at         date,
  status             text not null default 'DRAFT'
                     check (status in ('DRAFT','READY','ACTIVE','RECALLED')),
  is_demo            boolean not null default false,
  created_by         uuid references originalplus.admins(id) on delete set null,
  created_at         timestamptz not null default now(),
  activated_at       timestamptz
);

create table originalplus.units (
  id                uuid primary key default gen_random_uuid(),
  batch_id          uuid not null references originalplus.batches(id) on delete cascade,
  product_id        uuid not null references originalplus.products(id) on delete restrict,
  -- Label number inside the batch. Printing and activation both follow it, so
  -- "the first 480 labels" means the same thing on paper and in the database.
  position          integer not null,
  serial            text not null unique,
  token             text not null unique,
  code_hmac         text not null unique,
  code_cipher       text not null,
  status            text not null default 'PRINTED'
                    check (status in ('PRINTED','ACTIVE','CANCELLED','RECALLED')),
  check_count       integer not null default 0,
  person_count      integer not null default 0,
  -- Demo labels only: how many people have "already" checked it. Resetting the
  -- demo goes back to this number, so one label can always play the copied one.
  demo_checks       integer not null default 0,
  wrong_code_count  integer not null default 0,
  first_checked_at  timestamptz,
  last_checked_at   timestamptz,
  activated_at      timestamptz,
  created_at        timestamptz not null default now(),
  unique (batch_id, position)
);

-- A phone opened the QR link. This proves nothing about the product, but it is
-- the number the owner wants to see first.
create table originalplus.scans (
  id          bigint generated always as identity primary key,
  unit_id     uuid references originalplus.units(id) on delete cascade,
  product_id  uuid references originalplus.products(id) on delete cascade,
  visitor     text,
  device      text,
  created_at  timestamptz not null default now()
);

-- Somebody entered a code. Every attempt is kept, including the wrong ones.
create table originalplus.checks (
  id            bigint generated always as identity primary key,
  unit_id       uuid references originalplus.units(id) on delete cascade,
  product_id    uuid references originalplus.products(id) on delete cascade,
  channel       text not null check (channel in ('QR','WEB')),
  result        text not null check (result in (
                  'GENUINE','ALREADY_USED','COPIED','WRONG_CODE','UNKNOWN_CODE',
                  'UNKNOWN_LABEL','NOT_ACTIVE','CANCELLED','RECALLED')),
  check_number  integer,
  person        text,
  phone_last4   text,
  region        text,
  place         text,
  created_at    timestamptz not null default now()
);

create table originalplus.alerts (
  id           uuid primary key default gen_random_uuid(),
  unit_id      uuid not null references originalplus.units(id) on delete cascade,
  kind         text not null check (kind in ('COPIED_CODE','GUESSING','NOT_ACTIVE_USE','CANCELLED_USE')),
  severity     text not null check (severity in ('WARNING','HIGH')),
  status       text not null default 'OPEN' check (status in ('OPEN','RESOLVED')),
  detail       text not null,
  event_count  integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (unit_id, kind)
);

create table originalplus.sms_log (
  id           bigint generated always as identity primary key,
  phone_hash   text,
  phone_last4  text,
  body         text,
  status       text not null check (status in ('SENT','FAILED','SKIPPED')),
  response     text,
  created_at   timestamptz not null default now()
);

create table originalplus.audit_log (
  id          bigint generated always as identity primary key,
  admin_email text,
  action      text not null,
  detail      jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table originalplus.rate_limits (
  bucket        text primary key,
  hits          integer not null default 0,
  window_start  timestamptz not null default now()
);

create index on originalplus.units (batch_id, status);
create index on originalplus.units (product_id);
create index on originalplus.scans (created_at desc);
create index on originalplus.scans (unit_id);
create index on originalplus.checks (created_at desc);
create index on originalplus.checks (unit_id, created_at desc);
create index on originalplus.alerts (status, updated_at desc);
create index on originalplus.sms_log (created_at desc);

-- ---------------------------------------------------------------- limiter

create function originalplus.rate_limit(p_bucket text, p_limit integer, p_seconds integer)
returns boolean
language plpgsql set search_path = originalplus, pg_temp
as $$
declare v_hits integer;
begin
  insert into rate_limits as r (bucket, hits, window_start) values (p_bucket, 1, now())
  on conflict (bucket) do update
    set hits = case when r.window_start < now() - make_interval(secs => p_seconds) then 1 else r.hits + 1 end,
        window_start = case when r.window_start < now() - make_interval(secs => p_seconds) then now() else r.window_start end
  returning hits into v_hits;
  return v_hits <= p_limit;
end $$;

-- ---------------------------------------------------------------- alerts

create function originalplus.raise_alert(p_unit uuid, p_kind text, p_severity text, p_detail text, p_count integer)
returns void
language sql set search_path = originalplus, pg_temp
as $$
  insert into alerts as a (unit_id, kind, severity, detail, event_count)
  values (p_unit, p_kind, p_severity, p_detail, p_count)
  on conflict (unit_id, kind) do update
    set severity = excluded.severity, detail = excluded.detail,
        event_count = greatest(excluded.event_count, a.event_count + 1),
        status = 'OPEN', updated_at = now();
$$;

-- ---------------------------------------------------------------- the check
-- One transaction with a row lock on the unit. Twenty phones sending the same
-- copied code at the same moment are counted one after another, so exactly one
-- of them can be first.

create function originalplus.check_code(
  p_code_hmac text, p_token text, p_channel text, p_person text,
  p_phone_last4 text default null, p_region text default null, p_place text default null
) returns jsonb
language plpgsql set search_path = originalplus, pg_temp
as $$
declare
  u units%rowtype;
  b batches%rowtype;
  p products%rowtype;
  v_result text;
  v_people integer;
  v_seen boolean;
  v_count integer;
  v_recent checks%rowtype;
  -- Covers one accident: a request that looked like it failed and was sent again.
  c_retry_window constant interval := interval '10 seconds';
  c_used constant text[] := array['GENUINE','ALREADY_USED','COPIED'];
begin
  if p_token is not null then
    select * into u from units where token = p_token for update;
    if not found then
      insert into checks (channel, result, person, phone_last4, region, place)
      values (p_channel, 'UNKNOWN_LABEL', p_person, p_phone_last4, p_region, left(p_place, 160));
      return jsonb_build_object('result', 'UNKNOWN_LABEL');
    end if;

    select * into p from products where id = u.product_id;

    if u.code_hmac is distinct from p_code_hmac then
      update units set wrong_code_count = wrong_code_count + 1 where id = u.id
        returning wrong_code_count into v_count;
      insert into checks (unit_id, product_id, channel, result, person, phone_last4, region, place)
      values (u.id, u.product_id, p_channel, 'WRONG_CODE', p_person, p_phone_last4, p_region, left(p_place, 160));
      if v_count >= 5 then
        perform raise_alert(u.id, 'GUESSING', case when v_count >= 15 then 'HIGH' else 'WARNING' end,
          v_count || ' wrong codes entered against this label.', v_count);
      end if;
      return jsonb_build_object('result', 'WRONG_CODE', 'product', p.name, 'size', p.size,
                                'image', p.image_url, 'serial', u.serial);
    end if;
  else
    select * into u from units where code_hmac = p_code_hmac for update;
    if not found then
      insert into checks (channel, result, person, phone_last4, region, place)
      values (p_channel, 'UNKNOWN_CODE', p_person, p_phone_last4, p_region, left(p_place, 160));
      return jsonb_build_object('result', 'UNKNOWN_CODE');
    end if;
    select * into p from products where id = u.product_id;
  end if;

  select * into b from batches where id = u.batch_id;

  -- Labels that were pulled, cancelled, or never confirmed onto a product.
  v_result := case
    when u.status = 'RECALLED' or b.status = 'RECALLED' then 'RECALLED'
    when u.status = 'CANCELLED' then 'CANCELLED'
    when u.status = 'PRINTED' then 'NOT_ACTIVE'
  end;

  if v_result is not null then
    insert into checks (unit_id, product_id, channel, result, person, phone_last4, region, place)
    values (u.id, u.product_id, p_channel, v_result, p_person, p_phone_last4, p_region, left(p_place, 160));
    if v_result = 'NOT_ACTIVE' then
      perform raise_alert(u.id, 'NOT_ACTIVE_USE', 'HIGH',
        'Label from batch ' || b.batch_code || ' was checked before the batch was activated.', 1);
    elsif v_result = 'CANCELLED' then
      perform raise_alert(u.id, 'CANCELLED_USE', 'HIGH',
        'A cancelled label from batch ' || b.batch_code || ' was checked by a customer.', 1);
    end if;
    return jsonb_build_object('result', v_result, 'product', p.name, 'size', p.size,
                              'image', p.image_url, 'serial', u.serial);
  end if;

  -- Same person, same unit, moments ago: give the same answer, count nothing.
  select * into v_recent from checks
   where unit_id = u.id and person = p_person and result = any (c_used)
     and created_at > now() - c_retry_window
   order by created_at desc limit 1;

  if found then
    v_result := v_recent.result;
    v_count  := v_recent.check_number;
    v_people := u.person_count;
  else
    select exists (select 1 from checks where unit_id = u.id and person = p_person and result = any (c_used)) into v_seen;
    v_people := u.person_count + case when v_seen then 0 else 1 end;
    v_count := u.check_count + 1;

    v_result := case
      when v_count = 1   then 'GENUINE'
      when v_people >= 3 then 'COPIED'
      else 'ALREADY_USED' end;

    update units
       set check_count = v_count, person_count = v_people,
           first_checked_at = coalesce(first_checked_at, now()), last_checked_at = now()
     where id = u.id returning * into u;

    insert into checks (unit_id, product_id, channel, result, check_number, person, phone_last4, region, place)
    values (u.id, u.product_id, p_channel, v_result, v_count, p_person, p_phone_last4, p_region, left(p_place, 160));

    -- One buyer rechecking a jar is not evidence of anything. Several people
    -- holding the same code, or many checks of it, is.
    if v_people >= 3 or v_count >= 4 then
      perform raise_alert(u.id, 'COPIED_CODE',
        case when v_people >= 5 or v_count >= 8 then 'HIGH' else 'WARNING' end,
        'Checked ' || v_count || ' times by ' || v_people ||
        case when v_people = 1 then ' person.' else ' different people.' end, v_count);
    end if;
  end if;

  return jsonb_build_object(
    'result', v_result, 'product', p.name, 'size', p.size, 'image', p.image_url,
    'serial', u.serial, 'check_number', v_count, 'people', v_people,
    'first_checked_at', u.first_checked_at,
    'expired', coalesce(b.expires_at < (now() at time zone 'Africa/Dar_es_Salaam')::date, false));
end $$;

-- ---------------------------------------------------------------- batches

create function originalplus.activate(p_batch uuid, p_quantity integer)
returns integer
language plpgsql set search_path = originalplus, pg_temp
as $$
declare v_done integer;
begin
  perform 1 from batches where id = p_batch and status <> 'RECALLED' for update;
  if not found then return 0; end if;

  update units set status = 'ACTIVE', activated_at = now()
   where id in (select id from units where batch_id = p_batch and status = 'PRINTED'
                order by position limit greatest(p_quantity, 0));
  get diagnostics v_done = row_count;
  if v_done > 0 then
    update batches set status = 'ACTIVE', activated_at = coalesce(activated_at, now()) where id = p_batch;
  end if;
  return v_done;
end $$;

create function originalplus.cancel_unused(p_batch uuid)
returns integer
language plpgsql set search_path = originalplus, pg_temp
as $$
declare v_done integer;
begin
  update units set status = 'CANCELLED' where batch_id = p_batch and status = 'PRINTED';
  get diagnostics v_done = row_count;
  return v_done;
end $$;

create function originalplus.recall(p_batch uuid)
returns integer
language plpgsql set search_path = originalplus, pg_temp
as $$
declare v_done integer;
begin
  update batches set status = 'RECALLED' where id = p_batch;
  update units set status = 'RECALLED' where batch_id = p_batch and status in ('ACTIVE','PRINTED');
  get diagnostics v_done = row_count;
  return v_done;
end $$;

-- Puts demonstration labels back to how they were printed. Refuses any batch
-- that is not marked as a demonstration.
create function originalplus.reset_demo(p_batch uuid)
returns integer
language plpgsql set search_path = originalplus, pg_temp
as $$
declare v_done integer;
begin
  if not exists (select 1 from batches where id = p_batch and is_demo) then
    raise exception 'Only a demo batch can be reset';
  end if;
  -- Labels first, the same order as check_code, so a reset and a check never wait for each other
  perform 1 from units where batch_id = p_batch order by id for update;
  delete from checks where unit_id in (select id from units where batch_id = p_batch);
  delete from scans  where unit_id in (select id from units where batch_id = p_batch);
  delete from alerts where unit_id in (select id from units where batch_id = p_batch);
  update units set check_count = demo_checks, person_count = demo_checks, wrong_code_count = 0,
                   first_checked_at = case when demo_checks > 0 then activated_at end, last_checked_at = null
   where batch_id = p_batch;
  get diagnostics v_done = row_count;
  return v_done;
end $$;

-- ---------------------------------------------------------------- reporting
-- Days and months follow the clock in Dar es Salaam, not UTC.

create function originalplus.totals(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql stable set search_path = originalplus, pg_temp
as $$
  select jsonb_build_object(
    'scans',   (select count(*) from scans where created_at >= p_from and created_at < p_to),
    'visitors',(select count(distinct visitor) from scans where created_at >= p_from and created_at < p_to),
    'sms',     (select count(*) from sms_log where status = 'SENT' and created_at >= p_from and created_at < p_to),
    'checks',  count(*),
    'genuine', count(*) filter (where result = 'GENUINE'),
    'warning', count(*) filter (where result in ('ALREADY_USED','COPIED','NOT_ACTIVE','RECALLED')),
    'invalid', count(*) filter (where result in ('WRONG_CODE','UNKNOWN_CODE','UNKNOWN_LABEL','CANCELLED')))
  from checks where created_at >= p_from and created_at < p_to;
$$;

create function originalplus.series(p_from timestamptz, p_to timestamptz, p_bucket text)
returns jsonb
language sql stable set search_path = originalplus, pg_temp
as $$
  with slots as (
    select g as slot from generate_series(
      date_trunc(p_bucket, p_from at time zone 'Africa/Dar_es_Salaam'),
      (p_to at time zone 'Africa/Dar_es_Salaam') - interval '1 second',
      ('1 ' || p_bucket)::interval) g
  ), s as (
    select date_trunc(p_bucket, created_at at time zone 'Africa/Dar_es_Salaam') slot, count(*) n
      from scans where created_at >= p_from and created_at < p_to group by 1
  ), c as (
    select date_trunc(p_bucket, created_at at time zone 'Africa/Dar_es_Salaam') slot, count(*) n
      from checks where created_at >= p_from and created_at < p_to group by 1
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'date', to_char(slots.slot, 'YYYY-MM-DD'), 'scans', coalesce(s.n, 0), 'checks', coalesce(c.n, 0))
           order by slots.slot), '[]'::jsonb)
    from slots left join s using (slot) left join c using (slot);
$$;

create function originalplus.by_product(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql stable set search_path = originalplus, pg_temp
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.scans desc, x.checks desc, x.name), '[]'::jsonb) from (
    select p.id, p.name, p.size, p.image_url as image,
      (select count(*) from scans s where s.product_id = p.id and s.created_at >= p_from and s.created_at < p_to) as scans,
      (select count(*) from checks c where c.product_id = p.id and c.created_at >= p_from and c.created_at < p_to) as checks,
      (select count(*) from checks c where c.product_id = p.id and c.result <> 'GENUINE'
         and c.created_at >= p_from and c.created_at < p_to) as flagged
    from products p where p.is_active
  ) x;
$$;

create function originalplus.by_region(p_from timestamptz, p_to timestamptz)
returns jsonb
language sql stable set search_path = originalplus, pg_temp
as $$
  select coalesce(jsonb_agg(to_jsonb(x) order by x.checks desc, x.region), '[]'::jsonb) from (
    select region, count(*) as checks, count(*) filter (where result <> 'GENUINE') as flagged
      from checks where region is not null and created_at >= p_from and created_at < p_to
     group by region order by 2 desc limit 8
  ) x;
$$;

commit;
