create or replace function public.rpc_site_chat_public(p_key uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_company uuid;
  v_name text;
  v_phone text;
  v_replies text[];
begin
  select c.id, c.name, c.whatsapp_phone, p.site_chat_replies
    into v_company, v_name, v_phone, v_replies
    from public.service_profiles p
    join public.companies c on c.id = p.company_id
   where p.site_chat_key = p_key
     and c.attendance_mode = 'service';
  if v_company is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'company_id', v_company,
    'company_name', coalesce(v_name, ''),
    'whatsapp_phone', v_phone,
    'replies', to_jsonb(v_replies)
  );
end;
$$;

create or replace function public.rpc_site_chat_public_company(p_company_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
declare
  v_key uuid;
  v_name text;
  v_phone text;
  v_replies text[];
begin
  select p.site_chat_key, c.name, c.whatsapp_phone, p.site_chat_replies
    into v_key, v_name, v_phone, v_replies
    from public.service_profiles p
    join public.companies c on c.id = p.company_id
   where p.company_id = p_company_id
     and c.attendance_mode = 'service';
  if v_key is null then
    return jsonb_build_object('ok', false, 'code', 'not_found');
  end if;
  return jsonb_build_object(
    'ok', true,
    'code', 'ok',
    'company_id', p_company_id,
    'company_name', coalesce(v_name, ''),
    'site_chat_key', v_key,
    'whatsapp_phone', v_phone,
    'replies', to_jsonb(v_replies)
  );
end;
$$;

revoke all on function public.rpc_site_chat_public(uuid) from public, anon, authenticated;
revoke all on function public.rpc_site_chat_public_company(uuid) from public, anon, authenticated;
grant execute on function public.rpc_site_chat_public(uuid) to service_role;
grant execute on function public.rpc_site_chat_public_company(uuid) to service_role;
