import "server-only";

/** Empresa de serviço da vitrine. O browser não envia esse id. */
export const ZAMPELL_SERVICE_COMPANY_ID = "0113a3fe-e224-49ff-81c6-f8b9df556267";

export function offersTrialLeads(companyId: string): boolean {
    return companyId === ZAMPELL_SERVICE_COMPANY_ID;
}
