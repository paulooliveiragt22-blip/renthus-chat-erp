import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ChoiceSegment } from "./ChoiceSegment";

type ProductFlagsBarProps = Readonly<{
    isActive: boolean;
    onActiveChange: (v: boolean) => void;
    venderComEstoqueZero: boolean;
    onVenderZeroChange: (v: boolean) => void;
    isAccomp: boolean;
    onAccompChange: (v: boolean) => void;
    onOpenAcomp: () => void;
    acompNames: readonly string[];
    compact?: boolean;
}>;

function FlagRow({ title, description, compact, children }: Readonly<{
    title: string;
    description?: string;
    compact?: boolean;
    children: ReactNode;
}>) {
    return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-zinc-100 bg-zinc-50/80 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/40">
            <div className="min-w-0">
                <p className="text-xs font-bold text-zinc-700 dark:text-zinc-300">{title}</p>
                {description ? (
                    <p className={cn("text-zinc-400", compact ? "line-clamp-1 text-[10px]" : "text-xs")}>{description}</p>
                ) : null}
            </div>
            {children}
        </div>
    );
}

/** Flags de catálogo — ficam no footer fixo do modal (não somem no scroll). */
export function ProductFlagsBar({
    isActive,
    onActiveChange,
    venderComEstoqueZero,
    onVenderZeroChange,
    isAccomp,
    onAccompChange,
    onOpenAcomp,
    acompNames,
    compact,
}: ProductFlagsBarProps) {
    return (
        <div className="mb-3 flex flex-col gap-2 border-b border-border pb-3">
            <FlagRow
                title="Ativo no catálogo"
                description={compact ? undefined : "Desativando, o item some do chatbot e pedidos."}
                compact={compact}
            >
                <ChoiceSegment
                    checked={isActive}
                    onChange={onActiveChange}
                    onLabel="Ativo"
                    offLabel="Inativo"
                    aria-label="Ativo no catálogo"
                />
            </FlagRow>
            <FlagRow
                title="Vender com estoque zero"
                description="Não = some do cardápio web e o chatbot não vende quando zerar."
                compact={compact}
            >
                <ChoiceSegment
                    checked={venderComEstoqueZero}
                    onChange={onVenderZeroChange}
                    aria-label="Vender com estoque zero"
                />
            </FlagRow>
            <FlagRow
                title="Acompanhamento (Chatbot)"
                description={acompNames.length > 0 ? acompNames.join(", ") : "O bot sugere estes itens após o pedido (até 2)."}
                compact={compact}
            >
                <div className="flex shrink-0 items-center gap-2">
                    <button
                        type="button"
                        onClick={onOpenAcomp}
                        className="rounded-md bg-orange-500 px-2.5 py-1 text-xs font-bold text-primary hover:bg-orange-600"
                    >
                        Selecionar
                    </button>
                    <ChoiceSegment checked={isAccomp} onChange={onAccompChange} aria-label="Acompanhamento no chatbot" />
                </div>
            </FlagRow>
        </div>
    );
}
