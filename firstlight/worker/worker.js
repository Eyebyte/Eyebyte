// First Light shot list API (Cloudflare Worker, D1 binding: DB)
const ORIGINS = ['https://eyebyte.tv', 'https://www.eyebyte.tv'];
const ID = /^[a-z0-9-]{1,40}$/;
const WH = ['build', 'day', 'night', 'cap'];
function cors(req) {
const o = req.headers.get('Origin') || '';
return { 'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0], 'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Vary': 'Origin' };
}
const json = (req, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...cors(req) } });
export default {
async fetch(req, env) {
const url = new URL(req.url);
if (req.method === 'OPTIONS') return new Response(null, { headers: cors(req) });
if (url.pathname === '/api/shots') {
if (req.method === 'GET') {
const { results } = await env.DB.prepare('SELECT id, done, note, by, at FROM shots').all();
const t = await env.DB.prepare('SELECT id, grp, title, detail, wh, by, at FROM tasks ORDER BY at').all();
return json(req, { rows: results, tasks: t.results });
}
if (req.method === 'POST') {
let b;
try { b = await req.json(); } catch { return json(req, { error: 'bad json' }, 400); }
const id = String(b.id || '');
if (!ID.test(id)) return json(req, { error: 'bad id' }, 400);
const by = String(b.by || '').slice(0, 40);
const now = Date.now();
await env.DB.prepare('INSERT OR IGNORE INTO shots (id) VALUES (?1)').bind(id).run();
if (typeof b.done === 'boolean') await env.DB.prepare('UPDATE shots SET done = ?2, by = ?3, at = ?4 WHERE id = ?1').bind(id, b.done ? 1 : 0, by, now).run();
if (typeof b.note === 'string') await env.DB.prepare('UPDATE shots SET note = ?2, at = ?3 WHERE id = ?1').bind(id, b.note.slice(0, 2000), now).run();
const row = await env.DB.prepare('SELECT id, done, note, by, at FROM shots WHERE id = ?1').bind(id).first();
return json(req, { row });
}
}
if (url.pathname === '/api/tasks') {
if (req.method === 'POST') {
let b;
try { b = await req.json(); } catch { return json(req, { error: 'bad json' }, 400); }
const grp = String(b.grp || '');
const title = String(b.title || '').trim().slice(0, 200);
if (!ID.test(grp) || !title) return json(req, { error: 'bad task' }, 400);
const wh = WH.includes(b.wh) ? b.wh : 'day';
const id = 'x-' + crypto.randomUUID().slice(0, 12);
const task = { id, grp, title, detail: String(b.detail || '').slice(0, 1000), wh, by: String(b.by || '').slice(0, 40), at: Date.now() };
await env.DB.prepare('INSERT INTO tasks (id, grp, title, detail, wh, by, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)').bind(task.id, task.grp, task.title, task.detail, task.wh, task.by, task.at).run();
return json(req, { task });
}
if (req.method === 'DELETE') {
const id = url.searchParams.get('id') || '';
if (!/^x-[a-z0-9-]{1,38}$/.test(id)) return json(req, { error: 'bad id' }, 400);
await env.DB.prepare('DELETE FROM tasks WHERE id = ?1').bind(id).run();
await env.DB.prepare('DELETE FROM shots WHERE id = ?1').bind(id).run();
return json(req, { ok: true });
}
}
return json(req, { error: 'not found' }, 404);
}
};
