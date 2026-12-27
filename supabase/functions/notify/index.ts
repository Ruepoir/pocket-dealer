// Sends Emerald Table's notifications. Its keys are made here on first use and never leave the database.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, content-type', 'access-control-allow-methods': 'POST' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
const london = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', ...options }).format(new Date());

async function keys() {
  const read = async () => Object.fromEntries(((await db.from('app_keys').select('*')).data ?? []).map((r) => [r.name, r.value]));
  let k = await read();
  if (!k.vapid_private) {
    const pair = webpush.generateVAPIDKeys();
    await db.from('app_keys').upsert([{ name: 'vapid_public', value: pair.publicKey }, { name: 'vapid_private', value: pair.privateKey }], { ignoreDuplicates: true });
    k = await read();
  }
  webpush.setVapidDetails('https://ruepoir.github.io/pocket-dealer/', k.vapid_public, k.vapid_private);
  return k;
}
// deno-lint-ignore no-explicit-any
async function send(subs: any[], message: unknown) {
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(message), { TTL: 3600 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
      else console.error('push failed', code);
    }
  }
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  const body = await req.json().catch(() => ({}));
  const k = await keys();
  if (body.type === 'key') return reply({ key: k.vapid_public });

  if (body.type === 'challenge') {
    // Only the challenger may ask, and each challenge is announced once.
    const { data: s } = await db.from('sessions').select('person').eq('token', body.token).maybeSingle();
    if (!s) return reply({ error: 'not_signed_in' }, 401);
    const { data: c } = await db.from('challenges').update({ notified: true }).eq('id', body.id).eq('from_p', s.person)
      .eq('status', 'waiting').eq('notified', false).select().maybeSingle();
    if (!c) return reply({ sent: 0 });
    const { data: from } = await db.from('people').select('name').eq('id', c.from_p).single();
    const { data: subs } = await db.from('push_subs').select('*').eq('person', c.to_p).eq('challenges', true);
    const game = c.game === 'chess' ? 'chess' : 'Battleships';
    return reply({ sent: await send(subs ?? [], { title: 'You are challenged', body: `${from!.name} wants to play ${game} for ${c.stake} chips.`, tag: c.id }) });
  }

  if (body.type === 'remind') {
    // Called by the database's own timer, which alone knows the word.
    if (!k.cron || req.headers.get('x-cron') !== k.cron) return reply({ error: 'no' }, 401);
    const hour = Number(london({ hour: '2-digit', hourCycle: 'h23' })), today = london({ year: 'numeric', month: '2-digit', day: '2-digit' });
    if (hour < 17 || hour > 20) return reply({ sent: 0 });
    // The family tab: whoever has owed for a week is reminded, then weekly until the dealer marks it paid.
    const { data: owing } = await db.rpc('tab_due');
    let sent = 0;
    for (const d of owing ?? []) {
      const { data: phones } = await db.from('push_subs').select('*').eq('person', d.person);
      sent += await send(phones ?? [], { title: 'Your tab', body: `You owe £${(d.pence / 100).toFixed(2)}. Pay the dealer when you can.`, tag: 'tab' });
    }
    const { data: subs } = await db.from('push_subs').select('*').eq('reminders', true);
    const ids = [...new Set((subs ?? []).map((s) => s.person))];
    if (!ids.length) return reply({ sent });
    const { data: due } = await db.from('people').select('id, streak, streak_day, reminded_day, suspended').in('id', ids);
    for (const p of due ?? []) {
      if (p.suspended || p.streak_day === today || p.reminded_day === today) continue;
      await db.from('people').update({ reminded_day: today }).eq('id', p.id);
      sent += await send(subs!.filter((s) => s.person === p.id), { title: 'Keep your streak going', body: `Open Emerald Table today to keep your ${p.streak}-day streak.`, tag: 'streak' });
    }
    return reply({ sent });
  }
  return reply({ error: 'bad_request' }, 400);
});
