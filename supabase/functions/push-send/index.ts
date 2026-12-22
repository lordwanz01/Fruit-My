// FRUIT MY · push-send: delivers phone notifications (Web Push).
// Called every 5 minutes by pg_cron (job fruitmy-push) with the x-cron-token header.
// It asks public.push_due() what to send (the database decides who and when, and marks
// it sent), delivers each message with the VAPID key, and removes subscriptions the
// push service reports gone. The keys are in Supabase Vault (push_vapid_public,
// push_vapid_private, push_cron_token), read with the service role, never in the repository.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.48.1';

const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const { data: cfg } = await db.rpc('push_config');
  const token = cfg?.push_cron_token;
  if (!token || req.headers.get('x-cron-token') !== token) return new Response('forbidden', { status: 403 });
  webpush.setVapidDetails('https://lordwanz01.github.io/Fruit-My/play/', cfg.push_vapid_public, cfg.push_vapid_private);

  const { data, error } = await db.rpc('push_due');
  if (error) return new Response(JSON.stringify({ error: error.message }), { status: 500 });

  const list = (data ?? []) as Array<{ endpoint: string; p256dh: string; auth: string; title: string; body: string; tag: string }>;
  const gone: string[] = [];
  let sent = 0, failed = 0;
  await Promise.all(list.map(async (m) => {
    try {
      await webpush.sendNotification(
        { endpoint: m.endpoint, keys: { p256dh: m.p256dh, auth: m.auth } },
        JSON.stringify({ title: m.title, body: m.body, tag: m.tag }),
        { TTL: 3600, urgency: 'normal' },
      );
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(m.endpoint); else failed++;
    }
  }));
  if (gone.length) await db.rpc('push_gone', { p_endpoints: gone });
  return new Response(JSON.stringify({ due: list.length, sent, gone: gone.length, failed }), { headers: { 'content-type': 'application/json' } });
});
