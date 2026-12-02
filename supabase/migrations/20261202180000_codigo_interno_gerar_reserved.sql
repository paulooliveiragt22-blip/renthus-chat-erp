-- "Gerar" no formulário pode ser clicado N vezes antes do save.
-- Sem lista de reservados, cada chamada devolvia o mesmo INT-N → unique violation no insert.

drop function if exists public.gerar_proximo_codigo_interno(uuid);

create function public.gerar_proximo_codigo_interno(
  p_company_id uuid,
  p_reserved text[] default '{}'::text[]
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_max int;
  v_try text;
  v_n int := 0;
  v_reserved_norm text[];
begin
  if p_company_id is null then
    raise exception 'company_id_required';
  end if;

  select coalesce(array_agg(lower(btrim(x))), '{}'::text[])
    into v_reserved_norm
  from unnest(coalesce(p_reserved, '{}'::text[])) as x
  where nullif(btrim(x), '') is not null;

  select coalesce(max(
    nullif(regexp_replace(codigo_interno, '\D', '', 'g'), '')::int
  ), 0) into v_max
  from public.produto_embalagens
  where company_id = p_company_id
    and codigo_interno is not null
    and codigo_interno ~ '\d';

  v_max := coalesce(v_max, 0) + 1;

  loop
    v_try := 'INT-' || v_max::text;

    exit when
      not (lower(v_try) = any (v_reserved_norm))
      and not exists (
        select 1
        from public.produto_embalagens
        where company_id = p_company_id
          and lower(btrim(codigo_interno)) = lower(v_try)
      );

    v_max := v_max + 1;
    v_n := v_n + 1;
    if v_n > 1000 then
      raise exception 'codigo_interno_generation_failed';
    end if;
  end loop;

  return v_try;
end;
$$;

revoke all on function public.gerar_proximo_codigo_interno(uuid, text[]) from public;
revoke all on function public.gerar_proximo_codigo_interno(uuid, text[]) from anon, authenticated;
grant execute on function public.gerar_proximo_codigo_interno(uuid, text[]) to service_role;

-- Mensagem legível quando a unique index ainda dispara (digitação manual / race).
create or replace function public.trg_produto_embalagens_codigo_interno_msg()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_code text;
begin
  v_code := nullif(btrim(coalesce(new.codigo_interno, '')), '');
  if v_code is null then
    new.codigo_interno := null;
    return new;
  end if;

  new.codigo_interno := v_code;

  if exists (
    select 1
    from public.produto_embalagens pe
    where pe.company_id = new.company_id
      and pe.id is distinct from new.id
      and pe.codigo_interno is not null
      and lower(btrim(pe.codigo_interno)) = lower(v_code)
  ) then
    raise exception 'Código interno "%" já está em uso nesta empresa.', v_code
      using errcode = '23505';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_produto_embalagens_codigo_interno_msg on public.produto_embalagens;
create trigger trg_produto_embalagens_codigo_interno_msg
  before insert or update of codigo_interno, company_id
  on public.produto_embalagens
  for each row
  execute function public.trg_produto_embalagens_codigo_interno_msg();
