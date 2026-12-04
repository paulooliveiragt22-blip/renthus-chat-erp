-- Contato do chat: guarda também as medidas e o total do orçamento calculado na sessão.

alter table public.site_chat_sessions
  add column if not exists contact_width_mm integer,
  add column if not exists contact_height_mm integer,
  add column if not exists contact_amount_cents integer;

alter table public.site_chat_sessions
  drop constraint if exists site_chat_sessions_contact_width_mm_chk;
alter table public.site_chat_sessions
  add constraint site_chat_sessions_contact_width_mm_chk check (
    contact_width_mm is null or contact_width_mm between 1 and 1000000
  );

alter table public.site_chat_sessions
  drop constraint if exists site_chat_sessions_contact_height_mm_chk;
alter table public.site_chat_sessions
  add constraint site_chat_sessions_contact_height_mm_chk check (
    contact_height_mm is null or contact_height_mm between 1 and 1000000
  );

alter table public.site_chat_sessions
  drop constraint if exists site_chat_sessions_contact_amount_cents_chk;
alter table public.site_chat_sessions
  add constraint site_chat_sessions_contact_amount_cents_chk check (
    contact_amount_cents is null or contact_amount_cents between 1 and 100000000
  );

create or replace function public.rpc_site_chat_save_contact(
  p_company_id uuid,
  p_session_id uuid,
  p_name text,
  p_phone text,
  p_interest text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_name text;
  v_phone text;
  v_interest text;
  v_id uuid;
  v_width integer;
  v_height integer;
  v_amount integer;
  v_quote_name text;
  v_first_user text;
begin
  v_name := btrim(coalesce(p_name, ''));
  v_phone := btrim(coalesce(p_phone, ''));
  v_interest := left(btrim(coalesce(p_interest, '')), 80);
  if char_length(v_name) not between 2 and 80
     or v_phone !~ '^\+55[0-9]{10,11}$'
     or char_length(v_interest) < 1 then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;

  select q.width_mm, q.height_mm, q.amount_cents, left(btrim(o.name), 80)
    into v_width, v_height, v_amount, v_quote_name
  from public.service_quotes q
  join public.service_offerings o
    on o.id = q.offering_id
   and o.company_id = q.company_id
  where q.company_id = p_company_id
    and q.idempotency_key like ('mq:' || p_session_id::text || ':%')
  order by q.created_at desc
  limit 1;

  if v_quote_name is not null then
    v_interest := v_quote_name;
  elsif v_interest = 'Suporte' then
    select left(btrim(m.body), 80)
      into v_first_user
    from public.site_chat_messages m
    where m.session_id = p_session_id
      and m.company_id = p_company_id
      and m.role = 'user'
      and char_length(btrim(m.body)) between 2 and 500
    order by m.created_at asc
    limit 1;
    if v_first_user is not null then
      v_interest := v_first_user;
    end if;
  end if;

  update public.site_chat_sessions
    set contact_name = v_name,
        contact_phone = v_phone,
        contact_interest = v_interest,
        contact_width_mm = v_width,
        contact_height_mm = v_height,
        contact_amount_cents = v_amount,
        contact_at = now()
    where id = p_session_id
      and company_id = p_company_id
      and expires_at > now()
    returning id into v_id;

  if v_id is null then
    return jsonb_build_object('ok', false, 'code', 'cross_tenant');
  end if;
  return jsonb_build_object('ok', true, 'code', 'ok');
end;
$$;

revoke all on function public.rpc_site_chat_save_contact(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_site_chat_save_contact(uuid, uuid, text, text, text) to service_role;

with latest as (
  select distinct on (s.id)
    s.id as session_id,
    q.width_mm,
    q.height_mm,
    q.amount_cents,
    left(btrim(o.name), 80) as offering_name
  from public.site_chat_sessions s
  join public.service_quotes q
    on q.company_id = s.company_id
   and q.idempotency_key like ('mq:' || s.id::text || ':%')
  join public.service_offerings o
    on o.id = q.offering_id
   and o.company_id = q.company_id
  where s.contact_phone is not null
    and s.contact_width_mm is null
  order by s.id, q.created_at desc
)
update public.site_chat_sessions s
set contact_width_mm = latest.width_mm,
    contact_height_mm = latest.height_mm,
    contact_amount_cents = latest.amount_cents,
    contact_interest = case
      when s.contact_interest is null or s.contact_interest = 'Suporte' then latest.offering_name
      else s.contact_interest
    end
from latest
where s.id = latest.session_id;

with first_user as (
  select distinct on (m.session_id)
    m.session_id,
    left(btrim(m.body), 80) as body
  from public.site_chat_messages m
  join public.site_chat_sessions s on s.id = m.session_id
  where s.contact_interest = 'Suporte'
    and m.role = 'user'
    and char_length(btrim(m.body)) between 2 and 500
  order by m.session_id, m.created_at asc
)
update public.site_chat_sessions s
set contact_interest = first_user.body
from first_user
where s.id = first_user.session_id
  and s.contact_interest = 'Suporte';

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
    'width_mm', s.contact_width_mm,
    'height_mm', s.contact_height_mm,
    'amount_cents', s.contact_amount_cents,
    'at', s.contact_at
  ) order by s.contact_at desc), '[]'::jsonb)
  into v_contacts
  from (
    select contact_name, contact_phone, contact_interest,
           contact_width_mm, contact_height_mm, contact_amount_cents, contact_at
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
