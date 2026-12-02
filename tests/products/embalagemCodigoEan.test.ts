import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { existsSync, readFileSync } from "fs";
import { join } from "path";

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), "utf8");

describe("produtos embalagem — volume / código / EAN", () => {
    it("migration unique codigo_interno + view case EAN", () => {
        const mig = join(root, "supabase/migrations/20260814190000_produto_embalagens_codigo_interno_uq.sql");
        assert.equal(existsSync(mig), true);
        const sql = read("supabase/migrations/20260814190000_produto_embalagens_codigo_interno_uq.sql");
        assert.match(sql, /uq_produto_embalagens_company_codigo_interno/);
        assert.match(sql, /case_codigo_barras_ean/);
        assert.match(sql, /volume_formatado/);
        assert.match(sql, /gerar_proximo_codigo_interno/);
    });

    it("gerar código respeita reserved do formulário", () => {
        const mig = join(root, "supabase/migrations/20261202180000_codigo_interno_gerar_reserved.sql");
        assert.equal(existsSync(mig), true);
        const sql = read("supabase/migrations/20261202180000_codigo_interno_gerar_reserved.sql");
        assert.match(sql, /p_reserved text\[\]/);
        assert.match(sql, /v_reserved_norm/);
        const api = read("app/api/admin/products/next-codigo/route.ts");
        assert.match(api, /p_reserved/);
        assert.match(api, /reserved/);
    });

    it("lista: coluna EAN opcional + volume_formatado", () => {
        const lista = "app/(admin)/produtos/lista";
        assert.match(read(`${lista}/ListaClient.tsx`), /showEan/);
        const table = read(`${lista}/components/ProductListTable.tsx`);
        assert.match(table, /showEan && <span className="text-right">EAN<\/span>/);
        assert.match(table, /case_codigo_barras_ean/);
        assert.match(read(`${lista}/domain/rows.ts`), /volume_formatado/);
        assert.match(read(`${lista}/components/EmbalagemItemCard.tsx`), /EAN \{isUn \? "\(UN\)"/);
    });

    it("PDV scan continua por codigo_interno / EAN", () => {
        const pdv = read("app/(admin)/pdv/page.tsx");
        assert.match(pdv, /codigo_interno/);
        assert.match(pdv, /codigo_barras_ean/);
        assert.match(pdv, /looksLikeScanCode/);
    });
});
