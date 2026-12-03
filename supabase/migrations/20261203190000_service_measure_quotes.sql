-- Orçamento por medida. O painel grava o preço do m². A função calcula o total.
-- O modelo não envia centavos. PDF fica awaiting_template até o modelo da empresa.

alter table public.service_profiles
  add column if not exists measure_quotes_enabled boolean not null default false;

create or replace function public.fn_service_quote_amount_cents(
  p_width_mm integer,
  p_height_mm integer,
  p_unit_price_cents integer
) returns integer
language sql
immutable
parallel safe
set search_path = public, pg_temp
as $$
  select case
    when p_width_mm is null or p_height_mm is null or p_unit_price_cents is null then null
    when p_width_mm < 1 or p_height_mm < 1 or p_unit_price_cents < 1 then null
    when p_width_mm > 100000 or p_height_mm > 100000 or p_unit_price_cents > 100000000 then null
    when round((p_width_mm::numeric * p_height_mm::numeric * p_unit_price_cents::numeric) / 1000000) > 2000000000 then null
    else round((p_width_mm::numeric * p_height_mm::numeric * p_unit_price_cents::numeric) / 1000000)::integer
  end;
$$;

revoke all on function public.fn_service_quote_amount_cents(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.fn_service_quote_amount_cents(integer, integer, integer) to service_role;

create table if not exists public.service_quote_rates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  unit text not null,
  price_cents integer,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_quote_rates_name_len check (char_length(btrim(name)) between 1 and 80),
  constraint service_quote_rates_unit_check check (unit in ('m2', 'human')),
  constraint service_quote_rates_price_check check (
    (unit = 'human' and price_cents is null)
    or (unit = 'm2' and (price_cents is null or (price_cents > 0 and price_cents <= 100000000)))
  )
);

create unique index if not exists service_quote_rates_company_name_uq
  on public.service_quote_rates (company_id, lower(btrim(name)));

create index if not exists service_quote_rates_company_idx
  on public.service_quote_rates (company_id);

alter table public.service_quote_rates enable row level security;
alter table public.service_quote_rates force row level security;
revoke all on table public.service_quote_rates from anon, authenticated;
drop policy if exists rls_service_quote_rates_service_role_only on public.service_quote_rates;
create policy rls_service_quote_rates_service_role_only on public.service_quote_rates
  as permissive for all to public
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create table if not exists public.service_quotes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  rate_id uuid not null references public.service_quote_rates (id),
  width_mm integer not null,
  height_mm integer not null,
  unit_price_cents integer not null,
  amount_cents integer not null,
  pdf_status text not null default 'awaiting_template',
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  constraint service_quotes_mm_check check (
    width_mm between 1 and 100000 and height_mm between 1 and 100000
  ),
  constraint service_quotes_amount_check check (
    amount_cents = public.fn_service_quote_amount_cents(width_mm, height_mm, unit_price_cents)
  ),
  constraint service_quotes_pdf_status_check check (pdf_status in ('awaiting_template', 'ready')),
  constraint service_quotes_key_len check (char_length(idempotency_key) between 8 and 200)
);

create unique index if not exists service_quotes_company_key_uq
  on public.service_quotes (company_id, idempotency_key);

create index if not exists service_quotes_company_idx
  on public.service_quotes (company_id, created_at desc);

alter table public.service_quotes enable row level security;
alter table public.service_quotes force row level security;
revoke all on table public.service_quotes from anon, authenticated;
drop policy if exists rls_service_quotes_service_role_only on public.service_quotes;
create policy rls_service_quotes_service_role_only on public.service_quotes
  as permissive for all to public
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create or replace function public.rpc_service_list_quote_rates(
  p_company_id uuid,
  p_active_only boolean
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service', 'rows', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id,
        'name', r.name,
        'unit', r.unit,
        'price_cents', r.price_cents,
        'active', r.active
      ) order by r.name)
      from public.service_quote_rates r
      where r.company_id = p_company_id
        and (p_active_only is not true or r.active)
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.rpc_service_upsert_quote_rate(
  p_company_id uuid,
  p_rate_id uuid,
  p_name text,
  p_unit text,
  p_price_cents integer,
  p_active boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_name text;
  v_unit text;
  v_price integer;
  v_id uuid;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  v_name := left(btrim(coalesce(p_name, '')), 80);
  if char_length(v_name) < 1 then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  if p_unit not in ('m2', 'human') then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  v_unit := p_unit;
  v_price := case when v_unit = 'human' then null else p_price_cents end;
  if v_unit = 'm2' and v_price is not null and (v_price < 1 or v_price > 100000000) then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;

  if p_rate_id is null then
    insert into public.service_quote_rates (company_id, name, unit, price_cents, active)
    values (p_company_id, v_name, v_unit, v_price, coalesce(p_active, true))
    returning id into v_id;
  else
    update public.service_quote_rates
      set name = v_name,
          unit = v_unit,
          price_cents = v_price,
          active = coalesce(p_active, active),
          updated_at = now()
      where id = p_rate_id
        and company_id = p_company_id
      returning id into v_id;
    if v_id is null then
      return jsonb_build_object('ok', false, 'code', 'cross_tenant');
    end if;
  end if;
  return jsonb_build_object('ok', true, 'code', 'ok', 'rate_id', v_id);
exception
  when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'name_taken');
end;
$$;

create or replace function public.rpc_service_delete_quote_rate(
  p_company_id uuid,
  p_rate_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_id uuid;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  if exists (
    select 1 from public.service_quotes q
    where q.rate_id = p_rate_id and q.company_id = p_company_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'rate_in_use');
  end if;
  delete from public.service_quote_rates
  where id = p_rate_id and company_id = p_company_id
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('ok', false, 'code', 'cross_tenant');
  end if;
  return jsonb_build_object('ok', true, 'code', 'ok', 'rate_id', v_id);
end;
$$;

create or replace function public.rpc_service_set_measure_quotes(
  p_company_id uuid,
  p_enabled boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  update public.service_profiles
    set measure_quotes_enabled = coalesce(p_enabled, false),
        updated_at = now()
    where company_id = p_company_id;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  return jsonb_build_object('ok', true, 'code', 'ok');
end;
$$;

create or replace function public.rpc_service_price_quote(
  p_company_id uuid,
  p_rate_id uuid,
  p_width_mm integer,
  p_height_mm integer,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_on boolean;
  v_rate public.service_quote_rates%rowtype;
  v_amount integer;
  v_key text;
  v_row public.service_quotes%rowtype;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  select p.measure_quotes_enabled into v_on
    from public.service_profiles p
    where p.company_id = p_company_id;
  if v_on is not true then
    return jsonb_build_object('ok', false, 'code', 'flag_off');
  end if;
  v_key := btrim(coalesce(p_idempotency_key, ''));
  if char_length(v_key) < 8 or char_length(v_key) > 200 then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  select * into v_rate
    from public.service_quote_rates r
    where r.id = p_rate_id
      and r.company_id = p_company_id
      and r.active;
  if v_rate.id is null then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  if v_rate.unit = 'human' then
    return jsonb_build_object('ok', false, 'code', 'human_only');
  end if;
  if v_rate.price_cents is null then
    return jsonb_build_object('ok', false, 'code', 'no_rate');
  end if;
  v_amount := public.fn_service_quote_amount_cents(p_width_mm, p_height_mm, v_rate.price_cents);
  if v_amount is null then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;

  insert into public.service_quotes (
    company_id, rate_id, width_mm, height_mm, unit_price_cents, amount_cents, idempotency_key
  )
  values (
    p_company_id, v_rate.id, p_width_mm, p_height_mm, v_rate.price_cents, v_amount, v_key
  )
  on conflict (company_id, idempotency_key) do nothing;

  select * into v_row
    from public.service_quotes q
    where q.company_id = p_company_id
      and q.idempotency_key = v_key;
  if v_row.id is null then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'name', v_rate.name,
    'width_mm', v_row.width_mm,
    'height_mm', v_row.height_mm,
    'unit_price_cents', v_row.unit_price_cents,
    'amount_cents', v_row.amount_cents,
    'pdf_status', v_row.pdf_status
  );
end;
$$;

create or replace function public.rpc_service_load_profile(p_company_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_profile public.service_profiles%rowtype;
  v_tz text;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;

  select * into v_profile from public.service_profiles p where p.company_id = p_company_id;
  if v_profile.company_id is null then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;

  select c.time_zone into v_tz from public.fn_service_company_clock(p_company_id) c;

  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'preset', v_profile.service_preset,
    'context_text', v_profile.context_text,
    'agenda_enabled', v_profile.agenda_enabled,
    'cases_enabled', v_profile.cases_enabled,
    'whatsapp_cancel_enabled', v_profile.whatsapp_cancel_enabled,
    'whatsapp_reschedule_enabled', v_profile.whatsapp_reschedule_enabled,
    'measure_quotes_enabled', v_profile.measure_quotes_enabled,
    'time_zone', coalesce(v_tz, 'America/Cuiaba'),
    'labels', jsonb_build_object(
      'aberto', coalesce((select l.label from public.service_case_stage_labels l where l.company_id = p_company_id and l.stage_key = 'aberto'), 'Aberto'),
      'em_andamento', coalesce((select l.label from public.service_case_stage_labels l where l.company_id = p_company_id and l.stage_key = 'em_andamento'), 'Em andamento'),
      'concluido', coalesce((select l.label from public.service_case_stage_labels l where l.company_id = p_company_id and l.stage_key = 'concluido'), 'Concluído'),
      'perdido', coalesce((select l.label from public.service_case_stage_labels l where l.company_id = p_company_id and l.stage_key = 'perdido'), 'Perdido')
    )
  );
end;
$$;

create or replace function public.rpc_service_admin_snapshot(p_company_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_profile public.service_profiles%rowtype;
  v_contacts jsonb;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is null then
    return jsonb_build_object('ok', false, 'code', 'cross_tenant');
  end if;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', true, 'code', 'ok', 'attendance_mode', 'delivery');
  end if;

  select * into v_profile from public.service_profiles p where p.company_id = p_company_id;
  if v_profile.company_id is null then
    return jsonb_build_object('ok', true, 'code', 'ok', 'attendance_mode', 'service', 'profile', null, 'site_contacts', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
    'name', s.contact_name,
    'phone', s.contact_phone,
    'interest', s.contact_interest,
    'at', s.contact_at
  ) order by s.contact_at desc), '[]'::jsonb)
  into v_contacts
  from (
    select contact_name, contact_phone, contact_interest, contact_at
    from public.site_chat_sessions
    where company_id = p_company_id
      and contact_phone is not null
    order by contact_at desc
    limit 20
  ) s;

  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'attendance_mode', 'service',
    'site_contacts', v_contacts,
    'profile', jsonb_build_object(
      'preset', v_profile.service_preset,
      'context_text', v_profile.context_text,
      'agenda_enabled', v_profile.agenda_enabled,
      'cases_enabled', v_profile.cases_enabled,
      'whatsapp_cancel_enabled', v_profile.whatsapp_cancel_enabled,
      'whatsapp_reschedule_enabled', v_profile.whatsapp_reschedule_enabled,
      'measure_quotes_enabled', v_profile.measure_quotes_enabled,
      'site_chat_key', v_profile.site_chat_key,
      'site_chat_replies', to_jsonb(v_profile.site_chat_replies)
    )
  );
end;
$$;

revoke all on function public.rpc_service_list_quote_rates(uuid, boolean) from public, anon, authenticated;
revoke all on function public.rpc_service_upsert_quote_rate(uuid, uuid, text, text, integer, boolean) from public, anon, authenticated;
revoke all on function public.rpc_service_delete_quote_rate(uuid, uuid) from public, anon, authenticated;
revoke all on function public.rpc_service_set_measure_quotes(uuid, boolean) from public, anon, authenticated;
revoke all on function public.rpc_service_price_quote(uuid, uuid, integer, integer, text) from public, anon, authenticated;

grant execute on function public.rpc_service_list_quote_rates(uuid, boolean) to service_role;
grant execute on function public.rpc_service_upsert_quote_rate(uuid, uuid, text, text, integer, boolean) to service_role;
grant execute on function public.rpc_service_delete_quote_rate(uuid, uuid) to service_role;
grant execute on function public.rpc_service_set_measure_quotes(uuid, boolean) to service_role;
grant execute on function public.rpc_service_price_quote(uuid, uuid, integer, integer, text) to service_role;
