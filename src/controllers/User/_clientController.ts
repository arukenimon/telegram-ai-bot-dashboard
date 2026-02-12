import { SupabaseClientController } from "../Supabase/_clientController";


export class UserClientController extends SupabaseClientController {
    constructor() {
        super();
    }
    public async getUser() {
        const supabase = await this.getClient();
        const { data: { user } } = await supabase.auth.getUser();
        //console.log('UserController user:', user);
        return user;
    }

    public async getUserSubscription() {
        const supabase = await this.getClient();
        const user = await this.getUser();
        if (!user) return null;

<<<<<<< Updated upstream
        const { data: subscription, error } = await supabase
            .from("subscriptions")
            .select("*")
            .eq("user_id", user.id)
            .single();
        if (error) {
            console.error("Error fetching subscription:", error);
=======
        try {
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
        catch (err) {
>>>>>>> Stashed changes
            return null;
        }
    }
}