import { useEffect, useState } from "react";
import { searchProductNames } from "../data/productsApi";
import type { NamedOption } from "../domain/types";

const DEBOUNCE_MS = 200;

/** Sugestões de nome de produto existente enquanto o usuário digita no cadastro. */
export function useProductNameSearch(query: string, enabled: boolean): NamedOption[] {
    const [options, setOptions] = useState<NamedOption[]>([]);
    const q = query.trim();
    const active = enabled && q.length > 0;

    useEffect(() => {
        if (!active) return;
        let stale = false;
        const timer = setTimeout(() => {
            searchProductNames(q)
                .then((found) => {
                    if (!stale) setOptions(found);
                })
                .catch(() => {
                    if (!stale) setOptions([]);
                });
        }, DEBOUNCE_MS);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
    }, [q, active]);

    return active ? options : [];
}
