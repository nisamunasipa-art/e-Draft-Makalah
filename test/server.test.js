import test from 'node:test'; import assert from 'node:assert/strict'; import http from 'node:http'; import { mkdtempSync } from 'node:fs'; import os from 'node:os'; import path from 'node:path';
/* Claude tiruan: memeriksa bentuk permintaan dan mengalirkan SSE */
let permintaan = [], mode = 'biasa';
const claude = http.createServer(async (r, s) => { let b = ''; for await (const c of r) b += c; const x = JSON.parse(b); permintaan.push({ x, h: r.headers });
  if (mode === '400') { s.writeHead(400, { 'content-type': 'application/json' }); return s.end('{"type":"error","error":{"type":"invalid_request_error","message":"rahasia internal"}}'); }
  s.writeHead(200, { 'content-type': 'text/event-stream' }); const k = (t, d) => s.write(`event: ${t}\ndata: ${JSON.stringify({ type: t, ...d })}\n\n`);
  const jeda = mode === 'jeda' && permintaan.length === 1;
  k('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: x.model, content: [], stop_reason: null, usage: { input_tokens: 100000, output_tokens: 1 } } });
  if (x.tools) { k('content_block_start', { index: 0, content_block: { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: 'https://example.com/a', title: 'A', encrypted_content: 'x' }] } }); k('content_block_stop', { index: 0 }); }
  const i = x.tools ? 1 : 0; k('content_block_start', { index: i, content_block: { type: 'text', text: '' } }); k('content_block_delta', { index: i, delta: { type: 'text_delta', text: 'Halo ' } });
  if (mode === 'gantung') return;
  k('content_block_delta', { index: i, delta: { type: 'text_delta', text: 'dunia' } }); k('content_block_stop', { index: i });
  k('message_delta', { delta: { stop_reason: jeda ? 'pause_turn' : mode === 'tolak' ? 'refusal' : 'end_turn' }, usage: { output_tokens: 10000, server_tool_use: { web_search_requests: x.tools ? 2 : 0 } } }); k('message_stop', {}); s.end(); });
await new Promise(r => claude.listen(0, r));
Object.assign(process.env, { ANTHROPIC_BASE_URL: `http://127.0.0.1:${claude.address().port}`, ANTHROPIC_API_KEY: 'uji', ADMIN_SANDI: 'sandi-panjang', PORT: '0', DATA: mkdtempSync(path.join(os.tmpdir(), 'mkl-')), BATAS_MAKALAH_USD: '1.5', BATAS_BULAN_USD: '100', MODEL: 'claude-opus-5-6', PROXY: '1', NO_PROXY: '*', no_proxy: '*' });
const { server } = await import('../server.js'); if (!server.listening) await new Promise(r => server.on('listening', r));
const U = `http://127.0.0.1:${server.address().port}`; let ipKe = 0;
const p = (j, k, b, o = {}) => fetch(U + j, { method: b ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + k, 'x-forwarded-for': o.ip ?? `10.0.0.${++ipKe % 250}`, ...(b ? { 'content-type': 'application/json' } : {}) }, body: b && JSON.stringify(b), signal: o.signal });
const A = 'sandi-panjang', kode = async (jatah = 1) => (await (await p('/api/admin/kode', A, { jumlah: 1, jatah })).json()).kode[0];
const baris = async r => (await r.text()).trim().split('\n').map(JSON.parse), makalah = async k => (await (await p('/api/makalah', k, {})).json()).id;
const biaya = async k => (await (await p('/api/admin', A)).json()).kode.find(x => x.kode === k).biaya;
test('kuota terpakai atomik dan habis', async () => { const k = await kode(2); const s = (await Promise.all([1, 2, 3, 4].map(() => p('/api/makalah', k, {})))).map(r => r.status).sort(); assert.deepEqual(s, [201, 201, 402, 402]); });
test('aliran AI, sumber, dan biaya', async () => { mode = 'biasa'; permintaan = []; const k = await kode(), id = await makalah(k); const b = await baris(await p('/api/ai', k, { makalah: id, prompt: 'x', cari: true }));
  assert.equal(b.map(x => x.d ?? '').join(''), 'Halo dunia'); assert.deepEqual(b.at(-1), { selesai: true, truncated: false, sources: [{ url: 'https://example.com/a', title: 'A' }] });
  assert.ok(Math.abs(await biaya(k) - (0.4 + 0.2 + 0.02)) < 1e-9); const { x, h } = permintaan[0]; assert.equal(x.output_config.effort, 'medium'); assert.equal(x.fallbacks, 'default'); assert.match(h['anthropic-beta'], /server-side-fallback/); });
test('pause_turn dilanjutkan', async () => { mode = 'jeda'; permintaan = []; const k = await kode(), id = await makalah(k); const b = await baris(await p('/api/ai', k, { makalah: id, prompt: 'x', cari: true })); assert.equal(b.at(-1).selesai, true); assert.equal(permintaan[1].x.messages.at(-1).role, 'assistant'); });
test('batas biaya per makalah', async () => { mode = 'biasa'; const k = await kode(), id = await makalah(k); for (let i = 0; i < 3; i++) await baris(await p('/api/ai', k, { makalah: id, prompt: 'x' })); assert.equal((await p('/api/ai', k, { makalah: id, prompt: 'x' })).status, 402); });
test('makalah milik kode lain ditolak', async () => { const a = await kode(), b = await kode(), id = await makalah(a); assert.equal((await p('/api/ai', b, { makalah: id, prompt: 'x' })).status, 404); });
test('galat internal tidak bocor; penolakan dijelaskan', async () => { const k = await kode(), id = await makalah(k); mode = '400'; const t = await (await p('/api/ai', k, { makalah: id, prompt: 'x' })).text(); assert.doesNotMatch(t, /rahasia/); assert.match(t, /galat/); mode = 'tolak'; assert.equal((await baris(await p('/api/ai', k, { makalah: id, prompt: 'x' }))).at(-1).galat, 'ditolak'); });
test('pembatalan tetap dicatat dan membuka kunci', async () => { mode = 'gantung'; const k = await kode(), id = await makalah(k), c = new AbortController(); const r = await p('/api/ai', k, { makalah: id, prompt: 'x' }, { signal: c.signal }); const rd = r.body.getReader(); let t = ''; while (!t.includes('Halo')) t += new TextDecoder().decode((await rd.read()).value); assert.equal((await p('/api/ai', k, { makalah: id, prompt: 'x' })).status, 409); c.abort(); await new Promise(r => setTimeout(r, 300)); assert.ok(await biaya(k) >= .4); mode = 'biasa'; assert.equal((await p('/api/ai', k, { makalah: id, prompt: 'x' })).status, 200); });
test('admin, kode nonaktif, pembatas percobaan, dan berkas', async () => { assert.equal((await p('/api/admin', 'salah')).status, 401); const k = await kode(); await p('/api/admin/aktif', A, { kode: k, aktif: false }); assert.equal((await p('/api/saya', k)).status, 403);
  for (let i = 0; i < 10; i++) await p('/api/saya', 'MKL-X', null, { ip: '9.9.9.9' }); assert.equal((await p('/api/saya', 'MKL-X', null, { ip: '9.9.9.9' })).status, 429);
  for (const j of ['/%2e%2e/server.js', '/..%2fserver.js', '/%2e%2e%2f.env', '/data/makalah.db']) assert.equal((await fetch(U + j)).status, 404); for (const j of ['/', '/app', '/admin', '/ketentuan', '/vendor/docx.js']) assert.equal((await fetch(U + j)).status, 200);
  assert.equal((await p('/api/admin/toko', A, { nama: 'T', wa: '0812-3456-7890', paket: [{ nama: 'P', jatah: 2, harga: 5000 }] }).then(r => r.json())).wa, '6281234567890'); });
test.after(() => { server.closeAllConnections(); server.close(); claude.closeAllConnections(); claude.close(); });
