import { CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_ACOMPANHAMENTOS } from "../domain/formReducer";
import { rowDisplayName } from "../domain/rows";
import type { NamedOption, Row } from "../domain/types";
import { Modal } from "./Modal";

type AcompanhamentoPickerDialogProps = Readonly<{
    open: boolean;
    onClose: () => void;
    candidates: readonly Row[];
    selected: readonly NamedOption[];
    onToggle: (option: NamedOption) => void;
}>;

export function AcompanhamentoPickerDialog({ open, onClose, candidates, selected, onToggle }: AcompanhamentoPickerDialogProps) {
    const full = selected.length >= MAX_ACOMPANHAMENTOS;
    return (
        <Modal title={`Selecionar produtos de acompanhamento (máx. ${MAX_ACOMPANHAMENTOS})`} open={open} onClose={onClose} wide>
            <p className="mb-3 text-xs text-zinc-500">
                O chatbot oferecerá estes itens após o pedido. Selecione até {MAX_ACOMPANHAMENTOS}.
            </p>
            <div className="max-h-64 space-y-1 overflow-y-auto" role="group" aria-label="Produtos de acompanhamento">
                {candidates.map((r) => {
                    const name = rowDisplayName(r);
                    const isSel = selected.some((a) => a.id === r.id);
                    return (
                        <button
                            key={r.id}
                            type="button"
                            aria-pressed={isSel}
                            disabled={!isSel && full}
                            onClick={() => onToggle({ id: r.id, name })}
                            className={cn(
                                "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50",
                                isSel
                                    ? "border-violet-500 bg-violet-50 dark:bg-violet-950/30"
                                    : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                            )}
                        >
                            <span className="truncate">{name}</span>
                            {isSel && <CheckCircle2 className="h-4 w-4 shrink-0 text-violet-600" />}
                        </button>
                    );
                })}
            </div>
            <div className="mt-4 flex justify-end">
                <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-bold text-white hover:bg-violet-700"
                >
                    Fechar
                </button>
            </div>
        </Modal>
    );
}
