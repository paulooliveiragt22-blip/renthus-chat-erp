-- Tamanho (volume_quantidade) passa a aceitar texto (ex.: 350, P, 1,5, m²-label)
-- Unique idx_product_volumes_product_volume permanece (já usa ::text).
-- Nova RPC: rpc_create_unit_type (cadastro de medidas no formulário de produto).

-- 1) Views dependentes
DROP VIEW IF EXISTS public.view_chat_produtos;
DROP VIEW IF EXISTS public.view_pdv_produtos;
DROP VIEW IF EXISTS public.view_products_estoque;
DROP VIEW IF EXISTS public.view_produtos_lista;

-- 2) Colunas numeric → text
ALTER TABLE public.product_volumes
  ALTER COLUMN volume_quantidade TYPE text
  USING CASE WHEN volume_quantidade IS NULL THEN NULL ELSE volume_quantidade::text END;

ALTER TABLE public.produto_embalagens
  ALTER COLUMN volume_quantidade TYPE text
  USING CASE WHEN volume_quantidade IS NULL THEN NULL ELSE volume_quantidade::text END;

-- Normaliza string vazia → NULL
UPDATE public.product_volumes
SET volume_quantidade = NULL
WHERE volume_quantidade IS NOT NULL AND btrim(volume_quantidade) = '';

UPDATE public.produto_embalagens
SET volume_quantidade = NULL
WHERE volume_quantidade IS NOT NULL AND btrim(volume_quantidade) = '';

-- Recria unique (mesma regra)
DROP INDEX IF EXISTS public.idx_product_volumes_product_volume;
CREATE UNIQUE INDEX idx_product_volumes_product_volume
  ON public.product_volumes (
    product_id,
    COALESCE(volume_quantidade, ''),
    COALESCE(id_unit_type::text, '')
  );

-- 3) Views
CREATE VIEW public.view_produtos_lista
WITH (security_invoker = true)
AS
WITH un_packs AS (
  SELECT pe.id, pe.company_id, pe.produto_id, pe.descricao, pe.fator_conversao,
         pe.preco_venda, pe.preco_custo, pe.tags, pe.codigo_barras_ean, pe.is_acompanhamento,
         pe.codigo_interno, pe.id_sigla_comercial, pe.id_unit_type, pe.volume_quantidade,
         pe.product_volume_id, sc.sigla AS sigla_comercial, ut.sigla AS unit_type_sigla,
         COALESCE(pe.is_active, true) AS item_is_active
  FROM produto_embalagens pe
  JOIN siglas_comerciais sc ON sc.id = pe.id_sigla_comercial
  LEFT JOIN unit_types ut ON ut.id = pe.id_unit_type
  WHERE upper(sc.sigla::text) = ANY (ARRAY['UN'::text, 'UNIDADE'::text])
),
case_packs AS (
  SELECT DISTINCT ON (pe.produto_id)
    pe.id AS case_id, pe.produto_id, pe.descricao AS case_details,
    pe.fator_conversao AS case_qty, pe.preco_venda AS case_price,
    pe.id_sigla_comercial AS case_sigla_id, pe.codigo_interno AS case_codigo_interno,
    pe.codigo_barras_ean AS case_codigo_barras_ean,
    COALESCE(pe.is_active, true) AS case_is_active
  FROM produto_embalagens pe
  JOIN siglas_comerciais sc ON sc.id = pe.id_sigla_comercial
  WHERE upper(sc.sigla::text) = ANY (ARRAY['CX'::text, 'CAIXA'::text, 'FARD'::text, 'PAC'::text])
  ORDER BY pe.produto_id,
    (CASE upper(sc.sigla::text)
      WHEN 'CX'::text THEN 1 WHEN 'CAIXA'::text THEN 2 WHEN 'FARD'::text THEN 3 ELSE 4 END),
    pe.is_active DESC
)
SELECT
  un.company_id, un.id, un.produto_id AS product_id, un.descricao AS details,
  un.id_unit_type, un.volume_quantidade AS volume_value, un.unit_type_sigla,
  CASE
    WHEN nullif(btrim(un.volume_quantidade), '') IS NOT NULL AND un.unit_type_sigla IS NOT NULL
      THEN TRIM(BOTH FROM nullif(btrim(un.volume_quantidade), '') || ' ' || un.unit_type_sigla::text)
    WHEN nullif(btrim(un.volume_quantidade), '') IS NOT NULL
      THEN nullif(btrim(un.volume_quantidade), '')
    ELSE NULL::text
  END AS volume_formatado,
  CASE
    WHEN un.unit_type_sigla::text = 'L'::text THEN 'l'::text
    WHEN un.unit_type_sigla::text = ANY (ARRAY['ml'::text, 'kg'::text, 'm'::text]) THEN lower(un.unit_type_sigla::text)
    ELSE 'none'::text
  END AS unit,
  un.preco_venda AS unit_price,
  COALESCE(un.preco_custo, p.preco_custo_unitario) AS cost_price,
  un.tags, un.codigo_barras_ean, un.is_acompanhamento, un.codigo_interno,
  (cp.case_id IS NOT NULL) AS has_case,
  cp.case_id, cp.case_qty, cp.case_price, cp.case_details, cp.case_sigla_id,
  cp.case_codigo_interno, cp.case_codigo_barras_ean,
  p.is_active, p.name AS product_name, p.category_id, c.name AS category_name,
  un.product_volume_id,
  COALESCE(pv.estoque_atual, 0::numeric) AS estoque_un,
  CASE
    WHEN cp.case_qty IS NOT NULL AND cp.case_qty > 0::numeric
      THEN floor(COALESCE(pv.estoque_atual, 0::numeric) / cp.case_qty)
    ELSE NULL::numeric
  END AS estoque_cx,
  COALESCE(p.vender_com_estoque_zero, true) AS vender_com_estoque_zero,
  un.item_is_active,
  COALESCE(cp.case_is_active, true) AS case_is_active
FROM un_packs un
JOIN products p ON p.id = un.produto_id
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN case_packs cp ON cp.produto_id = un.produto_id
LEFT JOIN product_volumes pv ON pv.id = un.product_volume_id;

CREATE VIEW public.view_pdv_produtos
WITH (security_invoker = true)
AS
SELECT
  pe.id, pe.company_id, pe.produto_id, pe.descricao, pe.fator_conversao, pe.preco_venda,
  pe.codigo_interno, pe.codigo_barras_ean, pe.tags, pe.product_volume_id,
  pv.volume_quantidade, pv.id_unit_type AS volume_id_unit_type,
  CASE
    WHEN nullif(btrim(pv.volume_quantidade), '') IS NOT NULL AND ut.sigla IS NOT NULL
      THEN TRIM(BOTH FROM nullif(btrim(pv.volume_quantidade), '') || ' ' || ut.sigla::text)
    WHEN nullif(btrim(pv.volume_quantidade), '') IS NOT NULL
      THEN nullif(btrim(pv.volume_quantidade), '')
    ELSE NULL::text
  END AS volume_formatado,
  sc.sigla AS sigla_comercial,
  CASE upper(TRIM(BOTH FROM sc.sigla))
    WHEN 'CX'::text THEN 'Caixa'::text
    WHEN 'UN'::text THEN 'Unidade'::text
    WHEN 'UNIDADE'::text THEN 'Unidade'::text
    WHEN 'FARD'::text THEN 'Fardo'::text
    WHEN 'PAC'::text THEN 'Pacote'::text
    WHEN 'KG'::text THEN 'Quilograma'::text
    WHEN 'G'::text THEN 'Grama'::text
    WHEN 'L'::text THEN 'Litro'::text
    WHEN 'ML'::text THEN 'Mililitro'::text
    ELSE COALESCE(NULLIF(TRIM(BOTH FROM sc.descricao), ''::text), sc.sigla::text)
  END AS sigla_humanizada,
  COALESCE(sales.sales_count, 0::bigint) AS sales_count,
  p.name AS product_name, p.is_active, p.unit_type AS product_unit_type,
  p.details AS product_details, p.preco_custo_unitario AS product_preco_custo,
  c.name AS category_name,
  COALESCE(pe.is_active, true) AS item_is_active
FROM produto_embalagens pe
JOIN products p ON p.id = pe.produto_id
JOIN siglas_comerciais sc ON sc.id = pe.id_sigla_comercial
LEFT JOIN product_volumes pv ON pv.id = pe.product_volume_id
LEFT JOIN unit_types ut ON ut.id = pv.id_unit_type
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN LATERAL (
  SELECT COALESCE(sum(oi.quantity), 0::bigint) AS sales_count
  FROM order_items oi
  WHERE oi.produto_embalagem_id = pe.id
) sales ON true
WHERE p.is_active = true AND COALESCE(pe.is_active, true) = true;

CREATE VIEW public.view_products_estoque
WITH (security_invoker = true)
AS
SELECT
  pv.id, pv.company_id, p.name, pe.codigo_interno,
  CASE
    WHEN nullif(btrim(pv.volume_quantidade), '') IS NOT NULL AND ut.sigla IS NOT NULL
      THEN nullif(btrim(pv.volume_quantidade), '') || ' ' || ut.sigla::text
    ELSE p.name
  END AS details,
  COALESCE(pe.preco_custo, pv.preco_custo, p.preco_custo_unitario) AS preco_custo_unitario,
  pv.estoque_atual, pv.estoque_minimo, p.is_active, p.category_id, p.created_at,
  c.name AS category_name, pv.product_id
FROM product_volumes pv
JOIN products p ON p.id = pv.product_id
LEFT JOIN categories c ON c.id = p.category_id
LEFT JOIN unit_types ut ON ut.id = pv.id_unit_type
LEFT JOIN LATERAL (
  SELECT pe_1.codigo_interno, pe_1.preco_custo
  FROM produto_embalagens pe_1
  JOIN siglas_comerciais sc ON sc.id = pe_1.id_sigla_comercial
  WHERE pe_1.product_volume_id = pv.id
    AND upper(sc.sigla::text) = ANY (ARRAY['UN'::text, 'UNIDADE'::text])
  LIMIT 1
) pe ON true;

CREATE VIEW public.view_chat_produtos AS
SELECT
  pe.id, pe.company_id, pe.produto_id, pe.id_sigla_comercial, pe.descricao,
  pe.fator_conversao, pe.preco_venda, pe.codigo_interno, pe.codigo_barras_ean, pe.tags,
  pe.is_acompanhamento, pe.volume_quantidade, pe.id_unit_type,
  sc.sigla AS sigla_comercial, p.name AS product_name, p.category_id, p.is_active,
  p.unit_type AS product_unit_type, p.details AS product_details, ut.sigla AS unit_type_sigla,
  TRIM(BOTH FROM concat_ws(' '::text, p.name,
    NULLIF(TRIM(BOTH FROM COALESCE(pe.descricao, ''::text)), ''::text),
    CASE WHEN nullif(btrim(pe.volume_quantidade), '') IS NOT NULL
      THEN nullif(btrim(pe.volume_quantidade), '') ELSE NULL::text END,
    ut.sigla, pe.tags)) AS tags_auto,
  pe.product_volume_id,
  COALESCE(pie.thumbnail_url, piv.thumbnail_url, pip.thumbnail_url) AS thumbnail_url,
  COALESCE(pie.url, piv.url, pip.url) AS image_url,
  COALESCE(p.vender_com_estoque_zero, true) AS vender_com_estoque_zero,
  COALESCE(pv.estoque_atual, (
    SELECT pv2.estoque_atual FROM product_volumes pv2
    WHERE pv2.product_id = pe.produto_id
    ORDER BY pv2.volume_quantidade NULLS LAST
    LIMIT 1
  ), 0::numeric) AS estoque_unidades,
  pe.detalhes, pe.informacoes,
  (
    WITH base AS (
      SELECT
        CASE
          WHEN NULLIF(TRIM(BOTH FROM COALESCE(pe.descricao, ''::text)), ''::text) IS NOT NULL THEN
            CASE
              WHEN upper(TRIM(BOTH FROM pe.descricao)) = upper(TRIM(BOTH FROM p.name))
                OR upper(TRIM(BOTH FROM pe.descricao)) ~~ (upper(TRIM(BOTH FROM p.name)) || ' %'::text)
              THEN TRIM(BOTH FROM pe.descricao)
              ELSE (TRIM(BOTH FROM p.name) || ' '::text) || TRIM(BOTH FROM pe.descricao)
            END
          ELSE TRIM(BOTH FROM concat_ws(' '::text,
            NULLIF(TRIM(BOTH FROM p.name), ''::text),
            CASE
              WHEN nullif(btrim(pe.volume_quantidade), '') IS NOT NULL AND ut.sigla IS NOT NULL
                THEN nullif(btrim(pe.volume_quantidade), '') || ut.sigla::text
              ELSE NULL::text
            END))
        END AS name_base
    )
    SELECT
      CASE
        WHEN (upper(COALESCE(sc.sigla, 'UN'::character varying)::text) <> ALL (ARRAY['UN'::text, 'UND'::text, 'UNID'::text, 'UNIDADE'::text]))
          AND pe.fator_conversao > 1::numeric
          AND base.name_base !~* 'c/[0-9]+'::text
        THEN ((((TRIM(BOTH FROM base.name_base) || ' ('::text) || sc.sigla::text) || ' c/'::text) || pe.fator_conversao::text) || ')'::text
        WHEN (upper(COALESCE(sc.sigla, 'UN'::character varying)::text) <> ALL (ARRAY['UN'::text, 'UND'::text, 'UNID'::text, 'UNIDADE'::text]))
          AND (pe.fator_conversao IS NULL OR pe.fator_conversao <= 1::numeric)
          AND base.name_base !~* ('\('::text || COALESCE(sc.sigla, 'CX'::character varying)::text)
        THEN ((TRIM(BOTH FROM base.name_base) || ' ('::text) || sc.sigla::text) || ')'::text
        ELSE TRIM(BOTH FROM base.name_base)
      END AS btrim
    FROM base
  ) AS display_name,
  COALESCE(pe.is_active, true) AS item_is_active,
  pe.serve_ate
FROM produto_embalagens pe
JOIN products p ON p.id = pe.produto_id
JOIN siglas_comerciais sc ON sc.id = pe.id_sigla_comercial
LEFT JOIN unit_types ut ON ut.id = pe.id_unit_type
LEFT JOIN product_volumes pv ON pv.id = pe.product_volume_id
LEFT JOIN product_images pie ON pie.produto_embalagem_id = pe.id AND pie.is_primary = true
LEFT JOIN product_images piv ON piv.product_volume_id = pe.product_volume_id AND piv.is_primary = true
  AND piv.produto_embalagem_id IS NULL AND pe.product_volume_id IS NOT NULL
LEFT JOIN product_images pip ON pip.product_id = p.id AND pip.product_volume_id IS NULL
  AND pip.produto_embalagem_id IS NULL AND pip.is_primary = true
WHERE p.is_active = true AND COALESCE(pe.is_active, true) = true;

GRANT SELECT ON public.view_produtos_lista TO service_role;
GRANT SELECT ON public.view_pdv_produtos TO service_role;
GRANT SELECT ON public.view_products_estoque TO service_role;
GRANT SELECT ON public.view_chat_produtos TO service_role;
GRANT SELECT ON public.view_chat_produtos TO authenticated;

-- 4) RPCs create/update: volume_quantidade como text
DROP FUNCTION IF EXISTS public.rpc_create_product_with_items(uuid, text, uuid, boolean, jsonb);
DROP FUNCTION IF EXISTS public.rpc_create_product_with_items(uuid, text, uuid, numeric, boolean, text, jsonb);

CREATE OR REPLACE FUNCTION public.rpc_create_product_with_items(
  p_company_id uuid,
  p_name text,
  p_category_id uuid,
  p_is_active boolean DEFAULT true,
  p_volumes jsonb DEFAULT '[]'::jsonb,
  p_acompanhamento_ids uuid[] DEFAULT '{}'::uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_product_id        uuid;
  v_vol               jsonb;
  v_item              jsonb;
  v_volume_id         uuid;
  v_vol_qty           text;
  v_unit_type_id      uuid;
  v_estoque_vol       numeric;
  v_estoque_min_vol   numeric;
  v_item_estoque      numeric;
  v_item_estoque_min  numeric;
  v_preco_custo       numeric;
  v_first_preco_custo numeric;
  v_first_fator       numeric;
  v_fator             numeric;
  v_emb_id            uuid;
  v_is_acomp          boolean;
  v_idx               int;
  v_acomp_id          uuid;
BEGIN
  IF nullif(trim(p_name), '') IS NULL THEN
    RAISE EXCEPTION 'Nome do produto é obrigatório';
  END IF;
  IF EXISTS (
    SELECT 1 FROM products
    WHERE company_id = p_company_id AND lower(trim(name)) = lower(trim(p_name))
  ) THEN
    RAISE EXCEPTION 'Produto com nome "%" já existe nesta empresa', trim(p_name);
  END IF;

  INSERT INTO products (company_id, name, category_id, preco_custo_unitario, estoque_atual, estoque_minimo, is_active)
  VALUES (p_company_id, nullif(trim(p_name), ''), p_category_id, 0, 0, 0, COALESCE(p_is_active, true))
  RETURNING id INTO v_product_id;

  FOR v_vol IN SELECT * FROM jsonb_array_elements(p_volumes)
  LOOP
    v_vol_qty          := nullif(btrim(COALESCE(v_vol->>'volume_quantidade', '')), '');
    v_unit_type_id     := nullif(v_vol->>'id_unit_type', '')::uuid;
    v_estoque_vol      := COALESCE((v_vol->>'estoque_atual')::numeric, 0);
    v_estoque_min_vol  := COALESCE((v_vol->>'estoque_minimo')::numeric, 0);
    v_item_estoque     := 0;
    v_item_estoque_min := 0;
    v_first_preco_custo := NULL;
    v_first_fator       := NULL;

    INSERT INTO product_volumes (
      company_id, product_id, volume_quantidade, id_unit_type,
      estoque_atual, estoque_minimo
    )
    VALUES (
      p_company_id, v_product_id, v_vol_qty, v_unit_type_id,
      v_estoque_vol, v_estoque_min_vol
    )
    RETURNING id INTO v_volume_id;

    FOR v_item IN SELECT * FROM jsonb_array_elements(v_vol->'items')
    LOOP
      IF (v_item->>'id_sigla_comercial')::uuid IS NULL THEN CONTINUE; END IF;

      v_preco_custo := (v_item->>'preco_custo')::numeric;
      v_fator       := GREATEST(1, COALESCE((v_item->>'fator_conversao')::numeric, 1));
      v_is_acomp    := COALESCE((v_item->>'is_acompanhamento')::boolean, false);

      IF v_first_fator IS NULL OR v_fator < v_first_fator THEN
        v_first_fator       := v_fator;
        v_first_preco_custo := v_preco_custo;
      END IF;

      INSERT INTO produto_embalagens (
        company_id, produto_id, product_volume_id, id_sigla_comercial,
        descricao, fator_conversao, preco_venda, preco_custo,
        codigo_interno, codigo_barras_ean, tags,
        is_acompanhamento, id_unit_type, volume_quantidade
      ) VALUES (
        p_company_id, v_product_id, v_volume_id,
        (v_item->>'id_sigla_comercial')::uuid,
        nullif(trim(v_item->>'descricao'), ''),
        v_fator,
        COALESCE((v_item->>'preco_venda')::numeric, 0),
        v_preco_custo,
        nullif(trim(v_item->>'codigo_interno'), ''),
        nullif(trim(v_item->>'codigo_barras_ean'), ''),
        nullif(trim(v_item->>'tags'), ''),
        v_is_acomp,
        v_unit_type_id, v_vol_qty
      )
      RETURNING id INTO v_emb_id;

      IF v_is_acomp
         AND p_acompanhamento_ids IS NOT NULL
         AND array_length(p_acompanhamento_ids, 1) > 0
      THEN
        FOR v_idx IN 1..least(array_length(p_acompanhamento_ids, 1), 2) LOOP
          v_acomp_id := p_acompanhamento_ids[v_idx];
          IF v_acomp_id IS NOT NULL AND v_acomp_id <> v_emb_id THEN
            INSERT INTO produto_embalagem_acompanhamentos
              (produto_embalagem_id, acompanhamento_produto_embalagem_id, ordem)
            VALUES (v_emb_id, v_acomp_id, v_idx)
            ON CONFLICT (produto_embalagem_id, acompanhamento_produto_embalagem_id) DO NOTHING;
          END IF;
        END LOOP;
      END IF;

      IF (v_item->>'estoque') IS NOT NULL AND (v_item->>'estoque')::numeric > 0 THEN
        v_item_estoque := GREATEST(v_item_estoque, (v_item->>'estoque')::numeric * v_fator);
      END IF;
      IF (v_item->>'estoque_minimo') IS NOT NULL
         AND (v_item->>'estoque_minimo')::numeric >= 0
      THEN
        v_item_estoque_min := GREATEST(v_item_estoque_min, (v_item->>'estoque_minimo')::numeric * v_fator);
      END IF;
    END LOOP;

    IF v_estoque_vol = 0 AND v_item_estoque > 0 THEN
      UPDATE product_volumes
      SET estoque_atual = v_item_estoque, updated_at = now()
      WHERE id = v_volume_id;
    END IF;
    IF v_estoque_min_vol = 0 AND v_item_estoque_min > 0 THEN
      UPDATE product_volumes
      SET estoque_minimo = v_item_estoque_min, updated_at = now()
      WHERE id = v_volume_id;
    END IF;

    IF v_first_preco_custo IS NOT NULL THEN
      UPDATE product_volumes
      SET preco_custo = v_first_preco_custo, updated_at = now()
      WHERE id = v_volume_id;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('product_id', v_product_id);
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_product_with_items(uuid, text, uuid, boolean, jsonb, uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_create_product_with_items(uuid, text, uuid, boolean, jsonb, uuid[]) TO service_role;

CREATE OR REPLACE FUNCTION public.rpc_update_product_with_items(
  p_company_id uuid,
  p_product_id uuid,
  p_category_id uuid,
  p_is_active boolean,
  p_volumes jsonb,
  p_acompanhamento_ids uuid[] DEFAULT '{}'::uuid[],
  p_name text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_vol jsonb;
  v_item jsonb;
  v_volume_id uuid;
  v_payload_vol_id uuid;
  v_vol_qty text;
  v_unit_type_id uuid;
  v_estoque numeric;
  v_estoque_min numeric;
  v_emb_id uuid;
  v_payload_emb_id uuid;
  v_is_acomp boolean;
  v_item_active boolean;
  v_idx int;
  v_acomp_id uuid;
  v_keep_volume_ids uuid[] := ARRAY[]::uuid[];
  v_keep_emb_ids uuid[] := ARRAY[]::uuid[];
  v_name text;
  v_orphan_id uuid;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM products
    WHERE id = p_product_id AND company_id = p_company_id
  ) THEN
    RAISE EXCEPTION 'product_not_found';
  END IF;

  v_name := nullif(trim(COALESCE(p_name, '')), '');
  IF v_name IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM products
      WHERE company_id = p_company_id
        AND id <> p_product_id
        AND lower(trim(name)) = lower(v_name)
    ) THEN
      RAISE EXCEPTION 'Produto com nome "%" já existe nesta empresa', v_name;
    END IF;
  END IF;

  UPDATE products
  SET category_id = p_category_id,
      is_active = p_is_active,
      name = COALESCE(v_name, name)
  WHERE id = p_product_id AND company_id = p_company_id;

  FOR v_vol IN SELECT * FROM jsonb_array_elements(COALESCE(p_volumes, '[]'::jsonb))
  LOOP
    v_vol_qty := nullif(btrim(COALESCE(v_vol->>'volume_quantidade', '')), '');
    v_unit_type_id := NULLIF(v_vol->>'id_unit_type', '')::uuid;
    v_estoque := 0;
    v_estoque_min := 0;
    v_payload_vol_id := COALESCE(
      NULLIF(v_vol->>'id', '')::uuid,
      NULLIF(v_vol->>'volume_id', '')::uuid
    );

    v_volume_id := NULL;
    IF v_payload_vol_id IS NOT NULL THEN
      SELECT pv.id INTO v_volume_id
      FROM product_volumes pv
      WHERE pv.id = v_payload_vol_id
        AND pv.product_id = p_product_id
        AND pv.company_id = p_company_id;
    END IF;

    IF v_volume_id IS NULL THEN
      SELECT pv.id INTO v_volume_id
      FROM product_volumes pv
      WHERE pv.product_id = p_product_id
        AND pv.company_id = p_company_id
        AND pv.volume_quantidade IS NOT DISTINCT FROM v_vol_qty
        AND pv.id_unit_type IS NOT DISTINCT FROM v_unit_type_id
      LIMIT 1;
    END IF;

    IF v_volume_id IS NULL THEN
      INSERT INTO product_volumes (
        company_id, product_id, volume_quantidade, id_unit_type,
        estoque_atual, estoque_minimo
      )
      VALUES (p_company_id, p_product_id, v_vol_qty, v_unit_type_id, 0, 0)
      RETURNING id INTO v_volume_id;
    ELSE
      UPDATE product_volumes
      SET volume_quantidade = v_vol_qty,
          id_unit_type = v_unit_type_id,
          updated_at = now()
      WHERE id = v_volume_id;
    END IF;

    v_keep_volume_ids := array_append(v_keep_volume_ids, v_volume_id);

    FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(v_vol->'items', '[]'::jsonb))
    LOOP
      IF NULLIF(v_item->>'id_sigla_comercial', '') IS NULL THEN
        CONTINUE;
      END IF;

      v_is_acomp := COALESCE((v_item->>'is_acompanhamento')::boolean, false);
      v_item_active := COALESCE((v_item->>'is_active')::boolean, true);
      v_payload_emb_id := NULLIF(v_item->>'id', '')::uuid;
      v_emb_id := NULL;

      IF v_payload_emb_id IS NOT NULL THEN
        SELECT pe.id INTO v_emb_id
        FROM produto_embalagens pe
        WHERE pe.id = v_payload_emb_id
          AND pe.produto_id = p_product_id
          AND pe.company_id = p_company_id;
      END IF;

      IF v_emb_id IS NULL THEN
        INSERT INTO produto_embalagens (
          company_id, produto_id, product_volume_id, id_sigla_comercial,
          descricao, detalhes, fator_conversao, preco_venda, preco_custo,
          codigo_interno, codigo_barras_ean, tags, is_acompanhamento,
          id_unit_type, volume_quantidade, is_active
        ) VALUES (
          p_company_id, p_product_id, v_volume_id,
          (v_item->>'id_sigla_comercial')::uuid,
          nullif(trim(v_item->>'descricao'), ''),
          nullif(trim(v_item->>'detalhes'), ''),
          GREATEST(1, COALESCE((v_item->>'fator_conversao')::numeric, 1)),
          COALESCE((v_item->>'preco_venda')::numeric, 0),
          (v_item->>'preco_custo')::numeric,
          nullif(trim(v_item->>'codigo_interno'), ''),
          nullif(trim(v_item->>'codigo_barras_ean'), ''),
          nullif(trim(v_item->>'tags'), ''),
          v_is_acomp,
          v_unit_type_id,
          v_vol_qty,
          v_item_active
        )
        RETURNING id INTO v_emb_id;
      ELSE
        UPDATE produto_embalagens
        SET product_volume_id = v_volume_id,
            id_sigla_comercial = (v_item->>'id_sigla_comercial')::uuid,
            descricao = nullif(trim(v_item->>'descricao'), ''),
            detalhes = nullif(trim(v_item->>'detalhes'), ''),
            fator_conversao = GREATEST(1, COALESCE((v_item->>'fator_conversao')::numeric, 1)),
            preco_venda = COALESCE((v_item->>'preco_venda')::numeric, 0),
            preco_custo = (v_item->>'preco_custo')::numeric,
            codigo_interno = nullif(trim(v_item->>'codigo_interno'), ''),
            codigo_barras_ean = nullif(trim(v_item->>'codigo_barras_ean'), ''),
            tags = nullif(trim(v_item->>'tags'), ''),
            is_acompanhamento = v_is_acomp,
            id_unit_type = v_unit_type_id,
            volume_quantidade = v_vol_qty,
            is_active = v_item_active
        WHERE id = v_emb_id;
      END IF;

      v_keep_emb_ids := array_append(v_keep_emb_ids, v_emb_id);

      DELETE FROM produto_embalagem_acompanhamentos
      WHERE produto_embalagem_id = v_emb_id;

      IF v_is_acomp AND p_acompanhamento_ids IS NOT NULL AND array_length(p_acompanhamento_ids, 1) > 0 THEN
        FOR v_idx IN 1..least(array_length(p_acompanhamento_ids, 1), 2) LOOP
          v_acomp_id := p_acompanhamento_ids[v_idx];
          IF v_acomp_id IS NOT NULL AND v_acomp_id <> v_emb_id THEN
            INSERT INTO produto_embalagem_acompanhamentos (
              produto_embalagem_id, acompanhamento_produto_embalagem_id, ordem
            )
            VALUES (v_emb_id, v_acomp_id, v_idx)
            ON CONFLICT (produto_embalagem_id, acompanhamento_produto_embalagem_id) DO NOTHING;
          END IF;
        END LOOP;
      END IF;

      IF (v_item->>'estoque') IS NOT NULL AND (v_item->>'estoque')::numeric > 0 THEN
        v_estoque := GREATEST(
          v_estoque,
          (v_item->>'estoque')::numeric * GREATEST(1, COALESCE((v_item->>'fator_conversao')::numeric, 1))
        );
      END IF;
      IF (v_item->>'estoque_minimo') IS NOT NULL AND (v_item->>'estoque_minimo')::numeric >= 0 THEN
        v_estoque_min := GREATEST(
          v_estoque_min,
          (v_item->>'estoque_minimo')::numeric * GREATEST(1, COALESCE((v_item->>'fator_conversao')::numeric, 1))
        );
      END IF;
    END LOOP;

    UPDATE product_volumes
    SET estoque_atual = v_estoque,
        estoque_minimo = v_estoque_min,
        updated_at = now()
    WHERE id = v_volume_id;
  END LOOP;

  FOR v_orphan_id IN
    SELECT pe.id
    FROM produto_embalagens pe
    WHERE pe.produto_id = p_product_id
      AND pe.company_id = p_company_id
      AND (
        cardinality(v_keep_emb_ids) = 0
        OR pe.id <> ALL (v_keep_emb_ids)
      )
  LOOP
    IF public.fn_embalagem_foi_vendida(v_orphan_id) THEN
      UPDATE produto_embalagens SET is_active = false WHERE id = v_orphan_id;
    ELSE
      DELETE FROM produto_embalagens WHERE id = v_orphan_id;
    END IF;
  END LOOP;

  DELETE FROM product_volumes pv
  WHERE pv.product_id = p_product_id
    AND pv.company_id = p_company_id
    AND NOT EXISTS (
      SELECT 1 FROM produto_embalagens pe WHERE pe.product_volume_id = pv.id
    )
    AND (
      cardinality(v_keep_volume_ids) = 0
      OR pv.id <> ALL (v_keep_volume_ids)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_update_product_with_items(uuid, uuid, uuid, boolean, jsonb, uuid[], text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_update_product_with_items(uuid, uuid, uuid, boolean, jsonb, uuid[], text) TO service_role;

-- 5) Nova medida (unit_types)
CREATE OR REPLACE FUNCTION public.rpc_create_unit_type(
  p_company_id uuid,
  p_sigla text,
  p_descricao text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_sigla text := nullif(btrim(p_sigla), '');
BEGIN
  IF v_sigla IS NULL THEN
    RAISE EXCEPTION 'sigla_required';
  END IF;
  IF char_length(v_sigla) > 20 THEN
    RAISE EXCEPTION 'sigla_too_long';
  END IF;

  INSERT INTO unit_types (company_id, sigla, descricao)
  VALUES (p_company_id, v_sigla, nullif(btrim(COALESCE(p_descricao, '')), ''))
  ON CONFLICT (company_id, sigla) DO UPDATE
    SET descricao = COALESCE(EXCLUDED.descricao, unit_types.descricao)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.rpc_create_unit_type(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rpc_create_unit_type(uuid, text, text) TO service_role;
