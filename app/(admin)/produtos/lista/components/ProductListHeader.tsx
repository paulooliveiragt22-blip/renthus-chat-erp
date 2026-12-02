import Link from "next/link";
import { Plus, RefreshCw, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { RowStats } from "../domain/rows";
import type { Notice } from "../hooks/useProductList";

type ProductListHeaderProps = Readonly<{
    stats: RowStats;
    loading: boolean;
    notice: Notice | null;
    onDismissNotice: () => void;
    search: string;
    onSearchChange: (v: string) => void;
    showEan: boolean;
    onShowEanChange: (v: boolean) => void;
    onReload: () => void;
    onCreate: () => void;
}>;

export function ProductListHeader({
    stats,
    loading,
    notice,
    onDismissNotice,
    search,
    onSearchChange,
    showEan,
    onShowEanChange,
    onReload,
    onCreate,
}: ProductListHeaderProps) {
    const cards = [
        { label: "Total de variações", value: stats.total, color: "bg-violet-100 text-violet-600 dark:bg-violet-900/30" },
        { label: "Ativas", value: stats.active, color: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30" },
        { label: "Inativas", value: stats.inactive, color: "bg-zinc-100 text-zinc-500 dark:bg-zinc-800" },
        {
            label: "Sem preço de custo",
            value: stats.missingCost,
            color:
                stats.missingCost > 0
                    ? "bg-red-100 text-red-600 dark:bg-red-900/30"
                    : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800",
        },
    ];

    return (
        <>
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-bold text-zinc-900 dark:text-zinc-50">Lista de Produtos</h1>
                    <p className="mt-0.5 text-xs text-zinc-400">
                        {stats.total} variações · {stats.active} ativas · {stats.inactive} inativas
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href="/produtos/promocoes"
                        className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                        Promoções
                    </Link>
                    <button
                        type="button"
                        onClick={onReload}
                        aria-label="Recarregar lista"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:bg-zinc-50 dark:border-zinc-700"
                    >
                        <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
                    </button>
                    <button
                        type="button"
                        onClick={onCreate}
                        className="flex items-center gap-1.5 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-bold text-primary hover:bg-orange-600"
                    >
                        <Plus className="h-3.5 w-3.5" /> Cadastrar novo
                    </button>
                </div>
            </div>

            {notice ? (
                <div
                    role={notice.kind === "error" ? "alert" : "status"}
                    className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-semibold",
                        notice.kind === "error"
                            ? "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-400"
                            : "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-400"
                    )}
                >
                    <span className="min-w-0 truncate">{notice.text}</span>
                    <button type="button" onClick={onDismissNotice} aria-label="Fechar aviso" className="shrink-0 opacity-70 hover:opacity-100">
                        <X className="h-3.5 w-3.5" />
                    </button>
                </div>
            ) : null}

            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {cards.map(({ label, value, color }) => (
                    <div
                        key={label}
                        className="flex items-center gap-3 rounded-xl bg-white p-4 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md dark:bg-zinc-900"
                    >
                        <span className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-lg font-bold", color)}>
                            {value}
                        </span>
                        <span className="text-xs text-zinc-500">{label}</span>
                    </div>
                ))}
            </div>

            {stats.missingCost > 0 && (
                <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 dark:border-red-900/50 dark:bg-red-950/30">
                    <span className="mt-0.5 text-base" aria-hidden>
                        ⚠️
                    </span>
                    <div>
                        <p className="text-xs font-bold text-red-700 dark:text-red-400">
                            {stats.missingCost} {stats.missingCost === 1 ? "produto sem" : "produtos sem"} Preço de Custo
                        </p>
                        <p className="text-xs text-red-600/80 dark:text-red-500/80">
                            O Financeiro não consegue calcular o Lucro Real nesses itens. Clique no lápis para preencher.
                        </p>
                    </div>
                </div>
            )}

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                    <input
                        value={search}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Buscar por categoria, marca ou detalhes…"
                        aria-label="Buscar produtos"
                        className="w-full rounded-xl border border-zinc-200 bg-white py-2.5 pl-9 pr-4 text-sm placeholder-zinc-400 focus:border-violet-400 focus:outline-none focus:ring-1 focus:ring-violet-400 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                    />
                </div>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300">
                    <input
                        type="checkbox"
                        checked={showEan}
                        onChange={(e) => onShowEanChange(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-zinc-300 text-violet-600 focus:ring-violet-500"
                    />
                    Coluna EAN
                </label>
            </div>
        </>
    );
}
