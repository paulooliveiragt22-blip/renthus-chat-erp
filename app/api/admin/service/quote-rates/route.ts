import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/workspace/rbac/requireCapability";
import { deleteQuoteRateSchema, upsertQuoteRateSchema } from "@/src/service/http/schemas";
import { callServiceRpc } from "@/src/service/http/serviceRpcResult";

export const runtime = "nodejs";

export async function GET() {
    const ctx = await requireCapability("settings.company");
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const result = await callServiceRpc(ctx.admin, "rpc_service_list_quote_rates", {
        p_company_id: ctx.companyId,
        p_active_only: false,
    });
    return NextResponse.json(result.body, { status: result.status });
}

export async function POST(req: Request) {
    const ctx = await requireCapability("settings.company", "any", { mutating: true });
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const parsed = upsertQuoteRateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "rate_invalid" }, { status: 400 });
    const result = await callServiceRpc(ctx.admin, "rpc_service_upsert_quote_rate", {
        p_company_id: ctx.companyId,
        p_rate_id: parsed.data.id ?? null,
        p_name: parsed.data.name,
        p_unit: parsed.data.unit,
        p_price_cents: parsed.data.unit === "human" ? null : parsed.data.priceCents,
        p_active: parsed.data.active ?? true,
    });
    return NextResponse.json(result.body, { status: result.status });
}

export async function DELETE(req: Request) {
    const ctx = await requireCapability("settings.company", "any", { mutating: true });
    if (!ctx.ok) return NextResponse.json({ error: ctx.error }, { status: ctx.status });
    const parsed = deleteQuoteRateSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return NextResponse.json({ error: "rate_invalid" }, { status: 400 });
    const result = await callServiceRpc(ctx.admin, "rpc_service_delete_quote_rate", {
        p_company_id: ctx.companyId,
        p_rate_id: parsed.data.id,
    });
    return NextResponse.json(result.body, { status: result.status });
}
