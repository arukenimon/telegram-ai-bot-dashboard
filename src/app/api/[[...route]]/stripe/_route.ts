import Stripe from "stripe";
import { IHonoApp } from "../route";

const stripeSecretKey = process.env.STRIPE_SECRET_KEY;
const handleAccountUpdated = async (account: Stripe.Account) => {
    console.log('acccount', account);
    // let status: stripe_account_status = 'inactive';

    // if (account.details_submitted) {
    //     if (account.charges_enabled && account.payouts_enabled) {
    //         status = 'active';
    //     } else {
    //         status = 'pending';
    //     }
    // } else {
    //     status = 'inactive';
    // }

    // await prisma.stripe_accounts.update({
    //     where: {
    //         stripe_account_id: account.id
    //     },
    //     data: {
    //         stripe_account_status: status,
    //         stripe_onboarding_complete: account.details_submitted,
    //         //stripe_onboarding_url: null,
    //         stripe_account_email: account.email || null,
    //     }
    // })

}
// For subscriptions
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

    // const { data, error } = await supabase
    //     .from("stripe_housing_payments")
    //     .upsert(
    //         {
    //             post_id: Number(metadata?.post_id),
    //             user_id: metadata?.buyer_id || '',
    //             checkout_session_id: session.id,
    //             subscriptionID: subscriptionId,
    //             status: "active",
    //             updated_at: new Date(),
    //             lastPaymentDate: new Date(
    //                 (session.status_transitions.paid_at ?? session.created) * 1000
    //             ),
    //             endPaymentDate: new Date(session.lines.data[0].period.end * 1000),
    //         },
    //         {
    //             onConflict: "subscriptionID"
    //         }
    //     );

    // if (error) {
    //     throw error;
    // }



    //   //const status_ = session.paid ? 'paid' : 'unpaid';

}
const handleInvoicePaymentFailed = async (session: Stripe.Invoice) => {

    console.log('Invoice payment failed:', session);
    const metadata = session.lines.data[0].metadata;
    const subscriptionId =
        typeof session.lines.data[0].subscription === "string"
            ? session.lines.data[0].subscription
            : session.lines.data[0].subscription?.id;



    // await prisma.stripe_housing_payments.update({
    //     where: {
    //         subscriptionID: subscriptionId
    //     },
    //     data: {
    //         status: "past_due",
    //     }
    // })
}
// For one-time payments
const handlePaymentIntentSucceeded = async (session: Stripe.PaymentIntent) => {

    console.log('Payment intent succeeded:', session);

    const metadata = session.metadata;
    // await prisma.$transaction(async (prisma) => {
    //     await prisma.payments.create({
    //         data: {
    //             post_id: Number(session.metadata?.post_id),
    //             user_id: metadata?.buyer_id,
    //             checkout_session_id: session.id,
    //             status: "paid",
    //             amount_in_cents: Number(metadata?.price) * 100,
    //             application_fee_in_cents: Math.floor((Number(metadata?.price) * 100) * 0.15), // 15% fee
    //             session_url: null,//session.
    //             currency_id: Number(session?.metadata?.currency_id),
    //             payment_provider_id: 2, // Stripe 
    //             amount: Number(metadata?.price),
    //         }
    //     })
    //     await prisma.post.update({
    //         where: {
    //             id: Number(session.metadata?.post_id),
    //         },
    //         data: {
    //             status_payment: 'sold',
    //         }
    //     })
    //     await soldBy(metadata.buyer_id, { id: session.metadata.post_id, user_id: metadata.buyer_id } as PostData, prisma);
    // });


}

const handleSubscriptionDeleted = async (subscription: Stripe.Subscription) => {
    console.log('Subscription deleted:', subscription);
    const metadata = subscription.metadata;
    // await prisma.stripe_housing_payments.update({
    //     where: {
    //         subscriptionID: subscription.id
    //     },
    //     data: {
    //         status: "canceled",
    //         cancelled_at: new Date(),
    //         updated_at: new Date(),
    //     }
    // })
}
export function registerStripeRoutes(app: IHonoApp) {
    app.post('api/hono/stripe-webhook', async (c) => {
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
                'account.updated': async () => handleAccountUpdated(event.data.object as Stripe.Account),
                'invoice.payment_succeeded': async () => handleInvoicePaymentSucceeded(event.data.object as Stripe.Invoice),
                'payment_intent.succeeded': async () => handlePaymentIntentSucceeded(event.data.object as Stripe.PaymentIntent),
                'customer.subscription.deleted': async () => handleSubscriptionDeleted(event.data.object as Stripe.Subscription),
                'invoice.payment_failed': async () => handleInvoicePaymentFailed(event.data.object as Stripe.Invoice),
            }
            if (handlers[event.type]) {
                await handlers[event.type]();
            } else {
                console.log('unhandled event:', event);
            }
            // Return a response to acknowledge receipt of the event
            return c.json({ received: true });
        }
    })
}