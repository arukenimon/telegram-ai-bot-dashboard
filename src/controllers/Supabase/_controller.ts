import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase-server";


export class SupabaseController {
    public supabase;

    constructor() {
        this.supabase = createAdminClient();
    }

    protected async getServerSupabase() {
        return await createServerSupabaseClient();
    }
    protected async getAdminClient() {
        return await createAdminClient();
    }
}