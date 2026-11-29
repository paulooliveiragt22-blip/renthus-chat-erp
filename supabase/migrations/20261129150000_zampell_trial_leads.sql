-- Pedido de teste de 7 dias no Pro, coletado pelo agente (WhatsApp e chat do site) da empresa Zampell.
-- Mesmos dados do cadastro, menos a senha. A equipe cria a conta a partir daqui.

create table if not exists public.zampell_trial_leads (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel text not null,
  thread_id text not null,
  company_name text not null,
  cnpj text not null,
  whatsapp text not null,
  email text not null,
  plan text not null default 'pro',
  status text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint zampell_trial_leads_channel_chk check (channel in ('whatsapp', 'instagram', 'messenger', 'site')),
  constraint zampell_trial_leads_thread_len check (char_length(thread_id) between 1 and 200),
  constraint zampell_trial_leads_company_name_len check (char_length(company_name) between 2 and 120),
  constraint zampell_trial_leads_cnpj_chk check (cnpj ~ '^[0-9]{14}$'),
  constraint zampell_trial_leads_whatsapp_chk check (whatsapp ~ '^\+55[0-9]{10,11}$'),
  constraint zampell_trial_leads_email_chk check (
    char_length(email) <= 254 and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
  ),
  constraint zampell_trial_leads_plan_chk check (plan in ('pro')),
  constraint zampell_trial_leads_status_chk check (status in ('new', 'contacted', 'converted', 'lost')),
  constraint zampell_trial_leads_thread_uq unique (company_id, channel, thread_id)
);

create index if not exists zampell_trial_leads_company_created_idx
  on public.zampell_trial_leads (company_id, created_at desc);

alter table public.zampell_trial_leads enable row level security;
alter table public.zampell_trial_leads force row level security;

revoke all on table public.zampell_trial_leads from anon;
revoke all on table public.zampell_trial_leads from authenticated;

drop policy if exists rls_zampell_trial_leads_service_role_only on public.zampell_trial_leads;
create policy rls_zampell_trial_leads_service_role_only on public.zampell_trial_leads
  as permissive for all to public
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

create or replace function public.rpc_service_save_trial_lead(
  p_company_id uuid,
  p_channel text,
  p_thread_id text,
  p_company_name text,
  p_cnpj text,
  p_whatsapp text,
  p_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_channel text := btrim(coalesce(p_channel, ''));
  v_thread text := btrim(coalesce(p_thread_id, ''));
  v_name text := btrim(coalesce(p_company_name, ''));
  v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '[^0-9]', '', 'g');
  v_whatsapp text := btrim(coalesce(p_whatsapp, ''));
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  if v_channel not in ('whatsapp', 'instagram', 'messenger', 'site')
     or char_length(v_thread) not between 1 and 200
     or char_length(v_name) not between 2 and 120
     or v_cnpj !~ '^[0-9]{14}$'
     or v_whatsapp !~ '^\+55[0-9]{10,11}$'
     or char_length(v_email) > 254
     or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    return jsonb_build_object('ok', false, 'code', 'lead_invalid');
  end if;

  if not exists (
    select 1 from public.companies c
    where c.id = p_company_id and c.attendance_mode = 'service'
  ) then
    return jsonb_build_object('ok', false, 'code', 'cross_tenant');
  end if;

  insert into public.zampell_trial_leads as l (
    company_id, channel, thread_id, company_name, cnpj, whatsapp, email
  )
  values (p_company_id, v_channel, v_thread, v_name, v_cnpj, v_whatsapp, v_email)
  on conflict (company_id, channel, thread_id) do update
    set company_name = excluded.company_name,
        cnpj = excluded.cnpj,
        whatsapp = excluded.whatsapp,
        email = excluded.email,
        updated_at = now()
  returning l.id into v_id;

  return jsonb_build_object('ok', true, 'code', 'ok', 'lead_id', v_id);
end;
$$;

revoke all on function public.rpc_service_save_trial_lead(uuid, text, text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.rpc_service_save_trial_lead(uuid, text, text, text, text, text, text) to service_role;
