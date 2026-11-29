import { ProductSwitch } from "@/components/marketing/ProductSwitch";
import { HERO } from "@/lib/marketing/copy";
import { ProductStage } from "@/components/marketing/ProductStage";
import { TrialCard } from "@/components/marketing/TrialCard";

type HeroProps = {
    linkToApp?: boolean;
};

export function Hero({ linkToApp = false }: HeroProps) {
    return (
        <section className="relative overflow-hidden bg-white pt-16 pb-0 sm:pt-24">
            <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
                <ProductSwitch product="delivery" linkToApp={linkToApp} />
                <h1 className="font-[family-name:var(--font-landing-display)] text-3xl font-semibold tracking-tight text-balance text-slate-950 sm:text-6xl sm:leading-[1.05] lg:text-7xl">
                    <span className="block">{HERO.lead}</span>
                    <span className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-2">
                        {HERO.beforeAccent}{" "}
                        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 sm:px-4">
                            <span className="size-2.5 rounded-full bg-emerald-500 sm:size-3" aria-hidden />
                            <span>{HERO.accent}</span>
                        </span>
                    </span>
                </h1>
                <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                    {HERO.subtitle}
                </p>
                <TrialCard />
            </div>
            <ProductStage />
        </section>
    );
}
