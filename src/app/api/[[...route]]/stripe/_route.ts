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
    const metadata = session.lines.data[0].metadata;
    const subscriptionId =
        typeof session.lines.data[0].subscription === "string"
            ? session.lines.data[0].subscription
            : session.lines.data[0].subscription?.id;

    if (!subscriptionId) {
        throw new Error("Missing subscription ID on invoice");
    }

    // Use admin client to bypass RLS for subscription management
    const supabase = createAdminClient();

    const price = PLAN_PRICE_IDS[metadata?.plan as Plan];

    const { data, error } = await supabase
        .from("subscriptions")
        .upsert(
            {
                user_id: metadata?.user_id || '',
                stripe_subscription_id: subscriptionId,
                stripe_customer_id: session.customer as string,
                stripe_price_id: price,
                plan: metadata?.plan as Plan,
                current_period_start: new Date(session.lines.data[0].period.start * 1000), // data[0] because we only have 1 line item
                current_period_end: new Date(session.lines.data[0].period.end * 1000), // * 1000 because Stripe gives us seconds, but JS Date needs milliseconds
                cancel_at_period_end: false, // This will be updated by the subscription update webhook if the user cancels, but we set it to false here since they just successfully paid
                canceled_at: null, // This will be updated by the subscription update webhook if the user cancels, but we set it to null here since they just successfully paid
                status: session.status, // Invoice payment succeeded means subscription is active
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
    const metadata = session.lines.data[0].metadata;
    const subscriptionId =
        typeof session.lines.data[0].subscription === "string"
            ? session.lines.data[0].subscription
            : session.lines.data[0].subscription?.id;

    if (!subscriptionId) return;

    const subscription = await _stripe.stripe.subscriptions.retrieve(subscriptionId);

    const supabase = createAdminClient();


    // Mark the subscription as past_due in our database so we can restrict access in our app and prompt the user to update their payment method. We also set cancel_at_period_end to false and canceled_at to the current date, since the subscription is effectively canceled from our perspective due to non-payment, even though Stripe may still consider it active until the end of the billing cycle.
    await supabase.from("subscriptions").update({
        status: subscription.status, // ← real Stripe status
        cancel_at_period_end: subscription.cancel_at_period_end,
        current_period_start: new Date(subscription.items.data[0].current_period_start * 1000),
        current_period_end: new Date(subscription.items.data[0].current_period_end * 1000),
    }).eq("stripe_subscription_id", subscription.id);
};

const handleSubscriptionDeleted = async (subscription: Stripe.Subscription) => {
    console.log('Subscription deleted:', subscription);
    const metadata = subscription.metadata;

    const supabase = createAdminClient();
    await supabase.from("subscriptions")
        .update({
            status: "inactive",
            cancel_at_period_end: false,
            canceled_at: new Date(),
        })
        .eq("stripe_subscription_id", subscription.id);
}

const handleCustomerSubscriptionUpdated = async (subscription: Stripe.Subscription) => {


    const supabase = createAdminClient();
    await supabase.from("subscriptions")
        .update({
            status: subscription.status,
            cancel_at_period_end: subscription.cancel_at_period_end,
            current_period_start: new Date(subscription.items.data[0].current_period_start * 1000),
            current_period_end: new Date(subscription.items.data[0].current_period_end * 1000),
            canceled_at: null,
            plan: subscription.metadata.plan as Plan,
        })
        .eq("stripe_subscription_id", subscription.id);

}

export async function registerStripeRoutes(app: IHonoApp) {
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
            // Return a response to acknowledge receipt of the event
            return c.json({ received: true });
        }
    }),

        app.post('/api/hono/stripe-subscribe', async (c) => {

            const { plan } = await c.req.json() as { plan: Plan };
            const origin = c.req.header("origin") || new URL(c.req.url).origin;

            const result = await _stripe.subscribe({ plan, origin });

            return c.json({ success: true, ...result });
        });
}