import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildFaqPageJsonLd } from "../../../lib/geo/buildJsonLd/faqPage";
import { buildFoodEstablishmentJsonLd } from "../../../lib/geo/buildJsonLd/foodEstablishment";
import { buildOrganizationGraph } from "../../../lib/geo/buildJsonLd/organization";
import type { PublicMenuResponse } from "../../../src/types/contracts.public-menu";
import type { MenuSlug } from "../../../src/types/contracts.public-menu";

describe("JSON-LD builders", () => {
    it("organization graph tem Organization e SoftwareApplication", () => {
        const graph = buildOrganizationGraph();
        assert.equal(graph["@context"], "https://schema.org");
        const nodes = graph["@graph"] as Array<Record<string, unknown>>;
        assert.ok(nodes.some((n) => n["@type"] === "Organization"));
        assert.ok(nodes.some((n) => n["@type"] === "SoftwareApplication"));
    });

    it("FAQPage espelha FAQ_ITEMS", () => {
        const faq = buildFaqPageJsonLd();
        assert.equal(faq["@type"], "FAQPage");
        const entities = faq.mainEntity as unknown[];
        assert.ok(entities.length >= 5);
    });

    it("FoodEstablishment inclui menu e preço", () => {
        const menu: PublicMenuResponse = {
            store: {
                companyId: "00000000-0000-0000-0000-000000000001",
                slug: "loja-teste" as MenuSlug,
                displayName: "Loja Teste",
                tagline: "Delivery local",
                logoUrl: null,
                coverUrl: null,
                whatsappPhone: "5566999999999",
                city: "Cuiabá",
                state: "MT",
                isActive: true,
                deliveriesEnabled: true,
                pickupEnabled: true,
                openTime: "18:00",
                closeTime: "23:00",
                timeZone: "America/Cuiaba",
                deliveryDescription: null,
                deliveryMinOrder: null,
                acceptedPayments: ["pix"],
                isOpen: true,
                periods: [{ openTime: "18:00", closeTime: "23:00" }],
                hoursLabel: "18h–23h",
                closedMessage: "Fechado",
            },
            categories: [
                {
                    id: "c1",
                    name: "Burgers",
                    sortOrder: 1,
                    items: [
                        {
                            embalagemId: "e1",
                            productId: "p1",
                            categoryId: "c1",
                            categoryName: "Burgers",
                            name: "Smash",
                            description: "160g",
                            price: 28.9,
                            currency: "BRL",
                            sigla: "UN",
                            fatorConversao: 1,
                            thumbnailUrl: null,
                            imageUrl: null,
                            inStock: true,
                        },
                    ],
                },
            ],
            banners: [],
            itemCount: 1,
            generatedAt: new Date().toISOString(),
        };
        const ld = buildFoodEstablishmentJsonLd(menu);
        assert.equal(ld["@type"], "FoodEstablishment");
        assert.equal(ld.name, "Loja Teste");
        const hasMenu = ld.hasMenu as Record<string, unknown>;
        assert.equal(hasMenu["@type"], "Menu");
        assert.match(String(ld.telephone), /^\+55/);
    });
});
