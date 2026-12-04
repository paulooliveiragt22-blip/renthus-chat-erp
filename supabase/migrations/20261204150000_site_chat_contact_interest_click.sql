-- Interesse do contato = clique ou fala do visitante (não o nome de catálogo da oferta).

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
  v_intent text;
begin
  v_name := btrim(coalesce(p_name, ''));
  v_phone := btrim(coalesce(p_phone, ''));
  v_interest := left(btrim(coalesce(p_interest, '')), 80);
  if char_length(v_name) not between 2 and 80
     or v_phone !~ '^\+55[0-9]{10,11}$'
     or char_length(v_interest) < 1 then
    return jsonb_build_object('ok', false, 'code', 'offering_invalid');
  end if;

  select q.width_mm, q.height_mm, q.amount_cents
    into v_width, v_height, v_amount
  from public.service_quotes q
  where q.company_id = p_company_id
    and q.idempotency_key like ('mq:' || p_session_id::text || ':%')
  order by q.created_at desc
  limit 1;

  select left(btrim(m.body), 80)
    into v_intent
  from public.site_chat_messages m
  where m.session_id = p_session_id
    and m.company_id = p_company_id
    and m.role = 'user'
    and char_length(btrim(m.body)) between 2 and 500
    and lower(regexp_replace(btrim(m.body), '\s+', ' ', 'g')) not in (
      'sim', 's', 'nao', 'não', 'n', 'tenho', 'ja tenho', 'já tenho',
      'medidas', 'medida', 'projeto'
    )
    and btrim(m.body) !~* '^\d'
    and btrim(m.body) !~ ('\+55[0-9]{10,11}')
  order by m.created_at asc
  limit 1;

  if v_intent is not null then
    v_interest := v_intent;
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

with intent as (
  select distinct on (m.session_id)
    m.session_id,
    left(btrim(m.body), 80) as body
  from public.site_chat_messages m
  join public.site_chat_sessions s on s.id = m.session_id
  where s.contact_phone is not null
    and m.role = 'user'
    and char_length(btrim(m.body)) between 2 and 500
    and lower(regexp_replace(btrim(m.body), '\s+', ' ', 'g')) not in (
      'sim', 's', 'nao', 'não', 'n', 'tenho', 'ja tenho', 'já tenho',
      'medidas', 'medida', 'projeto'
    )
    and btrim(m.body) !~* '^\d'
    and btrim(m.body) !~ ('\+55[0-9]{10,11}')
  order by m.session_id, m.created_at asc
)
update public.site_chat_sessions s
set contact_interest = intent.body
from intent
where s.id = intent.session_id
  and s.contact_phone is not null
  and (
    s.contact_interest is null
    or s.contact_interest = 'Suporte'
    or s.contact_interest ~ '^[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9 /-]{3,}$'
  );
