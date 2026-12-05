// Visitor feedback: fixed choices only, no free text, no raw IP stored.
export const KINDS = ['CONFIRMED', 'OUT_OF_ORDER', 'WORKING_AGAIN', 'WRONG_LOCATION', 'GONE'];
export const DAILY_LIMIT = 20;
const POINT_ID = /^(edp|osm):[A-Za-z0-9/_-]{1,40}$/;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function sha256Hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function handleFeedback(req, env) {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  const origin = req.headers.get('origin');
  if (origin && new URL(origin).host !== new URL(req.url).host) return json({ error: 'origin' }, 403);
  if (!env.DB) return json({ error: 'unavailable' }, 503);
  const text = await req.text();
  if (text.length > 512) return json({ error: 'too_large' }, 413);
  let body;
  try { body = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  if (typeof body?.pointId !== 'string' || !POINT_ID.test(body.pointId) || !KINDS.includes(body?.kind)) return json({ error: 'invalid' }, 400);

  const now = new Date().toISOString();
  const day = now.slice(0, 10);
  // Voter = daily-rotating hash of the IP: enough to rate-limit, not enough to identify or track a person.
  const voter = await sha256Hex(`${req.headers.get('cf-connecting-ip') ?? 'unknown'}|${day}|${env.FEEDBACK_SALT ?? 'water-near'}`);

  await env.DB.prepare(
    'CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, point_id TEXT NOT NULL, kind TEXT NOT NULL, voter TEXT NOT NULL, created_at TEXT NOT NULL, UNIQUE (point_id, kind, voter))',
  ).run();
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE voter = ?').bind(voter).first();
  if ((used?.n ?? 0) >= DAILY_LIMIT) return json({ error: 'rate_limited' }, 429);
  await env.DB.prepare('INSERT OR IGNORE INTO feedback (point_id, kind, voter, created_at) VALUES (?, ?, ?, ?)')
    .bind(body.pointId, body.kind, voter, now).run();
  return json({ ok: true });
}
