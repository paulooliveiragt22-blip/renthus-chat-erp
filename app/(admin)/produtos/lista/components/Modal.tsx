import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type ModalProps = Readonly<{
    title: string;
    open: boolean;
    onClose: () => void;
    wide?: boolean;
    children: ReactNode;
    /** Barra inferior fixa (mutações). */
    footer?: ReactNode;
}>;

/** Dialog Radix com header fixo, corpo rolável e footer opcional fixo. */
export function Modal({ title, open, onClose, wide = false, children, footer }: ModalProps) {
    return (
        <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogContent
                hideClose
                className={cn(
                    "flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-xl p-0 shadow-2xl",
                    wide ? "max-w-3xl" : "max-w-md"
                )}
                aria-describedby={undefined}
            >
                <div className="flex shrink-0 items-center justify-between border-b border-border px-5 py-4 pr-14">
                    <DialogTitle className="truncate text-sm font-bold">{title}</DialogTitle>
                    <DialogClose asChild>
                        <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            className="absolute right-4 top-3 h-7 w-7"
                            aria-label="Fechar"
                        >
                            <X className="h-3.5 w-3.5" />
                        </Button>
                    </DialogClose>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
                {footer ? (
                    <div className="max-h-[50vh] shrink-0 overflow-y-auto border-t border-border bg-background-card px-5 py-3">
                        {footer}
                    </div>
                ) : null}
            </DialogContent>
        </Dialog>
    );
}
