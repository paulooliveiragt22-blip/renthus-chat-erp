import { useCallback, useEffect, useRef, useState } from "react";
import {
    errorMessage,
    fetchCategories,
    fetchProductList,
    setProductActive,
} from "../data/productsApi";
import type { Category, Row, SiglaOption, UnitTypeOption } from "../domain/types";

/**
 * `products`/`produto_embalagens` não estão em `supabase_realtime` e a RLS é service_role only —
 * `postgres_changes` no browser nunca recebe evento. Polling via API é o caminho canônico.
 */
const POLL_MS = 15_000;
const FLASH_MS = 1_500;

export type Notice = { kind: "success" | "error"; text: string };

export function useProductList(companyId: string | null | undefined) {
    const [rows, setRows] = useState<Row[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [siglas, setSiglas] = useState<SiglaOption[]>([]);
    const [unitTypes, setUnitTypes] = useState<UnitTypeOption[]>([]);
    const [loading, setLoading] = useState(true);
    const [notice, setNotice] = useState<Notice | null>(null);
    const [flashId, setFlashId] = useState<string | null>(null);
    const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    /** `silent`: refresh em background (poll / pós-salvar) sem trocar a tabela por skeletons. */
    const reload = useCallback(
        async (opts?: { silent?: boolean }) => {
            if (!companyId) {
                setLoading(false);
                return;
            }
            if (!opts?.silent) setLoading(true);
            try {
                const data = await fetchProductList();
                setRows(data.rows);
                setCategories(data.categories);
                if (data.siglas.length) setSiglas(data.siglas);
                setUnitTypes(data.unitTypes);
                setNotice((prev) => (prev?.kind === "error" ? null : prev));
            } catch (e: unknown) {
                setNotice({ kind: "error", text: `Erro: ${errorMessage(e)}` });
            } finally {
                setLoading(false);
            }
        },
        [companyId]
    );

    useEffect(() => {
        void reload();
    }, [reload]);

    useEffect(() => {
        if (!companyId) return;
        const timer = setInterval(() => {
            if (!document.hidden) void reload({ silent: true });
        }, POLL_MS);
        return () => clearInterval(timer);
    }, [companyId, reload]);

    useEffect(() => () => {
        if (flashTimer.current) clearTimeout(flashTimer.current);
    }, []);

    const flashRow = useCallback((id: string) => {
        setFlashId(id);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setFlashId(null), FLASH_MS);
    }, []);

    const toggleActive = useCallback(
        async (row: Row) => {
            const next = !row.is_active;
            const apply = (value: boolean) =>
                setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, is_active: value } : r)));
            apply(next);
            try {
                await setProductActive(row.product_id, next);
                flashRow(row.id);
            } catch (e: unknown) {
                apply(!next);
                setNotice({ kind: "error", text: `Erro: ${errorMessage(e)}` });
            }
        },
        [flashRow]
    );

    const reloadCategories = useCallback(async () => {
        try {
            setCategories(await fetchCategories());
        } catch {
            /* a lista atual continua válida; o próximo poll corrige */
        }
    }, []);

    const addSigla = useCallback((sigla: SiglaOption) => {
        setSiglas((prev) => [...prev, sigla]);
    }, []);

    const addUnitType = useCallback((unit: UnitTypeOption) => {
        setUnitTypes((prev) => (prev.some((u) => u.id === unit.id) ? prev : [...prev, unit]));
    }, []);

    return {
        rows,
        categories,
        siglas,
        unitTypes,
        loading,
        notice,
        setNotice,
        flashId,
        reload,
        reloadCategories,
        addSigla,
        addUnitType,
        toggleActive,
    };
}

export type ProductListController = ReturnType<typeof useProductList>;
