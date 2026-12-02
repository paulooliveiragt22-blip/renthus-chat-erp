import { useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { addTagChip, joinTagChips, parseTagChips } from "../domain/tags";

type TagsChipInputProps = Readonly<{
    value: string;
    onChange: (next: string) => void;
    placeholder?: string;
    className?: string;
    "aria-label"?: string;
}>;

/** Tags livres → chips (espaço/Enter/vírgula cria; X ou Backspace remove). Persistido como CSV. */
export function TagsChipInput({ value, onChange, placeholder, className, ...aria }: TagsChipInputProps) {
    const chips = parseTagChips(value);
    const [draft, setDraft] = useState("");

    const commitDraft = () => {
        const next = addTagChip(chips, draft);
        if (next) onChange(joinTagChips(next));
        setDraft("");
    };

    const removeAt = (idx: number) => onChange(joinTagChips(chips.filter((_, i) => i !== idx)));

    return (
        <div
            className={cn(
                "flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-border bg-zinc-50 px-2 py-1.5 focus-within:border-primary focus-within:ring-1 focus-within:ring-primary/40 dark:bg-zinc-800",
                className
            )}
        >
            {chips.map((chip, idx) => (
                <span
                    key={`${chip}-${idx}`}
                    className="inline-flex max-w-full items-center gap-0.5 rounded-md bg-violet-100 py-0.5 pl-2 pr-0.5 text-[11px] font-semibold text-violet-800 dark:bg-violet-900/40 dark:text-violet-200"
                >
                    <span className="truncate">{chip}</span>
                    <button
                        type="button"
                        aria-label={`Remover tag ${chip}`}
                        onClick={() => removeAt(idx)}
                        className="shrink-0 rounded p-0.5 text-violet-600 hover:bg-violet-200/80 hover:text-violet-900 dark:text-violet-300 dark:hover:bg-violet-800/60"
                    >
                        <X className="h-3 w-3" />
                    </button>
                </span>
            ))}
            <input
                value={draft}
                aria-label={aria["aria-label"]}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                    if (e.key === " " || e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        commitDraft();
                        return;
                    }
                    if (e.key === "Backspace" && !draft && chips.length) {
                        e.preventDefault();
                        removeAt(chips.length - 1);
                    }
                }}
                onBlur={commitDraft}
                placeholder={chips.length ? "" : placeholder}
                className="min-w-24 flex-1 border-0 bg-transparent py-0.5 text-xs text-foreground outline-none placeholder:text-foreground-muted"
            />
        </div>
    );
}
