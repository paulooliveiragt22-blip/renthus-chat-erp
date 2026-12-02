import type { FormVolume, NamedOption, ProductFormMode, Row } from "./types";

export type FormFields = {
    name: string;
    /** Texto digitado na busca de nome (só no cadastro). */
    nameSearch: string;
    categoryId: string;
    isActive: boolean;
    venderComEstoqueZero: boolean;
    isAccomp: boolean;
    acomp: NamedOption[];
    volumes: FormVolume[];
};

export type ProductFormState = FormFields & {
    mode: ProductFormMode;
    open: boolean;
    /** Linha da lista em edição (`null` no cadastro). */
    selected: Row | null;
    loading: boolean;
    saving: boolean;
    /** `volId:itemId` enquanto salva um item isolado. */
    savingItemKey: string | null;
    codigoLoadingItemId: string | null;
    msg: string | null;
};

export type BusyFlags = Partial<Pick<ProductFormState, "saving" | "savingItemKey" | "loading" | "codigoLoadingItemId">>;

export type EditLoaded = {
    name: string;
    categoryId: string;
    isActive: boolean;
    venderComEstoqueZero: boolean;
    volumes: FormVolume[];
    acomp: NamedOption[];
};

export type FormAction =
    | { type: "openCreate" }
    | { type: "openEdit"; row: Row }
    | { type: "editLoaded"; data: EditLoaded }
    | { type: "close" }
    | { type: "patch"; patch: Partial<FormFields> }
    | { type: "volumes"; update: (prev: FormVolume[]) => FormVolume[] }
    | { type: "busy"; flags: BusyFlags }
    | { type: "msg"; msg: string | null };

const emptyFields: FormFields = {
    name: "",
    nameSearch: "",
    categoryId: "",
    isActive: true,
    venderComEstoqueZero: true,
    isAccomp: false,
    acomp: [],
    volumes: [],
};

export const initialFormState: ProductFormState = {
    ...emptyFields,
    mode: "create",
    open: false,
    selected: null,
    loading: false,
    saving: false,
    savingItemKey: null,
    codigoLoadingItemId: null,
    msg: null,
};

export const MAX_ACOMPANHAMENTOS = 2;

export function toggleAcomp(acomp: readonly NamedOption[], option: NamedOption): NamedOption[] {
    if (acomp.some((a) => a.id === option.id)) return acomp.filter((a) => a.id !== option.id);
    if (acomp.length >= MAX_ACOMPANHAMENTOS) return [...acomp];
    return [...acomp, option];
}

export function productFormReducer(state: ProductFormState, action: FormAction): ProductFormState {
    switch (action.type) {
        case "openCreate":
            return { ...initialFormState, mode: "create", open: true };
        case "openEdit":
            return {
                ...initialFormState,
                mode: "edit",
                open: true,
                loading: true,
                selected: action.row,
                categoryId: action.row.products.category_id ?? action.row.products.categories?.id ?? "",
            };
        case "editLoaded":
            return {
                ...state,
                ...action.data,
                isAccomp: action.data.volumes.some((v) => v.items.some((i) => i.is_acompanhamento)),
                loading: false,
            };
        case "close":
            return { ...initialFormState };
        case "patch":
            return { ...state, ...action.patch };
        case "volumes":
            return { ...state, volumes: action.update(state.volumes) };
        case "busy":
            return { ...state, ...action.flags };
        case "msg":
            return { ...state, msg: action.msg };
    }
}
