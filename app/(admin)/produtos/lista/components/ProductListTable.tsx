import { Pencil, ShoppingBag, ToggleLeft, ToggleRight } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRL } from "@/lib/orders/helpers";
import { cn } from "@/lib/utils";
import { hasMissingCost, rowVolumeText } from "../domain/rows";
import type { Row } from "../domain/types";

const GRID_WITH_EAN = "grid-cols-[1fr_1.5fr_1.2fr_70px_90px_80px_70px_80px_80px_80px_1fr_60px_80px]";
const GRID_NO_EAN = "grid-cols-[1fr_1.5fr_1.2fr_70px_80px_70px_80px_80px_80px_1fr_60px_80px]";

function gridCols(showEan: boolean) {
    return showEan ? GRID_WITH_EAN : GRID_NO_EAN;
}

function rowStateCls(r: Row, flashed: boolean): string {
    if (flashed) return "bg-emerald-50 dark:bg-emerald-900/15";
    if (hasMissingCost(r) && r.is_active) {
        return "border-l-2 border-red-400 bg-red-50/40 hover:bg-red-50/70 dark:bg-red-950/20 dark:hover:bg-red-950/30";
    }
    if (r.is_active) return "hover:bg-zinc-50 dark:hover:bg-zinc-800/50";
    return "bg-zinc-50/60 opacity-60 dark:bg-zinc-800/30";
}

type ProductListRowProps = Readonly<{
    r: Row;
    flashed: boolean;
    showEan: boolean;
    onToggleActive: (row: Row) => void;
    onOpenEdit: (row: Row) => void;
}>;

function ProductListRow({ r, flashed, showEan, onToggleActive, onOpenEdit }: ProductListRowProps) {
    const missingCost = hasMissingCost(r);
    const name = r.products.name ?? "produto";
    return (
        <div className={cn("grid items-center gap-2 px-4 py-3 transition-colors", gridCols(showEan), rowStateCls(r, flashed))}>
            <span className="truncate text-xs font-medium text-zinc-700 dark:text-zinc-300">
                {r.products.categories?.name ?? <span className="text-zinc-300">—</span>}
            </span>
            <span className="truncate text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                {r.products.name ?? <span className="text-zinc-300">—</span>}
            </span>
            <span className="truncate text-xs text-zinc-500">{r.details ?? "—"}</span>
            <span className="truncate text-right text-xs text-zinc-500" title={r.codigo_interno ?? ""}>
                {r.codigo_interno ?? "—"}
            </span>
            {showEan && (
                <span
                    className="truncate text-right text-[11px] text-zinc-500"
                    title={[r.codigo_barras_ean, r.case_codigo_barras_ean].filter(Boolean).join(" / ")}
                >
                    {r.codigo_barras_ean ?? "—"}
                    {r.has_case && r.case_codigo_barras_ean ? (
                        <span className="block text-[10px] text-zinc-400">CX {r.case_codigo_barras_ean}</span>
                    ) : null}
                </span>
            )}
            <span className="text-right text-xs text-zinc-500">{rowVolumeText(r) ?? "—"}</span>
            <span className="text-right text-xs text-zinc-500">
                {r.estoque_un != null ? (
                    <span className={cn(r.estoque_un === 0 && "text-red-500")}>
                        {r.estoque_un} UN{r.estoque_cx != null ? ` / ${r.estoque_cx} CX` : ""}
                    </span>
                ) : (
                    "—"
                )}
            </span>
            <span className="text-right text-xs font-semibold text-violet-700 dark:text-violet-400">
                R$ {formatBRL(r.unit_price)}
            </span>
            <span
                className={cn(
                    "text-right text-xs font-semibold",
                    missingCost ? "text-red-500 dark:text-red-400" : "text-emerald-600 dark:text-emerald-400"
                )}
            >
                {missingCost ? (
                    <span className="flex items-center justify-end gap-0.5" title="Sem preço de custo">
                        <span aria-hidden>⚠</span>
                        <span>—</span>
                    </span>
                ) : (
                    `R$ ${formatBRL(r.cost_price)}`
                )}
            </span>
            <span className="text-xs text-zinc-500">{r.has_case ? `cx ${r.case_qty ?? "?"}` : "—"}</span>
            <span className="text-right text-xs text-zinc-500">{r.has_case ? `R$ ${formatBRL(r.case_price)}` : "—"}</span>
            <div className="flex justify-center">
                <button
                    type="button"
                    role="switch"
                    aria-checked={r.is_active}
                    aria-label={`${r.is_active ? "Desativar" : "Ativar"} ${name}`}
                    onClick={() => onToggleActive(r)}
                >
                    {r.is_active ? (
                        <ToggleRight className="h-5 w-5 text-violet-600" />
                    ) : (
                        <ToggleLeft className="h-5 w-5 text-zinc-400" />
                    )}
                </button>
            </div>
            <div className="flex justify-center">
                <button
                    type="button"
                    onClick={() => onOpenEdit(r)}
                    aria-label={`Editar ${name}`}
                    className="flex h-7 w-7 items-center justify-center rounded-md border border-zinc-200 text-zinc-500 transition hover:border-violet-300 hover:bg-violet-50 hover:text-violet-600 dark:border-zinc-700"
                >
                    <Pencil className="h-3.5 w-3.5" />
                </button>
            </div>
        </div>
    );
}

type ProductListTableProps = Readonly<{
    rows: readonly Row[];
    loading: boolean;
    showEan: boolean;
    hasSearch: boolean;
    flashId: string | null;
    onToggleActive: (row: Row) => void;
    onOpenEdit: (row: Row) => void;
}>;

export function ProductListTable({ rows, loading, showEan, hasSearch, flashId, onToggleActive, onOpenEdit }: ProductListTableProps) {
    return (
        <div className="overflow-hidden rounded-xl bg-white shadow-sm dark:bg-zinc-900">
            <div
                className={cn(
                    "grid gap-2 border-b border-zinc-100 bg-zinc-50 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-800 dark:bg-zinc-800",
                    gridCols(showEan)
                )}
            >
                <span>Categoria</span>
                <span>Produto</span>
                <span>Detalhes</span>
                <span className="text-right">Cód.</span>
                {showEan && <span className="text-right">EAN</span>}
                <span className="text-right">Vol.</span>
                <span className="text-right">Estoque</span>
                <span className="text-right">Venda</span>
                <span className="text-right text-red-500">Custo</span>
                <span>Caixa</span>
                <span className="text-right">Cx (R$)</span>
                <span className="text-center">Ativo</span>
                <span className="text-center">Ações</span>
            </div>

            <div className="divide-y divide-zinc-50 dark:divide-zinc-800/50">
                {loading ? (
                    Array.from({ length: 8 }, (_, i) => (
                        <div key={i} className="px-4 py-3">
                            <Skeleton className="h-12" />
                        </div>
                    ))
                ) : rows.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-3 py-16">
                        <ShoppingBag className="h-10 w-10 text-zinc-300" />
                        <p className="text-sm text-zinc-400">{hasSearch ? "Nenhum resultado." : "Nenhum produto cadastrado."}</p>
                    </div>
                ) : (
                    rows.map((r) => (
                        <ProductListRow
                            key={r.id}
                            r={r}
                            flashed={flashId === r.id}
                            showEan={showEan}
                            onToggleActive={onToggleActive}
                            onOpenEdit={onOpenEdit}
                        />
                    ))
                )}
            </div>
        </div>
    );
}
