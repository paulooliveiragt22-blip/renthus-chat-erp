import { asRecords, str, strOrNull } from "./parse";
import type { ProductImage } from "./types";

export function productImagesFromApi(images: unknown): ProductImage[] {
    return asRecords(images).map((img) => ({
        id: str(img.id),
        url: str(img.url),
        thumbnail_url: strOrNull(img.thumbnail_url),
        is_primary: Boolean(img.is_primary),
        product_volume_id: strOrNull(img.product_volume_id),
        produto_embalagem_id: strOrNull(img.produto_embalagem_id),
    }));
}

function primaryOrFirst(images: readonly ProductImage[], match: (i: ProductImage) => boolean): ProductImage | null {
    return images.find((i) => match(i) && i.is_primary) ?? images.find(match) ?? null;
}

const isProductLevel = (i: ProductImage) => !i.produto_embalagem_id && i.product_volume_id == null;

/** Fotos gerais do produto (sem vínculo com volume ou embalagem). */
export function productLevelImages(images: readonly ProductImage[]): ProductImage[] {
    return images.filter(isProductLevel);
}

export type ItemImages = {
    /** Foto vinculada a esta embalagem (sigla). */
    item: ProductImage | null;
    /** Foto vinculada ao volume (tamanho). */
    volume: ProductImage | null;
    /** Foto geral do produto. */
    product: ProductImage | null;
};

/** Hierarquia de fallback da foto exibida para uma embalagem: embalagem → volume → produto. */
export function resolveItemImages(images: readonly ProductImage[], volId: string, itemId: string): ItemImages {
    return {
        item: primaryOrFirst(images, (i) => i.produto_embalagem_id === itemId),
        volume: primaryOrFirst(images, (i) => !i.produto_embalagem_id && i.product_volume_id === volId),
        product: primaryOrFirst(images, isProductLevel),
    };
}

export function imageSrc(img: ProductImage): string {
    return img.thumbnail_url ?? img.url;
}
