// Takes payments through Stripe. The secret key lives only in this function's secrets (STRIPE_SECRET_KEY).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { handle } from './core.mjs';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'POST' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });

const must = <T>({ data, error }: { data: T; error: unknown }) => { if (error) throw error; return data; };
const who = async (token: string) => must(await db.from('sessions').select('person').eq('token', token).maybeSingle())?.person;

const deps = {
  key: Deno.env.get('STRIPE_SECRET_KEY') ?? '',
  fetch,
  orderNew: async (token: string, ref: string) => must(await db.rpc('order_new', { p_token: token, p_ref: ref })),
  setSession: async (id: string, session: string) => { must(await db.from('orders').update({ session }).eq('id', id)); },
  waiting: async (token: string) => {
    const person = await who(token).catch(() => null);
    if (!person) return null;
    const since = new Date(Date.now() - 3 * 86400000).toISOString(); // a Stripe checkout lasts a day
    return must(await db.from('orders').select('id, session').eq('person', person).eq('status', 'new').not('session', 'is', null).gt('at', since).order('at', { ascending: false }).limit(10));
  },
  markPaid: async (id: string) => must(await db.rpc('order_paid', { p_order: id })),
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const body = await req.json().catch(() => ({}));
  try {
    return reply(await handle(body, deps));
  } catch (e) {
    console.error('pay failed', (e as Error).message);
    return reply({ error: 'failed' }, 500);
  }
});
