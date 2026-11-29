import { ArrowRight, MessageCircle } from "lucide-react";
import { TRIAL_CARD, TRIAL_WHATSAPP_HREF } from "@/lib/marketing/copy";

export function TrialCard() {
    return (
        <a
            href={TRIAL_WHATSAPP_HREF}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${TRIAL_CARD.title} ${TRIAL_CARD.body} ${TRIAL_CARD.cta}`}
            className="group mx-auto mt-8 flex w-full max-w-2xl items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-left shadow-lg shadow-emerald-600/10 transition-all duration-200 hover:border-emerald-300 hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 sm:p-5"
        >
            <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md shadow-emerald-600/30">
                <MessageCircle className="size-6" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-slate-950 sm:text-lg">
                    {TRIAL_CARD.title}
                </span>
                <span className="mt-0.5 block text-sm text-slate-600 sm:text-base">{TRIAL_CARD.body}</span>
            </span>
            <span className="hidden shrink-0 items-center gap-2 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white transition-colors group-hover:bg-emerald-500 sm:inline-flex">
                {TRIAL_CARD.cta}
                <ArrowRight className="size-4" aria-hidden />
            </span>
            <ArrowRight
                className="size-5 shrink-0 text-emerald-700 transition-transform group-hover:translate-x-0.5 sm:hidden"
                aria-hidden
            />
        </a>
    );
}
