import { Stripe } from "stripe";
import { Plan } from "@/types";
import { PLAN_PRICE_IDS, PLAN_PRICES } from "@/constants/Stripe/_constants";
import { UserClientController } from "../User/_clientController";


export class StripeClientController extends UserClientController {

    private stripeSecretKey: string;

    public stripe;

    constructor() {
        super();
        this.stripeSecretKey = process.env.STRIPE_SECRET_KEY || "";
        this.stripe = new Stripe(this.stripeSecretKey, {
            apiVersion: "2026-01-28.clover",
        });
    }


    ///api/hono/stripe-subscribe
    // public async subscribe({ plan, origin }: { plan: Plan, origin: string }) {
    //     const user = await this.getUser();
    //     const price = PLAN_PRICES[plan];
    //     const stripePrice = await this.stripe.prices.create({
    //         currency: "usd",
    //         unit_amount: price * 100,
    //         recurring: { interval: 'month' },
    //         product_data: {
    //             name: plan.substring(0, 1).toUpperCase() + plan.substring(1),
    //         }
    //     });

    //     // check current plan to prevent unnecessary subscription creation
    //     const currentSubscription = await this.getUserSubscription();
    //     if (currentSubscription && currentSubscription.plan != plan) { // Check if user already has a subscription and if it's different from the new plan
    //         // If the user is upgrading, we could optionally cancel the old subscription here or let it run until the end of the billing cycle. For simplicity, we'll just create a new subscription and let Stripe handle the rest.
    //         console.log(`User is changing subscription from ${currentSubscription.plan} to ${plan}`);

    //         const subscription = await this.stripe.subscriptions.retrieve(currentSubscription.stripe_subscription_id);
    //         const itemId = subscription.items.data[0].id;
    //         const _session = await this.stripe.subscriptions.update(currentSubscription.stripe_subscription_id, {
    //             items: [
    //                 {
    //                     id: itemId, // subscription item ID to update
    //                     price: stripePrice.id,
    //                 },
    //             ],
    //             proration_behavior: "create_prorations",
    //         });

    //         return {
    //             sessionId: null,
    //             url: null
    //         }
    //     }
    //     else if (currentSubscription && currentSubscription.plan === plan) {
    //         console.log(`User is already subscribed to the ${plan} plan.`);
    //         return {
    //             sessionId: null,
    //             url: null
    //         };
    //     }
    //     const session = await this.stripe.checkout.sessions.create({
    //         mode: "subscription",
    //         payment_method_types: ["card"],
    //         metadata: {
    //             user_id: user?.id ? String(user.id) : null,
    //             price_id: stripePrice.id, // returns 
    //             plan: plan
    //         },
    //         line_items: [
    //             {
    //                 price: stripePrice.id, // 🔁 RECURRING price
    //                 quantity: 1,
    //             },
    //         ],
    //         subscription_data: {
    //             metadata: {
    //                 user_id: user?.id ? String(user.id) : null,
    //                 price_id: stripePrice.id,
    //                 plan: plan
    //             }
    //         },
    //         // if we have no success/cancel URLs, Stripe will show a default message after checkout which is not ideal
    //         success_url: `${origin}/dashboard/subscription?session_id={CHECKOUT_SESSION_ID}`,
    //         cancel_url: `${origin}/dashboard/subscription`,
    //     });
    //     return {
    //         sessionId: session.id,
    //         url: session.url
    //     };
    // }

    public async subscribe({ plan, origin }: { plan: Plan; origin: string }) {
        const user = await this.getUser();
        if (!user) throw new Error("Unauthorized");

        const stripePriceId = PLAN_PRICE_IDS[plan];

        const currentSubscription = await this.getUserSubscription();

        if (currentSubscription) {
            const subscription = await this.stripe.subscriptions.retrieve(
                currentSubscription.stripe_subscription_id
            );

            const itemId = subscription.items.data[0].id;

            // Same plan → do nothing
            if (currentSubscription.plan === plan) {
                return { sessionId: null, url: null };
            }

            // Upgrade/Downgrade
            await this.stripe.subscriptions.update(
                subscription.id,
                {
                    items: [{ id: itemId, price: stripePriceId }],
                    proration_behavior: "create_prorations",
                    metadata: {
                        user_id: user.id,
                        plan: plan,
                        price_id: stripePriceId,
                    }
                }
            );

            return { sessionId: null, url: null };
        }

        // No subscription → create checkout
        const session = await this.stripe.checkout.sessions.create({
            mode: "subscription",
            line_items: [{ price: stripePriceId, quantity: 1 }],
            subscription_data: {
                metadata: { user_id: user.id, plan },
            },
            success_url: `${origin}/dashboard/subscription`,
            cancel_url: `${origin}/dashboard/subscription`,
        });

        return { sessionId: session.id, url: session.url };
    }

    public async cancelSubscriptionAtPeriodEnd() {
        const user = await this.getUser();
        if (!user) throw new Error("Unauthorized");

        const currentSubscription = await this.getUserSubscription();
        if (!currentSubscription) throw new Error("No active subscription");

        const updated = await this.stripe.subscriptions.update(
            currentSubscription.stripe_subscription_id,
            { cancel_at_period_end: true }
        );

        const supabase = await this.getClient();

        await supabase
            .from("subscriptions")
            .update({
                cancel_at_period_end: updated.cancel_at_period_end,
                canceled_at: updated.canceled_at ? new Date(updated.canceled_at * 1000) : null,
                status: updated.status,
                current_period_start: new Date(updated.items.data[0].current_period_start * 1000),
                current_period_end: new Date(updated.items.data[0].current_period_end * 1000),
            })
            .eq("stripe_subscription_id", updated.id);

        return updated;
    }
}