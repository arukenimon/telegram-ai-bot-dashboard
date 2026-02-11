import { createAdminClient, createServerSupabaseClient } from "@/lib/supabase-server";
import { User } from "@supabase/supabase-js";
import { UserController } from "../User/_controller";
import { Stripe } from "stripe";
import { Plan } from "@/types";
import { PLAN_PRICES } from "@/constants/Stripe/_constants";


export class StripeController extends UserController {

    private stripeSecretKey: string;

    private stripe;

    constructor() {
        super();
        this.stripeSecretKey = process.env.STRIPE_SECRET_KEY || "";
        this.stripe = new Stripe(this.stripeSecretKey, {
            apiVersion: "2026-01-28.clover",
        });
    }


    ///api/hono/stripe-subscribe
    public async subscribe({ plan, origin }: { plan: Plan, origin: string }) {
        const user = await this.getUser();
        const price = PLAN_PRICES[plan];
        const stripePrice = await this.stripe.prices.create({
            currency: "usd",
            unit_amount: price * 100,
            recurring: { interval: 'month' },
            product_data: {
                name: plan.substring(0, 1).toUpperCase() + plan.substring(1),
            }
        });
        const session = await this.stripe.checkout.sessions.create({
            mode: "subscription",
            payment_method_types: ["card"],
            metadata: {
                user_id: user?.id ? String(user.id) : null,
                price_id: stripePrice.id, // returns 
                plan: plan
            },
            line_items: [
                {
                    price: stripePrice.id, // 🔁 RECURRING price
                    quantity: 1,
                },
            ],
            subscription_data: {
                metadata: {
                    user_id: user?.id ? String(user.id) : null,
                    price_id: stripePrice.id,
                    plan: plan
                }
            },
            // if we have no success/cancel URLs, Stripe will show a default message after checkout which is not ideal
            success_url: `${origin}/dashboard/subscription?session_id={CHECKOUT_SESSION_ID}`,
            cancel_url: `${origin}/dashboard/subscription`,
        });
        return {
            sessionId: session.id,
            url: session.url
        };
    }
}