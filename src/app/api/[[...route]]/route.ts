
import { Hono } from 'hono'
import { handle } from 'hono/vercel'
// import { eventfeedroute } from '../hono/routes/event-feed/eventsroute';
import { BlankEnv, BlankSchema } from 'hono/types';
import { User, SupabaseClient } from '@supabase/supabase-js';
import { registerStripeRoutes } from './stripe/_route';
export const runtime = "nodejs";
// Define the Variables type to match the main app
type Variables = {
    supabase: SupabaseClient
    user: User | null
}
export type IHonoApp = Hono<{
    Variables: Variables
}, BlankSchema, "/">;

// Create Hono app without body parsing for webhooks
const app: IHonoApp = new Hono();

registerStripeRoutes(app);


const urlPrefix = '/api';



export const GET = handle(app)
export const POST = handle(app)




