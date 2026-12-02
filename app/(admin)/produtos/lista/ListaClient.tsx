"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useWorkspace } from "@/lib/workspace/useWorkspace";
import { ProductFormDialog } from "./components/ProductFormDialog";
import { ProductListHeader } from "./components/ProductListHeader";
import { ProductListTable } from "./components/ProductListTable";
import { filterRows, rowStats } from "./domain/rows";
import { useProductForm } from "./hooks/useProductForm";
import { useProductList } from "./hooks/useProductList";

export default function ProdutosListaPage() {
    const { currentCompanyId: companyId } = useWorkspace();
    const searchParams = useSearchParams();
    const router = useRouter();
    const openedNovo = useRef(false);

    const [search, setSearch] = useState("");
    const [showEan, setShowEan] = useState(false);

    const list = useProductList(companyId);
    const form = useProductForm({ companyId, list });
    const { openCreate } = form;

    useEffect(() => {
        if (openedNovo.current || searchParams.get("novo") !== "1") return;
        openedNovo.current = true;
        openCreate();
        router.replace("/produtos/lista", { scroll: false });
    }, [searchParams, router, openCreate]);

    return (
        <div className="flex flex-col gap-6">
            <ProductListHeader
                stats={rowStats(list.rows)}
                loading={list.loading}
                notice={list.notice}
                onDismissNotice={() => list.setNotice(null)}
                search={search}
                onSearchChange={setSearch}
                showEan={showEan}
                onShowEanChange={setShowEan}
                onReload={() => void list.reload()}
                onCreate={form.openCreate}
            />
            <ProductListTable
                rows={filterRows(list.rows, search)}
                loading={list.loading}
                showEan={showEan}
                hasSearch={search.trim().length > 0}
                flashId={list.flashId}
                onToggleActive={(row) => void list.toggleActive(row)}
                onOpenEdit={form.openEdit}
            />
            <ProductFormDialog form={form} categories={list.categories} />
        </div>
    );
}
