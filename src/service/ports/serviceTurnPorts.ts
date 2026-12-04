import type { QuoteCommand } from "@/src/service/domain/measureQuote";
import type { SiteChatForm } from "@/src/service/domain/siteChat";
import type { SitePlanCard } from "@/src/service/domain/offeringSpeech";
import type { ServiceModelMessage } from "@/src/service/domain/modelMessages";
import type { ServiceFaqView } from "@/src/service/domain/faq";
import type {
    ServiceAppointmentView,
    ServiceCaseView,
    ServiceCommandResult,
    ServiceOfferingView,
    ServiceProfileView,
    ServiceToolName,
    TurnWrites,
} from "@/src/service/domain/types";

export type TrialLeadInput = {
    companyName: string;
    cnpj: string;
    whatsapp: string;
    email: string;
};

export type ServiceSlotList = ServiceCommandResult & { slots: string[]; durationMin?: number | null };

export type GoogleGate = "off" | "free" | "busy" | "unavailable" | "missing";

export type GoogleCalendarEvent = {
    id: string;
    summary: string;
    startsAt: string;
    endsAt: string;
    allDay: boolean;
};

export type GoogleWindow = {
    connected: boolean;
    unavailable: boolean;
    events: GoogleCalendarEvent[];
};

export type ServiceCalendarPort = {
    gateOpenSlot(companyId: string, threadId: string): Promise<GoogleGate>;
    gateOffering(companyId: string, offeringId: string, startsAt: string): Promise<GoogleGate>;
    gateSpan(companyId: string, startsAt: string, endsAt: string): Promise<GoogleGate>;
    gateMoved(companyId: string, appointmentId: string, startsAt: string): Promise<GoogleGate>;
    filterSlots(
        companyId: string,
        slots: readonly string[],
        durationMin: number
    ): Promise<{ slots: string[]; gate: GoogleGate }>;
    mirrorBooked(companyId: string, appointmentId: string): Promise<void>;
    mirrorCancelled(companyId: string, appointmentId: string): Promise<void>;
    mirrorMoved(companyId: string, fromAppointmentId: string, toAppointmentId: string): Promise<void>;
    listWindow(companyId: string, fromIso: string, toIso: string): Promise<GoogleWindow>;
};

export type ServiceDataPort = {
    loadProfile(companyId: string): Promise<ServiceProfileView | null>;
    listFaqs(companyId: string): Promise<ServiceFaqView[]>;
    listOfferings(companyId: string): Promise<ServiceOfferingView[]>;
    listFreeSlots(companyId: string, offeringId: string, day: string): Promise<ServiceSlotList>;
    proposeSlot(
        companyId: string,
        threadId: string,
        offeringId: string,
        startsAt: string
    ): Promise<ServiceCommandResult>;
    listAppointments(companyId: string, threadId: string): Promise<ServiceAppointmentView[]>;
    cancelAppointment(
        companyId: string,
        threadId: string,
        appointmentId: string
    ): Promise<ServiceCommandResult>;
    rescheduleAppointment(
        companyId: string,
        threadId: string,
        appointmentId: string,
        startsAt: string,
        idempotencyKey: string
    ): Promise<ServiceCommandResult>;
    listOpenCases(companyId: string, threadId: string): Promise<ServiceCaseView[]>;
    proposeCase(
        companyId: string,
        threadId: string,
        title: string,
        summary: string
    ): Promise<ServiceCommandResult>;
    confirmOpenSlot(
        companyId: string,
        threadId: string,
        idempotencyKey: string,
        customerName: string | null
    ): Promise<ServiceCommandResult>;
    confirmOpenCase(
        companyId: string,
        threadId: string,
        idempotencyKey: string
    ): Promise<ServiceCommandResult>;
    saveSiteContact(
        companyId: string,
        sessionId: string,
        name: string,
        phone: string,
        interest: string
    ): Promise<ServiceCommandResult>;
    saveTrialLead(
        companyId: string,
        channel: string,
        threadId: string,
        lead: TrialLeadInput
    ): Promise<ServiceCommandResult>;
    priceQuote(
        companyId: string,
        rateId: string,
        widthMm: number,
        heightMm: number,
        idempotencyKey: string
    ): Promise<QuoteCommand>;
};

export type ServiceWalletPort = {
    begin(companyId: string, idempotencyKey: string): Promise<{ allowed: boolean }>;
    settle(
        companyId: string,
        turnKey: string,
        model: string,
        inputTokens: number,
        outputTokens: number
    ): Promise<void>;
    release(companyId: string, turnKey: string): Promise<void>;
};

export type { ServiceModelMessage } from "@/src/service/domain/modelMessages";

export type ServiceModelRequest = {
    system: string;
    messages: readonly ServiceModelMessage[];
    maxSteps: number;
    tools: readonly ServiceToolName[];
    executeTool: (name: ServiceToolName, raw: unknown) => Promise<unknown>;
};

export type ServiceModelResult = {
    replyText: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
};

export type ServiceModelPort = {
    run(input: ServiceModelRequest): Promise<ServiceModelResult>;
};

export type ServiceReplyButton = {
    id: "svc_confirm_slot" | "svc_confirm_case";
    title: string;
};

export type ServiceReplyPort = {
    text(body: string): Promise<void>;
    buttons(body: string, buttons: ServiceReplyButton[]): Promise<void>;
    cta(body: string, label: string, url: string): Promise<void>;
    planCards?(cards: SitePlanCard[]): Promise<void>;
    form?(form: SiteChatForm): Promise<void>;
};

export type ServiceHandoverPort = {
    handoff(reason: string): Promise<void>;
};

export type ServiceTraceEvent = {
    companyId: string;
    threadId: string;
    messageId: string;
    channel: string;
    tools: readonly ServiceToolName[];
    writes: TurnWrites;
    failure: string | null;
};

export type ServiceTracePort = {
    record(event: ServiceTraceEvent): Promise<void>;
};

export type ServiceTurnPorts = {
    data: ServiceDataPort;
    wallet: ServiceWalletPort;
    model: ServiceModelPort;
    reply: ServiceReplyPort;
    handover: ServiceHandoverPort;
    trace: ServiceTracePort;
    calendar?: ServiceCalendarPort;
};
