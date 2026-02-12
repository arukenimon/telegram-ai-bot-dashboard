import { SupabaseController } from "../Supabase/_controller";


export class UserController extends SupabaseController {
    constructor() {
        super();
    }
    public async getUser() {
        const supabase = await this.getServerSupabase();
        const { data: { user } } = await supabase.auth.getUser();
        //console.log('UserController user:', user);
        return user;
    }

    public async getUserSubscription() {
        const supabase = await this.getServerSupabase();
        const user = await this.getUser();
        if (!user) return null;

        const { data: subscription, error } = await supabase
            .from("subscriptions")
            .select("*")
            .eq("user_id", user.id)
            .in("status", ["active", "paid"])
            .maybeSingle();
        if (error) {
            console.error("Error fetching subscription:", error);
            return null;
        }
        return subscription ?? null;
    }
}