import type { ReactNode } from "react";
import { Loader2, ToggleLeft, ToggleRight, X } from "lucide-react";
import { formatBRLInput } from "@/lib/orders/helpers";
import { cn } from "@/lib/utils";
import type { FormItem, FormVolume } from "../domain/types";
import { isCaseItem, isUnSigla } from "../domain/volumes";
import type { EmbalagensEditorController } from "../hooks/useProductForm";
import { convertBtnCls, fieldLabelCls, inputCls, selectCls } from "./formStyles";
import { TagsChipInput } from "./TagsChipInput";

const digitsOnly = (v: string) => v.replaceAll(/\D/g, "").replaceAll(/^0+/g, "");

type EmbalagemItemCardProps = Readonly<{
    vol: FormVolume;
    it: FormItem;
    editor: EmbalagensEditorController;
    /** Só na edição: liga/desliga a embalagem sem removê-la. */
    showActiveToggle: boolean;
    media?: ReactNode;
    footer?: ReactNode;
}>;

export function EmbalagemItemCard({ vol, it, editor, showActiveToggle, media, footer }: EmbalagemItemCardProps) {
    const set = (p: Partial<FormItem>) => editor.updateItem(vol.id, it.id, p);
    const isUn = isUnSigla(it.siglaLabel);
    const isCase = isCaseItem(it);
    const fieldId = (name: string) => `emb-${it.id}-${name}`;

    return (
        <div
            className={cn(
                "rounded border p-3 dark:bg-zinc-900/50",
                it.is_active
                    ? "border-zinc-200 bg-white dark:border-zinc-600"
                    : "border-amber-200/80 bg-amber-50/40 opacity-80 dark:border-amber-900/40 dark:bg-amber-950/20"
            )}
        >
            <div className="flex items-start gap-3">
                {media}
                <div className="min-w-0 flex-1">
                    <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-zinc-600 dark:text-zinc-400">{it.siglaLabel}</span>
                        <div className="flex items-center gap-2">
                            {showActiveToggle && (
                                <button
                                    type="button"
                                    role="switch"
                                    aria-checked={it.is_active}
                                    title={it.is_active ? "Item ativo — clique para desativar" : "Item inativo — clique para ativar"}
                                    onClick={() => set({ is_active: !it.is_active })}
                                    className="flex items-center gap-1 text-[10px] font-semibold"
                                >
                                    {it.is_active ? (
                                        <>
                                            <ToggleRight className="h-4 w-4 text-violet-600" />
                                            <span className="text-violet-700 dark:text-violet-300">Ativo</span>
                                        </>
                                    ) : (
                                        <>
                                            <ToggleLeft className="h-4 w-4 text-zinc-400" />
                                            <span className="text-zinc-400">Inativo</span>
                                        </>
                                    )}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => editor.removeItem(vol.id, it.id)}
                                aria-label={`Remover item ${it.siglaLabel}`}
                                title={showActiveToggle ? "Remover do formulário (se já vendido, será só desativado ao salvar)" : undefined}
                                className="text-zinc-400 hover:text-red-500"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                        <div>
                            <label htmlFor={fieldId("sigla")} className={fieldLabelCls}>Sigla</label>
                            <select
                                id={fieldId("sigla")}
                                value={it.id_sigla_comercial}
                                onChange={(e) => {
                                    const s = editor.siglas.find((x) => x.id === e.target.value);
                                    set({ id_sigla_comercial: e.target.value, siglaLabel: s?.sigla ?? "" });
                                }}
                                className={cn(selectCls, "py-1.5 text-xs")}
                            >
                                {editor.siglas.map((s) => (
                                    <option key={s.id} value={s.id}>{s.sigla}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label htmlFor={fieldId("fator")} className={fieldLabelCls}>Fator</label>
                            <input
                                id={fieldId("fator")}
                                value={it.fator_conversao === 0 ? "" : it.fator_conversao}
                                onChange={(e) => {
                                    const v = e.target.value;
                                    set({ fator_conversao: v === "" ? 0 : Math.max(0, Number.parseInt(v, 10) || 0) });
                                }}
                                className={cn(inputCls, "py-1.5 text-xs")}
                                type="number"
                                min={0}
                                placeholder="1"
                            />
                        </div>
                        <div>
                            <label htmlFor={fieldId("venda")} className={fieldLabelCls}>Preço venda (R$)</label>
                            <input
                                id={fieldId("venda")}
                                value={it.preco_venda}
                                onChange={(e) => set({ preco_venda: formatBRLInput(e.target.value) })}
                                className={cn(inputCls, "py-1.5 text-xs")}
                                inputMode="numeric"
                            />
                        </div>
                        <div>
                            <label htmlFor={fieldId("custo")} className={cn(fieldLabelCls, "text-red-600 dark:text-red-400")}>
                                Preço custo (R$)
                            </label>
                            <div className="flex gap-1">
                                <input
                                    id={fieldId("custo")}
                                    value={it.preco_custo}
                                    onChange={(e) => set({ preco_custo: formatBRLInput(e.target.value) })}
                                    className={cn(inputCls, "border-red-100 py-1.5 text-xs")}
                                    inputMode="numeric"
                                    placeholder="0,00"
                                />
                                {isCase && (
                                    <button type="button" onClick={() => editor.custoToUn(vol.id, it)} className={convertBtnCls} title="Calcular custo da UN (custo CX ÷ fator)">
                                        →UN
                                    </button>
                                )}
                                {isUn && (
                                    <button type="button" onClick={() => editor.custoToCx(vol.id, it)} className={convertBtnCls} title="Calcular custo da CX (custo UN × fator)">
                                        →CX
                                    </button>
                                )}
                            </div>
                        </div>
                        <div>
                            <label htmlFor={fieldId("estoque")} className={fieldLabelCls}>Estoque / Est. mín.</label>
                            <div className="flex gap-1">
                                <input
                                    id={fieldId("estoque")}
                                    value={it.estoque}
                                    onChange={(e) => set({ estoque: digitsOnly(e.target.value) })}
                                    placeholder="0"
                                    className={cn(inputCls, "w-14 py-1.5 text-xs")}
                                    inputMode="numeric"
                                />
                                <input
                                    value={it.estoque_minimo}
                                    onChange={(e) => set({ estoque_minimo: digitsOnly(e.target.value) })}
                                    placeholder="mín"
                                    aria-label="Estoque mínimo"
                                    className={cn(inputCls, "w-12 py-1.5 text-xs")}
                                    inputMode="numeric"
                                    title="Est. mínimo"
                                />
                                {isCase && (
                                    <button type="button" onClick={() => editor.estoqueToUn(vol.id, it)} className={convertBtnCls} title="Calcular estoque UN (CX × fator)">
                                        →UN
                                    </button>
                                )}
                                {isUn && (
                                    <button type="button" onClick={() => editor.estoqueToCx(vol.id, it)} className={convertBtnCls} title="Calcular estoque CX (UN ÷ fator)">
                                        →CX
                                    </button>
                                )}
                            </div>
                        </div>
                        <div>
                            <label htmlFor={fieldId("nome")} className={fieldLabelCls}>Nome do item</label>
                            <input
                                id={fieldId("nome")}
                                value={it.descricao}
                                onChange={(e) => set({ descricao: e.target.value.toUpperCase() })}
                                placeholder="Ex: CX 15UN"
                                className={cn(inputCls, "py-1.5 text-xs uppercase")}
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label htmlFor={fieldId("detalhes")} className={fieldLabelCls}>
                                Descrição <span className="font-normal text-zinc-400">(ingredientes)</span>
                            </label>
                            <input
                                id={fieldId("detalhes")}
                                value={it.detalhes}
                                onChange={(e) => set({ detalhes: e.target.value })}
                                placeholder="Ex.: carne, tomate, alface, queijo…"
                                className={cn(inputCls, "py-1.5 text-xs")}
                                title="O bot usa isto quando o cliente pergunta o que acompanha / o que tem no produto"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label htmlFor={fieldId("info")} className={fieldLabelCls}>
                                Informações / detalhes <span className="font-normal text-zinc-400">(preparo)</span>
                            </label>
                            <textarea
                                id={fieldId("info")}
                                value={it.informacoes}
                                onChange={(e) => set({ informacoes: e.target.value })}
                                placeholder="Como é feito, ponto da carne, acompanhamentos extras…"
                                rows={2}
                                className={cn(inputCls, "py-1.5 text-xs")}
                                title="Info extra do prato/produto — não confundir com ingredientes"
                            />
                        </div>
                        <div>
                            <label htmlFor={fieldId("serve")} className={fieldLabelCls}>
                                Serve até <span className="font-normal text-zinc-400">(pessoas)</span>
                            </label>
                            <input
                                id={fieldId("serve")}
                                value={it.serve_ate}
                                onChange={(e) => set({ serve_ate: e.target.value.replaceAll(/\D/g, "").slice(0, 2) })}
                                inputMode="numeric"
                                placeholder="Ex.: 4"
                                className={cn(inputCls, "py-1.5 text-xs")}
                                title="O bot usa isto em recomendações do tipo pizza para 4 pessoas"
                            />
                        </div>
                        <div>
                            <label htmlFor={fieldId("codigo")} className={fieldLabelCls}>Código</label>
                            <div className="flex gap-1">
                                <input
                                    id={fieldId("codigo")}
                                    value={it.codigo_interno}
                                    onChange={(e) => set({ codigo_interno: e.target.value })}
                                    placeholder="INT-1000"
                                    className={cn(inputCls, "py-1.5 text-xs")}
                                />
                                <button
                                    type="button"
                                    onClick={() => editor.gerarCodigo(it.id)}
                                    disabled={!!editor.codigoLoadingItemId}
                                    className="shrink-0 rounded border border-violet-300 bg-violet-50 px-1.5 py-1 text-[10px] font-semibold text-violet-700 hover:bg-violet-100 dark:border-violet-700 dark:bg-violet-900/30 dark:text-violet-300"
                                    title="Gerar próximo código interno"
                                >
                                    {editor.codigoLoadingItemId === it.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "Gerar"}
                                </button>
                            </div>
                        </div>
                        <div>
                            <label htmlFor={fieldId("ean")} className={fieldLabelCls}>
                                EAN {isUn ? "(UN)" : `(${it.siglaLabel || "CX"})`}
                            </label>
                            <input
                                id={fieldId("ean")}
                                value={it.codigo_barras_ean}
                                onChange={(e) => set({ codigo_barras_ean: e.target.value })}
                                placeholder="789..."
                                className={cn(inputCls, "py-1.5 text-xs")}
                                inputMode="numeric"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <span className={fieldLabelCls}>
                                Tags / Sinônimos <span className="font-normal text-zinc-400">(usado no chatbot)</span>
                            </span>
                            <TagsChipInput
                                value={it.tags}
                                onChange={(tags) => set({ tags })}
                                placeholder="latinha gelada…"
                                aria-label="Tags / sinônimos"
                                className="py-1"
                            />
                        </div>
                    </div>
                    {footer}
                </div>
            </div>
        </div>
    );
}
