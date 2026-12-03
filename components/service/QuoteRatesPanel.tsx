"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { centsFromReaisInput, type QuoteRateUnit, type QuoteRateView } from "@/src/service/domain/measureQuote";
import { reaisFromCents } from "@/src/service/domain/offeringSpeech";

function readRow(raw: unknown): QuoteRateView[] {
    if (!raw || typeof raw !== "object") return [];
    const row = raw as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.name !== "string") return [];
    if (row.unit !== "m2" && row.unit !== "human") return [];
    return [{
        id: row.id,
        name: row.name,
        unit: row.unit,
        priceCents: typeof row.price_cents === "number" ? row.price_cents : null,
        active: row.active !== false,
    }];
}

function priceLabel(row: QuoteRateView): string {
    if (row.unit === "human") return "Sob consulta, com foto ou projeto";
    if (row.priceCents == null) return "Sem preço — o chat não fecha este item";
    return `${reaisFromCents(row.priceCents)} o m²`;
}

export function QuoteRatesPanel() {
    const [rows, setRows] = useState<QuoteRateView[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<string | null>(null);
    const [name, setName] = useState("");
    const [unit, setUnit] = useState<QuoteRateUnit>("m2");
    const [price, setPrice] = useState("");
    const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

    const load = useCallback(async () => {
        const res = await fetch("/api/admin/service/quote-rates", { credentials: "include" });
        const json = (await res.json().catch(() => null)) as { rows?: unknown } | null;
        setRows(Array.isArray(json?.rows) ? json.rows.flatMap(readRow) : []);
        setLoading(false);
    }, []);

    useEffect(() => {
        const timer = window.setTimeout(() => {
            void load();
        }, 0);
        return () => window.clearTimeout(timer);
    }, [load]);

    async function addRate() {
        const priceCents = unit === "human" ? null : centsFromReaisInput(price);
        if (unit === "m2" && price.trim().length > 0 && priceCents == null) {
            setMessage("Escreva o preço do m², por exemplo 350,00. Vazio deixa o item sem orçamento.");
            return;
        }
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/service/quote-rates", {
                method: "POST",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ name, unit, priceCents, active: true }),
            });
            const json = (await res.json().catch(() => ({}))) as { code?: string };
            if (!res.ok) {
                setMessage(json.code === "name_taken" ? "Já existe um item com esse nome." : "Não foi possível salvar.");
                return;
            }
            setName("");
            setPrice("");
            setPendingDeleteId(null);
            await load();
        } finally {
            setSaving(false);
        }
    }

    async function remove(id: string) {
        setSaving(true);
        setMessage(null);
        try {
            const res = await fetch("/api/admin/service/quote-rates", {
                method: "DELETE",
                credentials: "include",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id }),
            });
            const json = (await res.json().catch(() => ({}))) as { code?: string };
            if (!res.ok) {
                setMessage(json.code === "rate_in_use" ? "Este item já gerou orçamento. Desative em vez de apagar." : "Não foi possível remover.");
                setPendingDeleteId(null);
                return;
            }
            setPendingDeleteId(null);
            await load();
        } finally {
            setSaving(false);
        }
    }

    return (
        <section className="flex flex-col gap-3 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <div>
                <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-50">Tabela de orçamento</h2>
                <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                    O chat usa estes preços. m² fecha retângulo. Humano pede foto ou projeto e não fala número.
                </p>
            </div>
            {loading ? <p className="text-sm text-zinc-500">Carregando.</p> : null}
            <ul className="flex flex-col gap-2">
                {rows.map((row) => (
                    <li key={row.id} className="flex items-center justify-between gap-3 text-sm">
                        <span className="min-w-0 truncate text-zinc-800 dark:text-zinc-100">
                            {row.name}
                            <span className="ml-2 text-zinc-500 dark:text-zinc-400">{priceLabel(row)}</span>
                        </span>
                        {pendingDeleteId === row.id ? (
                            <Button type="button" variant="outline" disabled={saving} onClick={() => void remove(row.id)}>
                                Confirmar
                            </Button>
                        ) : (
                            <Button type="button" variant="outline" disabled={saving} onClick={() => setPendingDeleteId(row.id)}>
                                Remover
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
            <div className="grid gap-2 sm:grid-cols-[minmax(0,1.4fr)_9rem_minmax(0,1fr)_auto]">
                <label className="flex flex-col gap-1 text-sm text-zinc-800 dark:text-zinc-100">
                    Item
                    <input
                        value={name}
                        maxLength={80}
                        onChange={(event) => setName(event.target.value)}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground dark:bg-zinc-950"
                    />
                </label>
                <label className="flex flex-col gap-1 text-sm text-zinc-800 dark:text-zinc-100">
                    Unidade
                    <Select value={unit} onValueChange={(value) => setUnit(value as QuoteRateUnit)}>
                        <SelectTrigger aria-label="Unidade do item">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="m2">m²</SelectItem>
                            <SelectItem value="human">Humano</SelectItem>
                        </SelectContent>
                    </Select>
                </label>
                <label className="flex flex-col gap-1 text-sm text-zinc-800 dark:text-zinc-100">
                    Preço do m²
                    <input
                        value={price}
                        inputMode="decimal"
                        disabled={unit === "human"}
                        placeholder={unit === "human" ? "Sem preço" : "350,00"}
                        onChange={(event) => setPrice(event.target.value)}
                        className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground disabled:opacity-50 dark:bg-zinc-950"
                    />
                </label>
                <div className="flex items-end">
                    <Button type="button" disabled={saving || name.trim().length === 0} onClick={() => void addRate()}>
                        Incluir
                    </Button>
                </div>
            </div>
            {message ? <p className="text-sm text-zinc-600 dark:text-zinc-300">{message}</p> : null}
        </section>
    );
}
