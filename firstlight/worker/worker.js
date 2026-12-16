// First Light shot list API (Cloudflare Worker, D1 binding: DB)
// GET  /api/shots          -> { rows: [{ id, done, note, by, at }] }
// POST /api/shots  { id, done?, note?, by? }
const ORIGINS = ['https://eyebyte.tv', 'https://www.eyebyte.tv'];

function cors(req) {
  const o = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Vary': 'Origin',
  };
}
const json = (req, body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req) } });

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
    if (url.pathname !== '/api/shots') return json(req, { error: 'not found' }, 404);

    if (req.method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, done, note, by, at FROM shots').all();
      return json(req, { rows: results });
    }

    if (req.method === 'POST') {
      let b;
      try { b = await req.json(); } catch { return json(req, { error: 'bad json' }, 400); }
      const id = String(b.id || '');
      if (!/^[a-z0-9-]{1,40}$/.test(id)) return json(req, { error: 'bad id' }, 400);
      const by = String(b.by || '').slice(0, 40);
      const now = Date.now();
      await env.DB.prepare('INSERT OR IGNORE INTO shots (id) VALUES (?1)').bind(id).run();
      if (typeof b.done === 'boolean')
        await env.DB.prepare('UPDATE shots SET done = ?2, by = ?3, at = ?4 WHERE id = ?1').bind(id, b.done ? 1 : 0, by, now).run();
      if (typeof b.note === 'string')
        await env.DB.prepare('UPDATE shots SET note = ?2, at = ?3 WHERE id = ?1').bind(id, b.note.slice(0, 2000), now).run();
      const row = await env.DB.prepare('SELECT id, done, note, by, at FROM shots WHERE id = ?1').bind(id).first();
      return json(req, { row });
    }
    return json(req, { error: 'method' }, 405);
  },
};
