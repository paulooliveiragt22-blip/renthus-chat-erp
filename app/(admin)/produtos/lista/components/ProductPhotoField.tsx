import { Camera, Loader2, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { imageSrc } from "../domain/images";
import type { ProductImage } from "../domain/types";
import { useObjectUrl } from "../hooks/useObjectUrl";
import { sectionCls } from "./formStyles";

type ProductPhotoFieldProps = Readonly<{
    /** Fotos já salvas no nível produto (vazio no cadastro). */
    saved: readonly ProductImage[];
    pendingFile: File | null;
    onPick: (file: File | null) => void;
    onRemove?: (imageId: string) => void;
    /** Envio imediato (só na edição); no cadastro a foto vai junto com o "Cadastrar". */
    onUploadNow?: () => void;
    uploading: boolean;
    hint: string;
}>;

export function ProductPhotoField({ saved, pendingFile, onPick, onRemove, onUploadNow, uploading, hint }: ProductPhotoFieldProps) {
    const previewUrl = useObjectUrl(pendingFile);

    return (
        <section className={sectionCls}>
            <p className="mb-3 text-xs font-bold text-zinc-700 dark:text-zinc-300">
                Foto do produto <span className="font-normal text-zinc-400">({hint})</span>
            </p>

            {(saved.length > 0 || (previewUrl && !onUploadNow)) && (
                <div className="mb-3 flex flex-wrap gap-3">
                    {saved.map((img) => (
                        <div key={img.id} className="relative">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src={imageSrc(img)}
                                alt="Foto do produto"
                                className={cn(
                                    "h-20 w-20 rounded-lg border-2 object-cover",
                                    img.is_primary ? "border-violet-500" : "border-zinc-200 dark:border-zinc-700"
                                )}
                            />
                            {img.is_primary && (
                                <span className="absolute -right-1.5 -top-1.5 rounded-full bg-violet-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                                    principal
                                </span>
                            )}
                            {onRemove && (
                                <button
                                    type="button"
                                    onClick={() => onRemove(img.id)}
                                    aria-label="Remover foto"
                                    className="absolute -bottom-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full border border-white bg-red-500 text-white shadow hover:bg-red-600"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            )}
                        </div>
                    ))}
                    {previewUrl && !onUploadNow && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={previewUrl} alt="Prévia da foto" className="h-20 w-20 rounded-lg border border-zinc-200 object-cover dark:border-zinc-700" />
                    )}
                </div>
            )}

            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-zinc-300 p-3 hover:bg-zinc-50 focus-within:ring-1 focus-within:ring-primary/40 dark:border-zinc-600 dark:hover:bg-zinc-800/50">
                <Camera className="h-4 w-4 text-zinc-400" />
                <span className="truncate text-xs text-zinc-500">
                    {pendingFile ? pendingFile.name : "Selecionar foto (JPG, PNG, WEBP · max 2MB)"}
                </span>
                <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => onPick(e.target.files?.[0] ?? null)}
                />
            </label>

            {pendingFile && onUploadNow && (
                <button
                    type="button"
                    disabled={uploading}
                    onClick={onUploadNow}
                    className="mt-2 flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-violet-700 disabled:opacity-60"
                >
                    {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                    {uploading ? "Enviando…" : "Enviar foto"}
                </button>
            )}
        </section>
    );
}
