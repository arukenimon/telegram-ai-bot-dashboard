'use server'
import Stripe from "stripe";
import { IHonoApp } from "../route";
import { StripeController } from "@/controllers/Stripe/_controller";
import { Plan } from "@/types";
import { createAdminClient } from "@/lib/supabase-server";
import { PLAN_PRICE_IDS } from "@/constants/Stripe/_constants";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const _stripe = new StripeController();



// For subscriptions
// This will be called when an invoice payment succeeds. We use it to activate the user's subscription in our database. // If recurring payments are successful, Stripe will send us an invoice.payment_succeeded event, which we handle in the webhook route below. In that handler, we update our database to mark the user's subscription as active and set the current period end date based on the invoice data from Stripe. This way, we can keep track of the user's subscription status and when their next billing cycle is due.
const handleInvoicePaymentSucceeded = async (session: Stripe.Invoice) => {

    console.log('Invoice payment succeeded:', session);

    const subscriptionId =
        typeof session.lines.data[0].subscription === "string"
            ? session.lines.data[0].subscription
            : session.lines.data[0].subscription?.id;

    if (!subscriptionId) {
        throw new Error("Missing subscription ID on invoice");
    }

    // Retrieve the subscription to get reliable metadata (important for upgrades/downgrades)
    const subscription = await _stripe.stripe.subscriptions.retrieve(subscriptionId);
    const metadata = subscription.metadata;

    // Use admin client to bypass RLS for subscription management
    const supabase = createAdminClient();

    // Get the actual price ID from the invoice line, not from environment variables
    const priceId = typeof session.lines.data[0].pricing?.price_details?.price === 'string'
        ? session.lines.data[0].pricing?.price_details?.price
        : session.lines.data[0].pricing?.price_details?.price;

    const { data, error } = await supabase
        .from("subscriptions")
        .upsert(
            {
                user_id: metadata?.user_id || '',
                stripe_subscription_id: subscriptionId,
                stripe_customer_id: session.customer as string,
                stripe_price_id: priceId,
                plan: metadata?.plan as Plan,
                current_period_start: new Date(session.lines.data[0].period.start * 1000), // data[0] because we only have 1 line item
                current_period_end: new Date(session.lines.data[0].period.end * 1000), // * 1000 because Stripe gives us seconds, but JS Date needs milliseconds
                cancel_at_period_end: subscription.cancel_at_period_end,
                canceled_at: null, // This will be updated by the subscription update webhook if the user cancels, but we set it to null here since they just successfully paid
                status: subscription.status, // Use subscription status, not invoice status
            }, {
            onConflict: "user_id"
        }
        );

    if (error) {
        throw error;
    }

    // Update user's plan in profiles table
    await supabase
        .from("profiles")
        .update({ plan: metadata?.plan as Plan })
        .eq("id", metadata?.user_id);
}
// const handleInvoicePaymentFailed = async (session: Stripe.Invoice) => {

//     console.log('Invoice payment failed:', session);
//     const metadata = session.lines.data[0].metadata;
//     const subscriptionId =
//         typeof session.lines.data[0].subscription === "string"
//             ? session.lines.data[0].subscription
//             : session.lines.data[0].subscription?.id;

//     const supabase = createAdminClient();
//     await supabase.from("subscriptions")
//         .update({
//             status: "inactive",
//             cancel_at_period_end: false,
//             canceled_at: new Date(),
//         })
//         .eq("stripe_subscription_id", subscriptionId);
// }

const handleInvoicePaymentFailed = async (session: Stripe.Invoice) => {
    console.log('Invoice payment failed:', session);
    const subscriptionId =
        typeof session.lines.data[0].subscription === "string"
            ? session.lines.data[0].subscription
            : session.lines.data[0].subscription?.id;

    if (!subscriptionId) return;

    const subscription = await _stripe.stripe.subscriptions.retrieve(subscriptionId);
    const supabase = createAdminClient();

    // Get the current subscription record from database to preserve the old plan
    const { data: currentSub } = await supabase
        .from("subscriptions")
        .select("plan, user_id")
        .eq("stripe_subscription_id", subscription.id)
        .single();

    // If this is a subscription_update (upgrade/downgrade) invoice that failed,
    // we need to revert to the old plan since payment didn't go through
    const oldPlan = currentSub?.plan || 'free'; // default to free if we don't have the old plan for some reason

    // Mark the subscription as past_due and keep the old plan
    await supabase.from("subscriptions").update({
        status: subscription.status, // ← real Stripe status (past_due, etc.)
        cancel_at_period_end: subscription.cancel_at_period_end,
        current_period_start: new Date(subscription.items.data[0].current_period_start * 1000),
        current_period_end: new Date(subscription.items.data[0].current_period_end * 1000),
        // Keep old plan since upgrade payment failed
        plan: oldPlan,
    }).eq("stripe_subscription_id", subscription.id);

    // Ensure profiles table also reflects the old plan
    if (currentSub?.user_id) {
        await supabase
            .from("profiles")
            .update({ plan: oldPlan })
            .eq("id", currentSub.user_id);
    }
};

const handleSubscriptionDeleted = async (subscription: Stripe.Subscription) => {
    console.log('Subscription deleted:', subscription);
    const metadata = subscription.metadata;

    const supabase = createAdminClient();

    // Update subscription to inactive and downgrade to free plan
    await supabase.from("subscriptions")
        .update({
            status: "inactive",
            plan: "free",
            canceled_at: new Date(),
            cancel_at_period_end: false,
        })
        .eq("stripe_subscription_id", subscription.id);

    // Downgrade user to free plan in profiles table
    if (metadata?.user_id) {
        await supabase
            .from("profiles")
            .update({ plan: "free" })
            .eq("id", metadata.user_id);
    }
}


// For example if a user upgrades from Pro to Enterprise, Stripe will send us a customer.subscription.updated event with the new subscription details. We can use this event to update our database with the new plan and any relevant subscription information. However, we should be careful to only update the user's plan in our database if the subscription status is active or trialing. If the status is past_due or unpaid, it means the payment for the upgrade hasn't been successfully processed yet, so we should wait for the invoice.payment_succeeded event to confirm that the payment went through before updating the user's plan in our database. This way, we avoid prematurely changing the user's access level before we have confirmation of successful payment.
const handleCustomerSubscriptionUpdated = async (subscription: Stripe.Subscription) => {
    console.log('Subscription updated:', subscription.id);

    const supabase = createAdminClient();

    // Get the price ID from the subscription item
    const priceId = typeof subscription.items.data[0].price === 'string'
        ? subscription.items.data[0].price
        : subscription.items.data[0].price.id;

    const plan = subscription.metadata.plan as Plan;

    // Only update plan if subscription is active or trialing
    // For past_due or unpaid, wait for invoice.payment_succeeded to confirm plan change
    const shouldUpdatePlan = ['active', 'trialing'].includes(subscription.status);

    const updateData: any = {
        status: subscription.status,
        cancel_at_period_end: subscription.cancel_at_period_end,
        current_period_start: new Date(subscription.items.data[0].current_period_start * 1000),
        current_period_end: new Date(subscription.items.data[0].current_period_end * 1000),
        canceled_at: subscription.canceled_at ? new Date(subscription.canceled_at * 1000) : null,
        stripe_price_id: priceId,
    };

    // Only update plan if payment has been confirmed (active status)
    if (shouldUpdatePlan) {
        updateData.plan = plan;
    }

    // Update the subscription record
    await supabase.from("subscriptions")
        .update(updateData)
        .eq("stripe_subscription_id", subscription.id);

    // Also update the user's plan in profiles table, but only if status is active
    if (shouldUpdatePlan && subscription.metadata.user_id) {
        await supabase
            .from("profiles")
            .update({ plan: plan })
            .eq("id", subscription.metadata.user_id);
    }
}

export async function registerStripeRoutes(app: IHonoApp) {
    // Fetch Stripe prices (server-side only — secret key must not run in browser)
    app.get('/api/hono/stripe-prices', async (c) => {
        try {
            const proPriceId = PLAN_PRICE_IDS.pro;
            const enterprisePriceId = PLAN_PRICE_IDS.enterprise;
            const prices: Record<string, { unit_amount_decimal: string } | null> = {};
            if (proPriceId) {
                const pro = await _stripe.stripe.prices.retrieve(proPriceId);
                prices.pro = { unit_amount_decimal: pro.unit_amount_decimal ?? "0" };
            } else prices.pro = null;
            if (enterprisePriceId) {
                const ent = await _stripe.stripe.prices.retrieve(enterprisePriceId);
                prices.enterprise = { unit_amount_decimal: ent.unit_amount_decimal ?? "0" };
            } else prices.enterprise = null;
            return c.json({ success: true, prices });
        } catch (err) {
            console.error('[stripe-prices]', err);
            return c.json({ success: false, error: 'Failed to fetch prices' }, 500);
        }
    });

    app.post('/api/hono/stripe-webhook', async (c) => {
        const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

        let event: Stripe.Event;
        if (endpointSecret) {
            // Get the signature sent by Stripe
            const signature = c.req.header('stripe-signature');
            if (!signature) {
                console.log('⚠️ Missing Stripe signature header.');
                return c.json({ error: 'Missing Stripe signature header.' }, 400);
            }
            try {
                // CRITICAL: Use c.req.raw to get the raw Request object
                // This bypasses Hono's body parsing completely
                const rawRequest = c.req.raw;
                const rawBody = await rawRequest.text();

                event = Stripe.webhooks.constructEvent(
                    rawBody,
                    signature,
                    endpointSecret
                );
            } catch (err) {
                console.log(`⚠️ Webhook signature verification failed.`, err);
                return c.json({ error: 'Webhook signature verification failed.' }, 400);
            }
            const handlers: Record<string, () => Promise<unknown>> = {
                'invoice.payment_succeeded': async () => handleInvoicePaymentSucceeded(event.data.object as Stripe.Invoice),
                'customer.subscription.deleted': async () => handleSubscriptionDeleted(event.data.object as Stripe.Subscription), // This is triggered when a subscription is canceled from the Stripe dashboard or if the subscription is deleted for any reason (like failed payments and Stripe's dunning process)
                'invoice.payment_failed': async () => handleInvoicePaymentFailed(event.data.object as Stripe.Invoice), // This is triggered when a payment for an invoice fails, which can happen if the user's card is declined or if there are insufficient funds. We can use this event to mark the user's subscription as past_due in our database and potentially notify them to update their payment information.
                'customer.subscription.updated': async () => handleCustomerSubscriptionUpdated(event.data.object as Stripe.Subscription), // This is triggered when a subscription is updated, which can happen when a user changes their subscription plan, updates their payment method, or if Stripe automatically updates the subscription status due to payment issues. We can use this event to keep our database in sync with the latest subscription status and details from Stripe.
            }
            if (handlers[event.type]) {
                await handlers[event.type]();
            } else {
                console.log('unhandled event:', event);
            }
            // Return a response to acknowledge receipt of the event, so Stripe doesn't retry sending it. We do this regardless of whether we had a handler for the event type or not, because we don't want Stripe to keep retrying unhandled events. If we had an error in our handler, we would throw an error which would cause us to return a 500 response, and Stripe would retry the event until it succeeds or reaches its retry limit.
            return c.json({ received: true });
        }
    }),

        app.post('/api/hono/stripe-subscribe', async (c) => {

            const { plan } = await c.req.json() as { plan: Plan };
            const origin = c.req.header("origin") || new URL(c.req.url).origin;

            const result = await _stripe.subscribe({ plan, origin });

            return c.json({ success: true, ...result });
        });

    app.post('/api/hono/stripe-cancel-subscription', async (c) => {
        try {
            await _stripe.cancelSubscriptionAtPeriodEnd();
            return c.json({ success: true });
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : "Failed to cancel subscription";
            return c.json({ success: false, error: message }, 400);
        }
    });
}