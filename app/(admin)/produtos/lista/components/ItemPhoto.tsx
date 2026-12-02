import { Camera } from "lucide-react";
import { imageSrc, type ItemImages } from "../domain/images";
import { useObjectUrl } from "../hooks/useObjectUrl";

type ItemPhotoProps = Readonly<{
    label: string;
    images: ItemImages;
    pendingFile: File | undefined;
    onPick: (file: File) => void;
    onRemove: ((imageId: string) => void) | null;
}>;

/** Avatar da embalagem: foto própria → do tamanho → geral do produto. */
export function ItemPhoto({ label, images, pendingFile, onPick, onRemove }: ItemPhotoProps) {
    const pendingUrl = useObjectUrl(pendingFile);
    const bound = images.item ?? images.volume;
    const fallback = images.item ?? images.volume ?? images.product;
    const src = pendingUrl ?? (fallback ? imageSrc(fallback) : null);

    let source = "usa foto do produto";
    if (images.item || pendingFile) source = "foto desta sigla";
    else if (images.volume) source = "foto do tamanho";

    return (
        <div className="flex w-18 shrink-0 flex-col items-center gap-1">
            <div className="relative h-14 w-14 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800">
                {src ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={src} alt={label} className="h-full w-full object-cover" />
                ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-zinc-400">sem foto</div>
                )}
            </div>
            <label className="flex cursor-pointer items-center gap-0.5 text-[9px] font-semibold text-violet-700 focus-within:underline dark:text-violet-300">
                <Camera className="h-3 w-3" />
                {pendingFile ? "trocar" : "foto"}
                <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onPick(f);
                    }}
                />
            </label>
            {bound && onRemove && (
                <button type="button" onClick={() => onRemove(bound.id)} className="text-[9px] text-red-500">
                    remover
                </button>
            )}
            <p className="text-center text-[8px] leading-tight text-zinc-400">{source}</p>
        </div>
    );
}
