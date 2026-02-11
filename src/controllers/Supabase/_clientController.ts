// import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase-server";

import { createClient } from "@/lib/supabase-browser";


export class SupabaseClientController {
    protected async getClient() {
        return await createClient();
    }
}