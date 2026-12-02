/**
 * POST /api/admin/products/next-codigo — gera próximo código interno da empresa.
 * Body opcional: `{ reserved: string[] }` com códigos já no formulário (ainda não salvos).
 */

import { NextRequest, NextResponse } from "next/server";
import { requireCapability } from "@/lib/workspace/rbac/requireCapability";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
    const ctx = await requireCapability("products.read");
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const { admin, companyId } = ctx;

    const body = (await req.json().catch(() => ({}))) as { reserved?: unknown };
    const reserved = Array.isArray(body.reserved)
        ? body.reserved.map((v) => String(v ?? "").trim()).filter(Boolean)
        : [];

    const { data, error } = await admin.rpc("gerar_proximo_codigo_interno", {
        p_company_id: companyId,
        p_reserved: reserved,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ codigo: String(data ?? "") });
}
