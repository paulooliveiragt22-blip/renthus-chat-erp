-- A medida mora na oferta. kind distingue produto e serviço.
-- quote_mode none é preço fechado; m2 calcula o retângulo; human fica com a equipe.

alter table public.service_offerings
  add column if not exists kind text not null default 'servico',
  add column if not exists quote_mode text not null default 'none';

alter table public.service_offerings
  drop constraint if exists service_offerings_kind_check;
alter table public.service_offerings
  add constraint service_offerings_kind_check check (kind in ('produto', 'servico'));

alter table public.service_offerings
  drop constraint if exists service_offerings_quote_mode_check;
alter table public.service_offerings
  add constraint service_offerings_quote_mode_check check (quote_mode in ('none', 'm2', 'human'));

alter table public.service_offerings
  drop constraint if exists service_offerings_price_check;
alter table public.service_offerings
  add constraint service_offerings_price_check check (
    (quote_mode = 'none' and (price_cents is null or (price_cents >= 0 and price_cents <= 100000000)))
    or (quote_mode = 'm2' and price_cents > 0 and price_cents <= 100000000)
    or (quote_mode = 'human' and price_cents is null)
  );

alter table public.service_quotes
  drop constraint if exists service_quotes_rate_id_fkey;

insert into public.service_offerings (
  id, company_id, name, price_cents, active, kind, quote_mode
)
select
  r.id,
  r.company_id,
  r.name,
  case when r.unit = 'm2' and r.price_cents is not null then r.price_cents else null end,
  r.active,
  'produto',
  case when r.unit = 'm2' and r.price_cents is not null then 'm2' else 'human' end
from public.service_quote_rates r
where not exists (
  select 1 from public.service_offerings o where o.id = r.id
);

alter table public.service_quotes
  rename column rate_id to offering_id;

alter table public.service_quotes
  drop constraint if exists service_quotes_offering_id_fkey;
alter table public.service_quotes
  add constraint service_quotes_offering_id_fkey
  foreign key (offering_id) references public.service_offerings (id);

drop function if exists public.rpc_service_list_quote_rates(uuid, boolean);
drop function if exists public.rpc_service_upsert_quote_rate(uuid, uuid, text, text, integer, boolean);
drop function if exists public.rpc_service_delete_quote_rate(uuid, uuid);
drop function if exists public.rpc_service_set_measure_quotes(uuid, boolean);
drop function if exists public.rpc_service_price_quote(uuid, uuid, integer, integer, text);

drop table if exists public.service_quote_rates;

alter table public.service_profiles
  drop column if exists measure_quotes_enabled;

create or replace function public.rpc_service_list_offerings(p_company_id uuid)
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
        'id', o.id,
        'name', o.name,
        'description', o.description,
        'duration_min', o.duration_min,
        'price_cents', o.price_cents,
        'link_url', o.link_url,
        'link_label', o.link_label,
        'kind', o.kind,
        'quote_mode', o.quote_mode
      ) order by o.name)
      from public.service_offerings o
      where o.company_id = p_company_id
        and o.active
    ), '[]'::jsonb)
  );
end;
$$;

drop function if exists public.rpc_service_upsert_offering(uuid, uuid, text, text, integer, integer, boolean, text, text);

create or replace function public.rpc_service_upsert_offering(
  p_company_id uuid,
  p_offering_id uuid,
  p_name text,
  p_description text,
  p_duration_min integer,
  p_price_cents integer,
  p_active boolean,
  p_link_url text,
  p_link_label text,
  p_kind text,
  p_quote_mode text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
  v_name text;
  v_id uuid;
  v_link text;
  v_label text;
  v_kind text;
  v_mode_quote text;
  v_price integer;
  v_duration integer;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  v_name := left(btrim(coalesce(p_name, '')), 80);
  if char_length(v_name) < 1 then
    return jsonb_build_object('ok', false, 'code', 'invalid_title');
  end if;
  if p_description is not null and char_length(p_description) > 500 then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;
  v_kind := coalesce(p_kind, 'servico');
  v_mode_quote := coalesce(p_quote_mode, 'none');
  if v_kind not in ('produto', 'servico') or v_mode_quote not in ('none', 'm2', 'human') then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;
  v_price := p_price_cents;
  v_duration := p_duration_min;
  if v_mode_quote = 'human' then
    v_price := null;
    v_duration := null;
  elsif v_mode_quote = 'm2' then
    v_duration := null;
    if v_price is null or v_price < 1 or v_price > 100000000 then
      return jsonb_build_object('ok', false, 'code', 'offering_invalid');
    end if;
  elsif v_price is not null and (v_price < 0 or v_price > 100000000) then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;
  if v_duration is not null and v_duration not between 15 and 240 then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;

  v_link := nullif(btrim(coalesce(p_link_url, '')), '');
  if v_link is not null and (char_length(v_link) > 500 or v_link !~ '^https://[^[:space:]]+$') then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;
  v_label := nullif(btrim(coalesce(p_link_label, '')), '');
  if v_link is null then
    v_label := null;
  elsif v_label is null or v_label not in ('Ver oferta', 'Ver plano', 'Ver serviço') then
    v_label := 'Ver oferta';
  end if;

  if p_offering_id is null then
    insert into public.service_offerings (
      company_id, name, description, duration_min, price_cents, active, link_url, link_label, kind, quote_mode
    )
    values (
      p_company_id, v_name, nullif(p_description, ''), v_duration, v_price, coalesce(p_active, true), v_link, v_label, v_kind, v_mode_quote
    )
    returning id into v_id;
  else
    update public.service_offerings
      set name = v_name,
          description = nullif(p_description, ''),
          duration_min = v_duration,
          price_cents = v_price,
          active = coalesce(p_active, active),
          link_url = v_link,
          link_label = v_label,
          kind = v_kind,
          quote_mode = v_mode_quote,
          updated_at = now()
      where id = p_offering_id
        and company_id = p_company_id
      returning id into v_id;
    if v_id is null then
      return jsonb_build_object('ok', false, 'code', 'cross_tenant');
    end if;
  end if;

  return jsonb_build_object('ok', true, 'code', 'ok', 'offering_id', v_id);
end;
$$;

revoke all on function public.rpc_service_upsert_offering(uuid, uuid, text, text, integer, integer, boolean, text, text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_service_upsert_offering(uuid, uuid, text, text, integer, integer, boolean, text, text, text, text) to service_role;

create or replace function public.rpc_service_price_quote(
  p_company_id uuid,
  p_offering_id uuid,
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
  v_offer public.service_offerings%rowtype;
  v_amount integer;
  v_key text;
  v_row public.service_quotes%rowtype;
begin
  select c.attendance_mode into v_mode from public.companies c where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;
  v_key := btrim(coalesce(p_idempotency_key, ''));
  if char_length(v_key) < 8 or char_length(v_key) > 200 then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  select * into v_offer
    from public.service_offerings o
    where o.id = p_offering_id
      and o.company_id = p_company_id
      and o.active;
  if v_offer.id is null then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;
  if v_offer.quote_mode = 'none' then
    return jsonb_build_object('ok', false, 'code', 'flag_off');
  end if;
  if v_offer.quote_mode = 'human' then
    return jsonb_build_object('ok', false, 'code', 'human_only');
  end if;
  if v_offer.price_cents is null then
    return jsonb_build_object('ok', false, 'code', 'no_rate');
  end if;
  v_amount := public.fn_service_quote_amount_cents(p_width_mm, p_height_mm, v_offer.price_cents);
  if v_amount is null then
    return jsonb_build_object('ok', false, 'code', 'rate_invalid');
  end if;

  insert into public.service_quotes (
    company_id, offering_id, width_mm, height_mm, unit_price_cents, amount_cents, idempotency_key
  )
  values (
    p_company_id, v_offer.id, p_width_mm, p_height_mm, v_offer.price_cents, v_amount, v_key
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
    'name', v_offer.name,
    'width_mm', v_row.width_mm,
    'height_mm', v_row.height_mm,
    'unit_price_cents', v_row.unit_price_cents,
    'amount_cents', v_row.amount_cents,
    'pdf_status', v_row.pdf_status
  );
end;
$$;

revoke all on function public.rpc_service_price_quote(uuid, uuid, integer, integer, text) from public, anon, authenticated;
grant execute on function public.rpc_service_price_quote(uuid, uuid, integer, integer, text) to service_role;

create or replace function public.rpc_service_delete_offering(
  p_company_id uuid,
  p_offering_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_mode text;
begin
  select c.attendance_mode into v_mode
  from public.companies c
  where c.id = p_company_id;
  if v_mode is distinct from 'service' then
    return jsonb_build_object('ok', false, 'code', 'not_service');
  end if;

  if not exists (
    select 1
    from public.service_offerings o
    where o.id = p_offering_id
      and o.company_id = p_company_id
  ) then
    return jsonb_build_object('ok', false, 'code', 'cross_tenant');
  end if;

  if exists (
    select 1
    from public.service_appointments a
    where a.offering_id = p_offering_id
      and a.company_id = p_company_id
  ) or exists (
    select 1
    from public.service_quotes q
    where q.offering_id = p_offering_id
      and q.company_id = p_company_id
  ) then
    update public.service_slot_offers s
      set superseded_at = now()
      where s.offering_id = p_offering_id
        and s.company_id = p_company_id
        and s.consumed_at is null
        and s.superseded_at is null;

    update public.service_offerings o
      set active = false,
          updated_at = now()
      where o.id = p_offering_id
        and o.company_id = p_company_id;

    return jsonb_build_object('ok', true, 'code', 'deactivated');
  end if;

  delete from public.service_offerings
  where id = p_offering_id
    and company_id = p_company_id;

  return jsonb_build_object('ok', true, 'code', 'ok');
end;
$$;

revoke all on function public.rpc_service_delete_offering(uuid, uuid) from public, anon, authenticated;
grant execute on function public.rpc_service_delete_offering(uuid, uuid) to service_role;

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
  v_measure boolean;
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
  select exists (
    select 1
    from public.service_offerings o
    where o.company_id = p_company_id
      and o.active
      and o.quote_mode in ('m2', 'human')
  ) into v_measure;

  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'preset', v_profile.service_preset,
    'context_text', v_profile.context_text,
    'agenda_enabled', v_profile.agenda_enabled,
    'cases_enabled', v_profile.cases_enabled,
    'whatsapp_cancel_enabled', v_profile.whatsapp_cancel_enabled,
    'whatsapp_reschedule_enabled', v_profile.whatsapp_reschedule_enabled,
    'measure_quotes_enabled', v_measure,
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
  v_measure boolean;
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

  select exists (
    select 1
    from public.service_offerings o
    where o.company_id = p_company_id
      and o.active
      and o.quote_mode in ('m2', 'human')
  ) into v_measure;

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
      'measure_quotes_enabled', v_measure,
      'site_chat_key', v_profile.site_chat_key,
      'site_chat_replies', to_jsonb(v_profile.site_chat_replies)
    )
  );
end;
$$;
