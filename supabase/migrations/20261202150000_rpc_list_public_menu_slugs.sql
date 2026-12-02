-- GEO/AEO: lista slugs de cardápios públicos ativos para sitemap e llms-full.
-- Somente service_role (mesmo padrão de rpc_get_public_menu).

CREATE OR REPLACE FUNCTION public.rpc_list_public_menu_slugs()
RETURNS TABLE (
    slug text,
    display_name text,
    updated_at timestamptz,
    custom_domain text,
    custom_domain_verified boolean
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        p.slug,
        p.display_name,
        p.updated_at,
        p.custom_domain,
        p.custom_domain_verified
    FROM public.company_menu_profile AS p
    INNER JOIN public.companies AS c ON c.id = p.company_id
    WHERE p.is_active = true
      AND c.is_active = true
      AND length(btrim(p.slug)) > 0
    ORDER BY p.updated_at DESC;
$$;

COMMENT ON FUNCTION public.rpc_list_public_menu_slugs() IS
    'GEO: slugs de cardápios públicos ativos (sitemap / llms-full). service_role only.';

REVOKE ALL ON FUNCTION public.rpc_list_public_menu_slugs() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rpc_list_public_menu_slugs() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_list_public_menu_slugs() TO service_role;
