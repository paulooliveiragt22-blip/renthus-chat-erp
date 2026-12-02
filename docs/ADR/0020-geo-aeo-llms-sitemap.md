# ADR 0020 — GEO/AEO: robots, sitemap, llms.txt e JSON-LD

**Status:** aceito (2026-12-02).
**Data:** 2026-12-02
**Aprovação do dono:** 2026-12-02 (Fase 1 aprovada no chat).
**Escopo técnico:** superfície pública de descoberta para buscas e recomendações de IAs (ChatGPT Search, Perplexity, Claude, Gemini, Copilot) — vitrine Zampell e cardápios `/c/[slug]`.
**Escopo comercial:** não altera plano, preço, trial nem copy de venda; reusa `lib/marketing/copy.ts` e o payload já público de `rpc_get_public_menu`.
**Governança:** `governanca-seguranca-negocio.mdc` (SELECT via RPC service_role), `arquitetura-lider.mdc`, `supabase-migrations-seguranca.mdc`.

---

## Contexto

O Next servia a vitrine e os cardápios sem `robots.ts`, `sitemap.xml`, `llms.txt` nem JSON-LD. No host de marketing, só `/robots.txt` estava na whitelist de assets — `/sitemap.xml` e `/llms.txt` redirecionariam para o app.

## Decisão

1. **Contrato de leitura em `lib/geo/`** — builders puros (robots, Markdown llms, JSON-LD) sem I/O.
2. **Exposição App Router** — `app/robots.ts`, `app/sitemap.ts`, `app/llms.txt/route.ts`, `app/llms-full.txt/route.ts`.
3. **RPC `rpc_list_public_menu_slugs`** — SECURITY DEFINER, `search_path` fixo, execute só `service_role`; alimenta sitemap e `llms-full`.
4. **JSON-LD SSR** — Organization/SoftwareApplication/FAQPage na landing; FoodEstablishment+Menu em `/c/[slug]`.
5. **Whitelist de marketing** — `/sitemap.xml`, `/llms.txt`, `/llms-full.txt` passam no host da vitrine.

## Fase 2 — IndexNow (2026-12-02)

1. Chave pública na raiz: `public/zampell-idx-9f2c4a8b7e1d6c03.txt` (override `INDEXNOW_KEY` só se o arquivo acompanhar).
2. `notifyIndexNowUrls` no `PATCH /api/admin/menu-profile` quando o cardápio é salvo.
3. Cron `GET /api/geo/indexnow-ping` (Bearer `CRON_SECRET`) reenvia vitrine + menus ativos; proxy em `isTechnicalApiPublic`; agendamento EventBridge diário.
4. Desliga com `INDEXNOW_ENABLED=0`.

### Ainda fora de escopo

Google Business Profile API e conteúdo editorial/blog — dependem de decisão de negócio / contas externas.

## Verificação

- Remoto: `rpc_list_public_menu_slugs` existe e `anon`/`authenticated` sem EXECUTE.
- Host marketing: `GET /robots.txt`, `/sitemap.xml`, `/llms.txt`, `/{indexnow-key}.txt` → 200 sem redirect para o app.
- HTML de `/inicio` e `/c/{slug}` contém `application/ld+json`.
- Após deploy: `GET /api/geo/indexnow-ping` com Bearer retorna `ok` (200/202 por host).
