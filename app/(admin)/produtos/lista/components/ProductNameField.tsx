import { useState } from "react";
import { cn } from "@/lib/utils";
import type { NamedOption } from "../domain/types";
import { inputCls, sectionCls } from "./formStyles";

const labelCls = "mb-1 block text-xs font-bold text-zinc-700 dark:text-zinc-300";

export function ProductNameInput({ value, onChange }: Readonly<{ value: string; onChange: (v: string) => void }>) {
    return (
        <section className={sectionCls}>
            <label htmlFor="product-name" className={labelCls}>
                Nome do produto
            </label>
            <input
                id="product-name"
                value={value}
                onChange={(e) => onChange(e.target.value.toUpperCase())}
                placeholder="Ex: HEINEKEN"
                className={cn(inputCls, "uppercase")}
            />
        </section>
    );
}

type ProductNameSearchProps = Readonly<{
    name: string;
    search: string;
    options: readonly NamedOption[];
    onSearchChange: (search: string) => void;
    onPick: (name: string) => void;
}>;

/** Cadastro: reaproveita um produto existente pelo nome ou cria um novo (nome único por empresa). */
export function ProductNameSearch({ name, search, options, onSearchChange, onPick }: ProductNameSearchProps) {
    const [open, setOpen] = useState(false);
    const listId = "product-name-options";
    const showList = open && search.length >= 1;

    const pick = (value: string) => {
        onPick(value.toUpperCase());
        setOpen(false);
    };

    return (
        <section className={sectionCls}>
            <label htmlFor="product-name-search" className={labelCls}>
                Nome do produto
            </label>
            <p className="mb-2 text-[11px] text-zinc-400">Busque um produto existente ou digite um nome novo (único por empresa)</p>
            <div className="relative">
                <input
                    id="product-name-search"
                    role="combobox"
                    aria-expanded={showList}
                    aria-controls={listId}
                    aria-autocomplete="list"
                    value={name || search}
                    onChange={(e) => {
                        onSearchChange(e.target.value.toUpperCase());
                        setOpen(true);
                    }}
                    onFocus={() => setOpen(true)}
                    placeholder="Ex: Skol, Heineken 600ml…"
                    className={inputCls}
                />
                {showList && (
                    <div
                        id={listId}
                        role="listbox"
                        className="absolute left-0 right-0 top-full z-10 mt-1 max-h-40 overflow-auto rounded-lg border border-zinc-200 bg-white shadow-lg dark:border-zinc-700 dark:bg-zinc-900"
                    >
                        {options.length > 0 ? (
                            options.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    role="option"
                                    aria-selected={name === opt.name.toUpperCase()}
                                    onClick={() => pick(opt.name)}
                                    className="flex w-full truncate px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                                >
                                    {opt.name}
                                </button>
                            ))
                        ) : (
                            <button
                                type="button"
                                role="option"
                                aria-selected={false}
                                onClick={() => pick(search)}
                                className="flex w-full truncate px-3 py-2 text-left text-sm text-violet-600 hover:bg-violet-50 dark:hover:bg-violet-900/20"
                            >
                                Criar novo: &quot;{search}&quot;
                            </button>
                        )}
                    </div>
                )}
            </div>
        </section>
    );
}
