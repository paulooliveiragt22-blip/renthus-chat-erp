import { useState } from "react";
import { CheckCircle2, Loader2, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { productLevelImages, resolveItemImages } from "../domain/images";
import type { Category } from "../domain/types";
import type { ProductFormController } from "../hooks/useProductForm";
import { AcompanhamentoPickerDialog } from "./AcompanhamentoPickerDialog";
import { EmbalagensEditor } from "./EmbalagensEditor";
import { ItemPhoto } from "./ItemPhoto";
import { Modal } from "./Modal";
import { primaryOrangeBtnCls, sectionCls, selectCls } from "./formStyles";
import { ProductFlagsBar } from "./ProductFlagsBar";
import { ProductNameInput, ProductNameSearch } from "./ProductNameField";
import { ProductPhotoField } from "./ProductPhotoField";
import { QuickCreateCategoryDialog, QuickCreateSiglaDialog, QuickCreateUnitTypeDialog } from "./QuickCreateDialogs";

type ProductFormDialogProps = Readonly<{
    form: ProductFormController;
    categories: readonly Category[];
}>;

const HINT = {
    create: "Tamanho é opcional (produtos sem medida, ex: hambúrguer). Cada embalagem pode ter UN, CX, etc. Use →UN/→CX para aplicar fator.",
    edit: "Tamanho é opcional (produtos sem medida, ex: hambúrguer). Preço custo, estoque e tags por item. Botões →UN e →CX aplicam fator.",
} as const;

export function ProductFormDialog({ form, categories }: ProductFormDialogProps) {
    const { state, images, editor } = form;
    const [categoryOpen, setCategoryOpen] = useState(false);
    const [siglaOpen, setSiglaOpen] = useState(false);
    const [unitTypeOpen, setUnitTypeOpen] = useState(false);
    const [acompOpen, setAcompOpen] = useState(false);

    const isEdit = state.mode === "edit";
    const selected = state.selected;
    const busy = state.saving || state.loading || !!state.savingItemKey;

    const title = isEdit
        ? `Editar: ${state.name || selected?.products.name || ""}`.trim()
        : "Cadastrar novo produto";

    const footer = (
        <>
            {!state.loading && (
                <ProductFlagsBar
                    isActive={state.isActive}
                    onActiveChange={(isActive) => form.patch({ isActive })}
                    venderComEstoqueZero={state.venderComEstoqueZero}
                    onVenderZeroChange={(venderComEstoqueZero) => form.patch({ venderComEstoqueZero })}
                    isAccomp={state.isAccomp}
                    onAccompChange={(isAccomp) => form.patch({ isAccomp })}
                    onOpenAcomp={() => setAcompOpen(true)}
                    acompNames={state.acomp.map((a) => a.name)}
                    compact={!isEdit}
                />
            )}
            <div className="flex flex-wrap gap-2">
                <button
                    type="button"
                    onClick={form.save}
                    disabled={busy}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-violet-600 py-2 text-sm font-bold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                    {state.saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    {state.saving ? "Salvando…" : isEdit ? "Salvar produto" : "Cadastrar"}
                </button>
                {isEdit && (
                    <button
                        type="button"
                        disabled={busy || !selected}
                        onClick={form.removeProduct}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-60 dark:border-red-900/50 dark:text-red-400 dark:hover:bg-red-950/30"
                    >
                        <Trash2 className="h-4 w-4" />
                        Excluir
                    </button>
                )}
                <button
                    type="button"
                    onClick={form.close}
                    className="rounded-lg border border-zinc-200 px-4 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
                >
                    Cancelar
                </button>
            </div>
        </>
    );

    return (
        <Modal title={title} open={state.open} onClose={form.close} wide footer={footer}>
            <div className="flex flex-col gap-5">
                {state.loading ? (
                    <div className="flex items-center justify-center py-12" role="status" aria-label="Carregando produto">
                        <Loader2 className="h-8 w-8 animate-spin text-violet-500" />
                    </div>
                ) : (
                    <>
                        {isEdit ? (
                            <ProductNameInput value={state.name} onChange={(name) => form.patch({ name })} />
                        ) : (
                            <ProductNameSearch
                                name={state.name}
                                search={state.nameSearch}
                                options={form.nameOptions}
                                onSearchChange={(nameSearch) => form.patch({ name: "", nameSearch })}
                                onPick={(name) => form.patch({ name, nameSearch: name })}
                            />
                        )}

                        <ProductPhotoField
                            saved={isEdit ? productLevelImages(images.images) : []}
                            pendingFile={images.productFile}
                            onPick={images.setProductFile}
                            onRemove={selected ? (imageId) => void images.remove(selected.product_id, imageId) : undefined}
                            onUploadNow={
                                isEdit && selected && images.productFile
                                    ? () => {
                                          const file = images.productFile;
                                          if (!file) return;
                                          void images.upload(selected.product_id, file).then(() => images.setProductFile(null));
                                      }
                                    : undefined
                            }
                            uploading={images.uploading}
                            hint={isEdit ? "geral — aparece quando não há foto de embalagem" : "opcional"}
                        />

                        <section className={sectionCls}>
                            <div className="mb-3 flex items-center justify-between">
                                <div>
                                    <label htmlFor="product-category" className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                                        Categoria
                                    </label>
                                    {!isEdit && <p className="text-xs text-zinc-400">Selecione para compor o nome do produto</p>}
                                </div>
                                <button type="button" onClick={() => setCategoryOpen(true)} className={primaryOrangeBtnCls}>
                                    <Plus className="h-3 w-3" /> Nova
                                </button>
                            </div>
                            <select
                                id="product-category"
                                value={state.categoryId}
                                onChange={(e) => form.patch({ categoryId: e.target.value })}
                                className={selectCls}
                            >
                                <option value="">Selecione…</option>
                                {categories.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </section>

                        <EmbalagensEditor
                            editor={editor}
                            hint={HINT[state.mode]}
                            onNewSigla={() => setSiglaOpen(true)}
                            onNewUnitType={() => setUnitTypeOpen(true)}
                            showActiveToggle={isEdit}
                            renderItemMedia={
                                isEdit && selected
                                    ? (vol, it) => (
                                          <ItemPhoto
                                              label={it.siglaLabel}
                                              images={resolveItemImages(images.images, vol.id, it.id)}
                                              pendingFile={images.itemFiles[it.id]}
                                              onPick={(file) => images.setItemFile(it.id, file)}
                                              onRemove={(imageId) => void images.remove(selected.product_id, imageId)}
                                          />
                                      )
                                    : undefined
                            }
                            renderItemFooter={
                                isEdit
                                    ? (vol, it) => {
                                          const itemSaving = state.savingItemKey === `${vol.id}:${it.id}`;
                                          return (
                                              <div className="mt-3 flex justify-end">
                                                  <button
                                                      type="button"
                                                      disabled={itemSaving || state.saving || images.uploading || state.loading}
                                                      onClick={() => form.saveItem(vol.id, it.id)}
                                                      className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-60"
                                                  >
                                                      {itemSaving ? (
                                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                                      ) : (
                                                          <CheckCircle2 className="h-3.5 w-3.5" />
                                                      )}
                                                      {itemSaving ? "Salvando…" : images.itemFiles[it.id] ? "Salvar item + foto" : "Salvar item"}
                                                  </button>
                                              </div>
                                          );
                                      }
                                    : undefined
                            }
                        />
                    </>
                )}

                {state.msg && (
                    <p
                        role={state.msg.startsWith("✓") ? "status" : "alert"}
                        className={cn("text-xs font-semibold", state.msg.startsWith("✓") ? "text-emerald-600" : "text-red-600")}
                    >
                        {state.msg}
                    </p>
                )}

                {isEdit && (
                    <p className="text-[11px] text-zinc-400">
                        Use <span className="font-semibold">Salvar item + foto</span> — cada sigla (UN/CX) tem foto própria. Item{" "}
                        <span className="font-semibold">Inativo</span> some do PDV/chat/cardápio. Produto já vendido não é apagado — só
                        desativa.
                    </p>
                )}
            </div>

            <QuickCreateCategoryDialog open={categoryOpen} onClose={() => setCategoryOpen(false)} onCreate={form.quickCreateCategory} />
            <QuickCreateSiglaDialog open={siglaOpen} onClose={() => setSiglaOpen(false)} onCreate={form.quickCreateSigla} />
            <QuickCreateUnitTypeDialog open={unitTypeOpen} onClose={() => setUnitTypeOpen(false)} onCreate={form.quickCreateUnitType} />
            <AcompanhamentoPickerDialog
                open={acompOpen}
                onClose={() => setAcompOpen(false)}
                candidates={form.acompCandidates}
                selected={state.acomp}
                onToggle={form.toggleAcomp}
            />
        </Modal>
    );
}
