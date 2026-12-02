import { cn } from "@/lib/utils";

type ChoiceSegmentProps = Readonly<{
    checked: boolean;
    onChange: (v: boolean) => void;
    onLabel?: string;
    offLabel?: string;
    "aria-label"?: string;
}>;

const segmentCls = "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors";
const idleCls = "text-foreground-muted hover:text-foreground";

/** Segmento Sim/Não — mais legível que Switch em formulários densos. */
export function ChoiceSegment({ checked, onChange, onLabel = "Sim", offLabel = "Não", ...aria }: ChoiceSegmentProps) {
    return (
        <div
            role="group"
            aria-label={aria["aria-label"]}
            className="inline-flex shrink-0 rounded-lg border border-border bg-zinc-100 p-0.5 dark:bg-zinc-800/80"
        >
            <button
                type="button"
                aria-pressed={!checked}
                onClick={() => onChange(false)}
                className={cn(segmentCls, checked ? idleCls : "bg-background-card text-foreground shadow-sm")}
            >
                {offLabel}
            </button>
            <button
                type="button"
                aria-pressed={checked}
                onClick={() => onChange(true)}
                className={cn(segmentCls, checked ? "bg-primary text-white shadow-sm" : idleCls)}
            >
                {onLabel}
            </button>
        </div>
    );
}
