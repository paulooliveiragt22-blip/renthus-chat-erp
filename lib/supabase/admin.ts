// lib/supabase/admin.ts
import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Instância única por processo. Com `autoRefreshToken` ligado, cada client descartado
 * fica retido no heap do Node. Service role não tem sessão: não usar `auth.signIn*`/
 * `setSession` neste client, porque o estado seria compartilhado entre requests.
 */
let adminClient: SupabaseClient | null = null;

export function createAdminClient(): SupabaseClient {
    if (adminClient) return adminClient;

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!url) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
    if (!serviceKey) throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");

    adminClient = createClient(url, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    return adminClient;
}
