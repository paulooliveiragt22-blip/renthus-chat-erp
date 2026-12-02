import { useCallback, useState } from "react";
import {
    deleteProductImage,
    errorMessage,
    fetchProductImages,
    uploadProductImage,
    type ImageTarget,
} from "../data/productsApi";
import type { ProductImage } from "../domain/types";

type Report = (msg: string) => void;

/** Fotos do produto em edição + arquivos ainda não enviados (geral e por embalagem). */
export function useProductImages(report: Report) {
    const [images, setImages] = useState<ProductImage[]>([]);
    const [productFile, setProductFile] = useState<File | null>(null);
    const [itemFiles, setItemFiles] = useState<Record<string, File>>({});
    const [uploading, setUploading] = useState(false);

    const reset = useCallback(() => {
        setImages([]);
        setProductFile(null);
        setItemFiles({});
    }, []);

    const load = useCallback(async (productId: string) => {
        try {
            setImages(await fetchProductImages(productId));
        } catch {
            setImages([]);
        }
    }, []);

    /** Falha não interrompe o fluxo de quem chamou: o erro vai para `report` e retorna `false`. */
    const upload = useCallback(
        async (productId: string, file: File, target: ImageTarget = {}): Promise<boolean> => {
            setUploading(true);
            try {
                await uploadProductImage(productId, file, target);
                await load(productId);
                report("✓ Imagem salva.");
                return true;
            } catch (e: unknown) {
                report(`Erro ao enviar imagem: ${errorMessage(e)}`);
                return false;
            } finally {
                setUploading(false);
            }
        },
        [load, report]
    );

    const remove = useCallback(
        async (productId: string, imageId: string) => {
            try {
                await deleteProductImage(productId, imageId);
                await load(productId);
            } catch (e: unknown) {
                report(`Erro ao remover imagem: ${errorMessage(e)}`);
            }
        },
        [load, report]
    );

    const setItemFile = useCallback((itemId: string, file: File) => {
        setItemFiles((prev) => ({ ...prev, [itemId]: file }));
    }, []);

    const clearItemFile = useCallback((itemId: string) => {
        setItemFiles((prev) => {
            const next = { ...prev };
            delete next[itemId];
            return next;
        });
    }, []);

    return {
        images,
        productFile,
        setProductFile,
        itemFiles,
        setItemFile,
        clearItemFile,
        uploading,
        reset,
        load,
        upload,
        remove,
    };
}

export type ProductImagesController = ReturnType<typeof useProductImages>;
