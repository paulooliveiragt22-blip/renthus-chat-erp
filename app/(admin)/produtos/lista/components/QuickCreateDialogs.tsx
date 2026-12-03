import { useState } from "react";
import { Modal } from "./Modal";
import { inputCls } from "./formStyles";

const confirmBtnCls = "flex-1 rounded-lg bg-orange-500 py-2 text-sm font-bold text-primary hover:bg-orange-600 disabled:opacity-60";
const cancelBtnCls =
    "rounded-lg border border-zinc-200 px-4 text-sm font-semibold text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700";

type QuickDialogProps = Readonly<{ open: boolean; onClose: () => void }>;

export function QuickCreateCategoryDialog({
    open,
    onClose,
    onCreate,
}: QuickDialogProps & Readonly<{ onCreate: (name: string) => Promise<boolean> }>) {
    const [name, setName] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit() {
        setBusy(true);
        const ok = await onCreate(name);
        setBusy(false);
        if (!ok) return;
        setName("");
        onClose();
    }

    return (
        <Modal title="Nova Categoria" open={open} onClose={onClose}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                }}
            >
                <label htmlFor="quick-category-name" className="sr-only">
                    Nome da categoria
                </label>
                <input
                    id="quick-category-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Cerveja"
                    className={inputCls}
                    autoFocus
                />
                <div className="mt-4 flex gap-2">
                    <button type="submit" disabled={busy || !name.trim()} className={confirmBtnCls}>
                        Criar e selecionar
                    </button>
                    <button type="button" onClick={onClose} className={cancelBtnCls}>
                        Cancelar
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export function QuickCreateUnitTypeDialog({
    open,
    onClose,
    onCreate,
}: QuickDialogProps & Readonly<{ onCreate: (sigla: string, descricao: string) => Promise<boolean> }>) {
    const [sigla, setSigla] = useState("");
    const [descricao, setDescricao] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit() {
        setBusy(true);
        const ok = await onCreate(sigla, descricao);
        setBusy(false);
        if (!ok) return;
        setSigla("");
        setDescricao("");
        onClose();
    }

    return (
        <Modal title="Nova medida" open={open} onClose={onClose}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                }}
            >
                <div className="space-y-3">
                    <div>
                        <label htmlFor="quick-unit-sigla" className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Medida
                        </label>
                        <input
                            id="quick-unit-sigla"
                            value={sigla}
                            onChange={(e) => setSigla(e.target.value)}
                            placeholder="m², un, g…"
                            className={inputCls}
                            autoFocus
                        />
                    </div>
                    <div>
                        <label htmlFor="quick-unit-desc" className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Descrição (opcional)
                        </label>
                        <input
                            id="quick-unit-desc"
                            value={descricao}
                            onChange={(e) => setDescricao(e.target.value)}
                            placeholder="Metro quadrado…"
                            className={inputCls}
                        />
                    </div>
                </div>
                <div className="mt-4 flex gap-2">
                    <button type="submit" disabled={busy || !sigla.trim()} className={confirmBtnCls}>
                        Criar
                    </button>
                    <button type="button" onClick={onClose} className={cancelBtnCls}>
                        Cancelar
                    </button>
                </div>
            </form>
        </Modal>
    );
}

export function QuickCreateSiglaDialog({
    open,
    onClose,
    onCreate,
}: QuickDialogProps & Readonly<{ onCreate: (sigla: string, descricao: string) => Promise<boolean> }>) {
    const [sigla, setSigla] = useState("");
    const [descricao, setDescricao] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit() {
        setBusy(true);
        const ok = await onCreate(sigla, descricao);
        setBusy(false);
        if (!ok) return;
        setSigla("");
        setDescricao("");
        onClose();
    }

    return (
        <Modal title="Nova sigla comercial" open={open} onClose={onClose}>
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                }}
            >
                <div className="space-y-3">
                    <div>
                        <label htmlFor="quick-sigla" className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Sigla
                        </label>
                        <input
                            id="quick-sigla"
                            value={sigla}
                            onChange={(e) => setSigla(e.target.value.toUpperCase())}
                            placeholder="CX, FARD, PAC…"
                            className={inputCls}
                            autoFocus
                        />
                    </div>
                    <div>
                        <label htmlFor="quick-sigla-desc" className="mb-1 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            Descrição (opcional)
                        </label>
                        <input
                            id="quick-sigla-desc"
                            value={descricao}
                            onChange={(e) => setDescricao(e.target.value)}
                            placeholder="Caixa, Fardo, Pacote…"
                            className={inputCls}
                        />
                    </div>
                </div>
                <div className="mt-4 flex gap-2">
                    <button type="submit" disabled={busy || !sigla.trim()} className={confirmBtnCls}>
                        Criar
                    </button>
                    <button type="button" onClick={onClose} className={cancelBtnCls}>
                        Cancelar
                    </button>
                </div>
            </form>
        </Modal>
    );
}
