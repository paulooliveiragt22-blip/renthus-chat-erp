import { useEffect, useMemo } from "react";

/** Preview de `File` sem vazar memória: a URL é revogada quando o arquivo muda e no unmount. */
export function useObjectUrl(file: File | null | undefined): string | null {
    const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
    useEffect(
        () => () => {
            if (url) URL.revokeObjectURL(url);
        },
        [url]
    );
    return url;
}
