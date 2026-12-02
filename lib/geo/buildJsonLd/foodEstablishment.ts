import type { PublicMenuResponse } from "@/src/types/contracts.public-menu";
import { buildPublicMenuAbsoluteUrl } from "@/lib/public-menu/appBaseUrl";

function telFromWhatsapp(phone: string | null): string | undefined {
    if (!phone) return undefined;
    const digits = phone.replace(/\D/g, "");
    if (!digits) return undefined;
    return digits.startsWith("55") ? `+${digits}` : `+55${digits}`;
}

function openingHours(menu: PublicMenuResponse): Record<string, unknown>[] | undefined {
    const store = menu.store;
    const periods =
        store.periods.length > 0
            ? store.periods
            : store.openTime && store.closeTime
              ? [{ openTime: store.openTime, closeTime: store.closeTime }]
              : [];
    if (periods.length === 0) return undefined;
    return periods.map((p) => ({
        "@type": "OpeningHoursSpecification",
        dayOfWeek: [
            "Monday",
            "Tuesday",
            "Wednesday",
            "Thursday",
            "Friday",
            "Saturday",
            "Sunday",
        ],
        opens: p.openTime,
        closes: p.closeTime,
    }));
}

/** Schema.org FoodEstablishment + Menu a partir do cardápio público já carregado. */
export function buildFoodEstablishmentJsonLd(menu: PublicMenuResponse): Record<string, unknown> {
    const { store, categories } = menu;
    const url = buildPublicMenuAbsoluteUrl(store.slug, {
        customDomain: null,
        customDomainVerified: false,
        preferPath: true,
    });
    const menuId = `${url}#menu`;

    const sections = categories.map((cat) => ({
        "@type": "MenuSection",
        name: cat.name,
        hasMenuItem: cat.items.slice(0, 40).map((item) => ({
            "@type": "MenuItem",
            name: item.name,
            description: item.description ?? undefined,
            image: item.imageUrl ?? item.thumbnailUrl ?? undefined,
            offers: {
                "@type": "Offer",
                price: item.price,
                priceCurrency: item.currency,
                availability: item.inStock
                    ? "https://schema.org/InStock"
                    : "https://schema.org/OutOfStock",
            },
        })),
    }));

    const telephone = telFromWhatsapp(store.whatsappPhone);
    const hours = openingHours(menu);

    return {
        "@context": "https://schema.org",
        "@type": "FoodEstablishment",
        "@id": `${url}#store`,
        name: store.displayName,
        description: store.tagline ?? `Cardápio de ${store.displayName}`,
        url,
        image: store.coverUrl ?? store.logoUrl ?? undefined,
        logo: store.logoUrl ?? undefined,
        telephone,
        address:
            store.city || store.state
                ? {
                      "@type": "PostalAddress",
                      addressLocality: store.city ?? undefined,
                      addressRegion: store.state ?? undefined,
                      addressCountry: "BR",
                  }
                : undefined,
        servesCuisine: "Brazilian",
        acceptsReservations: false,
        hasMenu: {
            "@type": "Menu",
            "@id": menuId,
            hasMenuSection: sections,
        },
        openingHoursSpecification: hours,
        areaServed: store.deliveryDescription
            ? { "@type": "Place", description: store.deliveryDescription }
            : store.city
              ? { "@type": "City", name: store.city }
              : undefined,
    };
}
