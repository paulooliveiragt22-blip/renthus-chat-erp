import { useReducer, useRef } from "react";
import {
    createCategory,
    createProduct,
    createSigla,
    createUnitType,
    deleteProduct,
    errorMessage,
    fetchProductDetail,
    nextCodigoInterno,
    updateProduct,
} from "../data/productsApi";
import {
    initialFormState,
    productFormReducer,
    toggleAcomp,
    type BusyFlags,
    type FormFields,
} from "../domain/formReducer";
import {
    buildCreateBody,
    buildUpdateBody,
    reservedCodigoInternos,
    validateProductForm,
    type ProductDraft,
} from "../domain/payload";
import { rowDisplayName } from "../domain/rows";
import type { FormItem, FormVolume, NamedOption, Row } from "../domain/types";
import {
    appendItem,
    applyCodigo,
    applyCustoToCx,
    applyCustoToUn,
    applyEstoqueToCx,
    applyEstoqueToUn,
    newFormItem,
    newFormVolume,
    removeItem,
    removeVolume,
    resolveSavedItemId,
    updateItem,
    updateVolume,
} from "../domain/volumes";
import type { ProductListController } from "./useProductList";
import { useProductImages } from "./useProductImages";
import { useProductNameSearch } from "./useProductNameSearch";

type Deps = {
    companyId: string | null | undefined;
    list: ProductListController;
};

export function useProductForm({ companyId, list }: Deps) {
    const [state, dispatch] = useReducer(productFormReducer, initialFormState);
    const editRequest = useRef(0);
    const volumesRef = useRef(state.volumes);
    volumesRef.current = state.volumes;
    const report = (msg: string) => dispatch({ type: "msg", msg });
    const images = useProductImages(report);
    const nameOptions = useProductNameSearch(state.nameSearch, state.open && state.mode === "create");

    const patch = (p: Partial<FormFields>) => dispatch({ type: "patch", patch: p });
    const busy = (flags: BusyFlags) => dispatch({ type: "busy", flags });
    const setVolumes = (update: (prev: FormVolume[]) => FormVolume[]) => dispatch({ type: "volumes", update });
    const fail = (prefix: string, e: unknown) => report(`${prefix}: ${errorMessage(e)}`);

    function draft(): ProductDraft {
        return {
            categoryId: state.categoryId,
            name: state.mode === "create" ? state.name || state.nameSearch : state.name,
            isActive: state.isActive,
            venderComEstoqueZero: state.venderComEstoqueZero,
            isAccomp: state.isAccomp,
            acompanhamentoIds: state.acomp.map((a) => a.id),
            volumes: state.volumes,
        };
    }

    function close() {
        editRequest.current += 1;
        images.reset();
        dispatch({ type: "close" });
    }

    function openCreate() {
        editRequest.current += 1;
        images.reset();
        dispatch({ type: "openCreate" });
    }

    async function openEdit(row: Row) {
        const request = ++editRequest.current;
        images.reset();
        dispatch({ type: "openEdit", row });
        try {
            const detail = await fetchProductDetail(row.product_id, row.id);
            if (request !== editRequest.current) return;
            if (!detail) {
                report("Produto não encontrado.");
                busy({ loading: false });
                return;
            }
            const acomp = detail.acompanhamentoIds.map((id) => {
                const r = list.rows.find((x) => x.id === id);
                return { id, name: r ? rowDisplayName(r) : "—" };
            });
            dispatch({
                type: "editLoaded",
                data: {
                    name: detail.name,
                    categoryId: detail.categoryId,
                    isActive: detail.isActive,
                    venderComEstoqueZero: detail.venderComEstoqueZero,
                    volumes: detail.volumes,
                    acomp,
                },
            });
            await images.load(row.product_id);
        } catch (e: unknown) {
            if (request !== editRequest.current) return;
            fail("Erro ao carregar", e);
            busy({ loading: false });
        }
    }

    async function saveCreate() {
        if (!companyId) return report("Nenhuma empresa ativa.");
        const d = draft();
        const invalid = validateProductForm("create", d);
        if (invalid) return report(invalid);
        busy({ saving: true });
        dispatch({ type: "msg", msg: null });
        try {
            const { productId } = await createProduct(buildCreateBody(d));
            if (images.productFile && productId) await images.upload(productId, images.productFile);
            close();
            list.setNotice({ kind: "success", text: "✓ Produto cadastrado." });
            await list.reload({ silent: true });
        } catch (e: unknown) {
            fail("Erro", e);
        } finally {
            busy({ saving: false });
        }
    }

    /** Sem `item`: salva o produto inteiro e fecha. Com `item`: salva e envia a foto pendente daquela embalagem. */
    async function persistEdit(item?: { volId: string; itemId: string }) {
        const selected = state.selected;
        if (!selected || !companyId) return;
        const d = draft();
        const invalid = validateProductForm("edit", d);
        if (invalid) return report(invalid);

        busy(item ? { savingItemKey: `${item.volId}:${item.itemId}` } : { saving: true });
        dispatch({ type: "msg", msg: null });
        try {
            await updateProduct(selected.product_id, buildUpdateBody(d));

            if (!item && images.productFile) {
                await images.upload(selected.product_id, images.productFile);
                images.setProductFile(null);
            }

            const before = state.volumes;
            let after: FormVolume[] | null = null;
            try {
                after = (await fetchProductDetail(selected.product_id, selected.id))?.volumes ?? null;
            } catch {
                /* mantém o formulário atual; ids temporários serão resolvidos no próximo save */
            }
            if (after) {
                const reloaded = after;
                setVolumes(() => reloaded);
            }

            const pendingFile = item ? images.itemFiles[item.itemId] : undefined;
            if (item && pendingFile) {
                const embalagemId = after ? resolveSavedItemId(before, after, item.itemId) : item.itemId;
                await images.upload(selected.product_id, pendingFile, { embalagemId });
                images.clearItemFile(item.itemId);
            }

            await images.load(selected.product_id);
            await list.reload({ silent: true });

            if (item) {
                report("✓ Item salvo.");
            } else {
                close();
                list.setNotice({ kind: "success", text: "✓ Produto salvo." });
            }
        } catch (e: unknown) {
            fail("Erro", e);
        } finally {
            busy({ saving: false, savingItemKey: null });
        }
    }

    async function removeProduct() {
        const selected = state.selected;
        if (!selected) return;
        const ok = window.confirm(
            "Excluir este produto?\n\nSe já tiver sido vendido, ele será apenas desativado (não apaga o histórico)."
        );
        if (!ok) return;
        busy({ saving: true });
        dispatch({ type: "msg", msg: null });
        try {
            const { deactivated } = await deleteProduct(selected.product_id);
            close();
            list.setNotice({
                kind: "success",
                text: deactivated ? "✓ Produto desativado (já havia vendas)." : "✓ Produto excluído.",
            });
            await list.reload({ silent: true });
        } catch (e: unknown) {
            fail("Erro", e);
        } finally {
            busy({ saving: false });
        }
    }

    async function gerarCodigo(itemId: string) {
        busy({ codigoLoadingItemId: itemId });
        dispatch({ type: "msg", msg: null });
        try {
            const reserved = reservedCodigoInternos(volumesRef.current, itemId);
            const codigo = await nextCodigoInterno(reserved);
            setVolumes((prev) => applyCodigo(prev, itemId, codigo));
        } catch (e: unknown) {
            fail("Erro ao gerar código", e);
        } finally {
            busy({ codigoLoadingItemId: null });
        }
    }

    async function quickCreateCategory(name: string): Promise<boolean> {
        if (!name.trim() || !companyId) return false;
        try {
            const id = await createCategory(name);
            await list.reloadCategories();
            patch({ categoryId: id });
            return true;
        } catch (e: unknown) {
            fail("Erro", e);
            return false;
        }
    }

    async function quickCreateSigla(sigla: string, descricao: string): Promise<boolean> {
        if (!sigla.trim() || !companyId) return false;
        try {
            list.addSigla(await createSigla(sigla, descricao));
            return true;
        } catch (e: unknown) {
            fail("Erro", e);
            return false;
        }
    }

    async function quickCreateUnitType(sigla: string, descricao: string): Promise<boolean> {
        if (!sigla.trim() || !companyId) return false;
        try {
            const unit = await createUnitType(sigla, descricao);
            list.addUnitType(unit);
            return true;
        } catch (e: unknown) {
            fail("Erro", e);
            return false;
        }
    }

    const editor = {
        volumes: state.volumes,
        siglas: list.siglas,
        unitTypes: list.unitTypes,
        codigoLoadingItemId: state.codigoLoadingItemId,
        addVolume: () => setVolumes((prev) => [...prev, newFormVolume()]),
        removeVolume: (volId: string) => setVolumes((prev) => removeVolume(prev, volId)),
        updateVolume: (volId: string, p: Partial<FormVolume>) => setVolumes((prev) => updateVolume(prev, volId, p)),
        addItem: (volId: string) =>
            setVolumes((prev) => appendItem(prev, volId, newFormItem(prev.find((v) => v.id === volId), list.siglas))),
        removeItem: (volId: string, itemId: string) => setVolumes((prev) => removeItem(prev, volId, itemId)),
        updateItem: (volId: string, itemId: string, p: Partial<FormItem>) =>
            setVolumes((prev) => updateItem(prev, volId, itemId, p)),
        custoToUn: (volId: string, it: FormItem) => setVolumes((prev) => applyCustoToUn(prev, volId, it)),
        custoToCx: (volId: string, it: FormItem) => setVolumes((prev) => applyCustoToCx(prev, volId, it)),
        estoqueToUn: (volId: string, it: FormItem) => setVolumes((prev) => applyEstoqueToUn(prev, volId, it)),
        estoqueToCx: (volId: string, it: FormItem) => setVolumes((prev) => applyEstoqueToCx(prev, volId, it)),
        gerarCodigo: (itemId: string) => void gerarCodigo(itemId),
    };

    const acompCandidates =
        state.mode === "edit" && state.selected
            ? list.rows.filter((r) => r.product_id !== state.selected?.product_id)
            : list.rows;

    return {
        state,
        images,
        nameOptions,
        editor,
        acompCandidates,
        patch,
        openCreate,
        openEdit: (row: Row) => void openEdit(row),
        close,
        save: () => void (state.mode === "create" ? saveCreate() : persistEdit()),
        saveItem: (volId: string, itemId: string) => void persistEdit({ volId, itemId }),
        removeProduct: () => void removeProduct(),
        toggleAcomp: (option: NamedOption) => patch({ acomp: toggleAcomp(state.acomp, option) }),
        quickCreateCategory,
        quickCreateSigla,
        quickCreateUnitType,
    };
}

export type ProductFormController = ReturnType<typeof useProductForm>;
export type EmbalagensEditorController = ProductFormController["editor"];
