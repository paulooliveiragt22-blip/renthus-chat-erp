import type { ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FormItem, FormVolume } from "../domain/types";
import type { EmbalagensEditorController } from "../hooks/useProductForm";
import { EmbalagemItemCard } from "./EmbalagemItemCard";
import { inputCls, primaryOrangeBtnCls, sectionCls, selectCls } from "./formStyles";

type EmbalagensEditorProps = Readonly<{
    editor: EmbalagensEditorController;
    hint: string;
    onNewSigla: () => void;
    onNewUnitType: () => void;
    showActiveToggle: boolean;
    renderItemMedia?: (vol: FormVolume, it: FormItem) => ReactNode;
    renderItemFooter?: (vol: FormVolume, it: FormItem) => ReactNode;
}>;

export function EmbalagensEditor({
    editor,
    hint,
    onNewSigla,
    onNewUnitType,
    showActiveToggle,
    renderItemMedia,
    renderItemFooter,
}: EmbalagensEditorProps) {
    return (
        <section className={sectionCls} aria-labelledby="embalagens-title">
            <div className="mb-3 flex items-center justify-between">
                <h3 id="embalagens-title" className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Embalagens
                </h3>
                <div className="flex gap-2">
                    <button
                        type="button"
                        onClick={onNewSigla}
                        className="rounded-md border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                    >
                        Nova sigla
                    </button>
                    <button
                        type="button"
                        onClick={onNewUnitType}
                        className="rounded-md border border-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                    >
                        Nova medida
                    </button>
                    <button type="button" onClick={editor.addVolume} className={primaryOrangeBtnCls}>
                        <Plus className="h-3 w-3" /> Adicionar embalagem
                    </button>
                </div>
            </div>
            <p className="mb-3 text-[11px] text-zinc-400">{hint}</p>

            {editor.volumes.length === 0 ? (
                <p className="rounded-lg border border-dashed border-zinc-200 py-6 text-center text-sm text-zinc-400 dark:border-zinc-700">
                    Nenhuma embalagem. Clique em &quot;Adicionar embalagem&quot; para começar.
                </p>
            ) : (
                <div className="space-y-4">
                    {editor.volumes.map((vol) => (
                        <div key={vol.id} className="rounded-lg border border-zinc-200 bg-zinc-50/50 p-4 dark:border-zinc-700 dark:bg-zinc-800/50">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">
                                        Tamanho <span className="font-normal text-zinc-400">(opcional)</span>
                                    </span>
                                    <input
                                        value={vol.volume_quantidade}
                                        onChange={(e) => editor.updateVolume(vol.id, { volume_quantidade: e.target.value })}
                                        placeholder="350, P, 1,5…"
                                        aria-label="Tamanho"
                                        inputMode="text"
                                        className={cn(inputCls, "w-28 py-1.5 text-xs")}
                                    />
                                    <select
                                        value={vol.id_unit_type ?? ""}
                                        aria-label="Unidade do tamanho"
                                        onChange={(e) => {
                                            const val = e.target.value || null;
                                            const u = editor.unitTypes.find((x) => x.id === val);
                                            editor.updateVolume(vol.id, { id_unit_type: val, unitLabel: u?.sigla ?? "ml" });
                                        }}
                                        className={cn(selectCls, "w-24 py-1.5 text-xs")}
                                    >
                                        <option value="">—</option>
                                        {editor.unitTypes.map((u) => (
                                            <option key={u.id} value={u.id}>{u.sigla}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="flex items-center gap-1">
                                    <button
                                        type="button"
                                        onClick={() => editor.addItem(vol.id)}
                                        className="rounded-md bg-violet-600 px-2 py-1 text-xs font-bold text-white hover:bg-violet-700"
                                    >
                                        <Plus className="inline h-3 w-3" /> Item
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => editor.removeVolume(vol.id)}
                                        aria-label="Remover embalagem"
                                        className="rounded-md border border-zinc-200 p-1 text-zinc-400 hover:bg-red-50 hover:text-red-500 dark:border-zinc-700"
                                    >
                                        <X className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>

                            {vol.items.length === 0 ? (
                                <p className="rounded border border-dashed border-zinc-200 py-3 text-center text-xs text-zinc-400 dark:border-zinc-600">
                                    Nenhum item. Clique em &quot;+ Item&quot;.
                                </p>
                            ) : (
                                <div className="space-y-2">
                                    {vol.items.map((it) => (
                                        <EmbalagemItemCard
                                            key={it.id}
                                            vol={vol}
                                            it={it}
                                            editor={editor}
                                            showActiveToggle={showActiveToggle}
                                            media={renderItemMedia?.(vol, it)}
                                            footer={renderItemFooter?.(vol, it)}
                                        />
                                    ))}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
