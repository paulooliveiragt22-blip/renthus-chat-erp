# Etapa — unit_types, siglas comerciais e fim de `products.price`

Extraído do `.cursorrules` em 2026-12-02: é estado de etapa (muda a cada entrega), não regra
durável, e não precisa entrar no contexto de toda mensagem. O modelo de domínio estável ficou
no `.cursorrules`; o acompanhamento da etapa é aqui.

Migration da etapa: `supabase/migrations/20260319000001_unit_types_siglas_drop_price.sql`

## O que já foi feito

- Remoção de **`products.price`** — preço de venda só em `produto_embalagens.preco_venda`.
- Criação de **`unit_types`** e **`siglas_comerciais`** por empresa, com RLS e seed (ml, L, kg, m
  e UN, CX, FARD, PAC).
- Em **`produto_embalagens`**: colunas **`id_sigla_comercial`** (FK, NOT NULL), **`id_unit_type`**
  (FK, opcional) e **`volume_quantidade`** (opcional); coluna texto `sigla_comercial` removida
  após backfill do `id_sigla_comercial`.
- Frontend migrado para as novas FKs:
  - **Lista de produtos** (`/produtos/lista`): load com `siglas_comerciais(sigla, descricao)` e
    `unit_types(sigla, descricao)`; create/edit usam `id_sigla_comercial` (IDs UN/CX carregados
    da empresa).
  - **PDV**: select com `siglas_comerciais(sigla)`, `unit_types(sigla)`, `volume_quantidade`;
    `sigla_comercial` do Variant derivada de `siglas_comerciais.sigla`.
  - **Pedidos** (`PedidosClient`): busca de variantes com `siglas_comerciais(sigla)` para UN/CX.
  - **Chatbot** (`processMessage`): todos os selects em `produto_embalagens` com
    `siglas_comerciais(sigla)`; lógica UN/CX baseada nessa sigla.
- Produtos: sidebar "Produtos" aponta para `/produtos/lista`; cadastro via modal "Cadastrar novo";
  modal de edição com tags, EAN, acompanhamento e código interno (botão "Gerar" via RPC
  `gerar_proximo_codigo_interno`).
- Correção de categoria/marca nos dropdowns (evitar boolean): lookup por `category_id`/`brand_id`
  e `typeof c.name === "string"` ao popular listas.

## Estrutura da tela `/produtos/lista` (refactor 2026-12-02)

O antigo `ListaClient.tsx` (2.461 linhas, criar e editar duplicados) foi quebrado sem mudar regra
comercial. Decisão: um único `ProductFormDialog` com `mode: "create" | "edit"`; o editor de
embalagens existe uma vez só (`EmbalagensEditor` + `EmbalagemItemCard`).

```
app/(admin)/produtos/lista/
  ListaClient.tsx   composição da página
  domain/           tipos e funções puras (UN↔CX, payloads, validação, reducer do formulário)
  data/             cliente tipado de /api/admin/products/* (timeout + ProductsApiError)
  hooks/            useProductList, useProductForm, useProductImages, useProductNameSearch
  components/       header, tabela, dialog do formulário, editor de embalagens, sub-dialogs
```

Testes do domínio: `tests/produtos/listaDomain.test.ts`. As conversões →UN/→CX continuam sendo
só pré-preenchimento do formulário; o servidor grava o que recebe.

## O que falta finalizar

1. **Volume na UI de produtos** — ✅ `volume_quantidade` é `text` (aceita `350`, `P`, `1,5`);
   unidade via `id_unit_type`; **Nova medida** no formulário chama `rpc_create_unit_type`
   (`20261202220000_volume_quantidade_text_unit_types.sql`). Unique
   `idx_product_volumes_product_volume` mantido.
2. **Código interno por embalagem (bipar)** — adicionar coluna `codigo_interno` em
   `produto_embalagens` (único por empresa ou global, conforme a regra desejada); na busca do PDV
   e em qualquer leitura por código, buscar por esse campo para retornar a **embalagem exata**
   (UN, CX, fardo) com preço e sigla corretos. Opcional: campo editável/gerável por embalagem na
   tela de produtos.
3. **Lista de produtos — colunas e edição** — EAN e código interno como colunas opcionais na
   tabela; no modal de edição, permitir editar o **EAN da CX** separadamente quando existir
   embalagem CX (caixa/fardo com EAN diferente da unidade).
4. **Cadastro de siglas e unidades por empresa** — no formulário de produto: **Nova sigla**
   (`rpc_create_sigla`) e **Nova medida** (`rpc_create_unit_type`). CRUD completo em
   Configurações fica para depois. Seed: UN, CX, FARD, PAC e ml, L, kg, m.
5. **Consistência e testes** — garantir que nenhum código use `products.price` ou
   `produto_embalagens.sigla_comercial` (texto); testar o fluxo completo: criar produto com
   UN+CX, PDV (busca + venda), pedido pelo chatbot, baixa de estoque e financeiro (receita e
   custo).
