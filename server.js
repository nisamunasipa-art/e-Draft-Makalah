import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync, mkdirSync } from 'node:fs';
import { randomBytes, randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import { buatAI, pesanGalat } from './ai.js';

if (existsSync('.env')) process.loadEnvFile('.env');
const E = process.env, AKAR = path.join(import.meta.dirname, 'public');
const angka = (v, d) => (Number(v) > 0 ? Number(v) : d);
/* Railway memberi tahu letak volume lewat RAILWAY_VOLUME_MOUNT_PATH */
const RAILWAY = !!E.RAILWAY_PROJECT_ID;
if (RAILWAY && !E.RAILWAY_VOLUME_MOUNT_PATH) { console.error('Volume belum dipasang. Tambahkan volume di Railway (mount path /data) supaya kode akses tidak hilang.'); process.exit(1); }
const PORT = E.PORT ?? 3000, DATA = E.RAILWAY_VOLUME_MOUNT_PATH || E.DATA || './data', MAKS_MAKALAH = angka(E.BATAS_MAKALAH_USD, 4), MAKS_BULAN = angka(E.BATAS_BULAN_USD, 50);
if (!E.ADMIN_SANDI || E.ADMIN_SANDI.length < 10) { console.error('Isi ADMIN_SANDI minimal 10 karakter.'); process.exit(1); }
if (!E.ANTHROPIC_API_KEY) { console.error('Isi ANTHROPIC_API_KEY.'); process.exit(1); }
const ai = buatAI({ model: E.MODEL || 'claude-opus-5-6', baseURL: E.ANTHROPIC_BASE_URL });

mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(path.join(DATA, 'makalah.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS kode(kode TEXT PRIMARY KEY, jatah INTEGER NOT NULL, terpakai INTEGER NOT NULL DEFAULT 0, catatan TEXT NOT NULL DEFAULT '', habis INTEGER, aktif INTEGER NOT NULL DEFAULT 1, dibuat INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS makalah(id TEXT PRIMARY KEY, kode TEXT NOT NULL REFERENCES kode(kode), biaya REAL NOT NULL DEFAULT 0, dibuat INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS pakai(waktu INTEGER NOT NULL, makalah TEXT NOT NULL, biaya REAL NOT NULL);
CREATE INDEX IF NOT EXISTS pakai_waktu ON pakai(waktu);
CREATE TABLE IF NOT EXISTS setelan(k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
const q = Object.fromEntries(Object.entries({
  kode: 'SELECT * FROM kode WHERE kode=?',
  ambil: 'UPDATE kode SET terpakai=terpakai+1 WHERE kode=? AND aktif=1 AND terpakai<jatah AND (habis IS NULL OR habis>?)',
  makalahBaru: 'INSERT INTO makalah(id,kode,dibuat) VALUES(?,?,?)',
  makalah: 'SELECT * FROM makalah WHERE id=? AND kode=?',
  tambah: 'UPDATE makalah SET biaya=biaya+? WHERE id=?',
  pakai: 'INSERT INTO pakai VALUES(?,?,?)',
  bulan: 'SELECT COALESCE(SUM(biaya),0) n FROM pakai WHERE waktu>=?',
  kodeBaru: 'INSERT INTO kode(kode,jatah,catatan,habis,dibuat) VALUES(?,?,?,?,?)',
  semua: 'SELECT k.*, COALESCE((SELECT SUM(biaya) FROM makalah m WHERE m.kode=k.kode),0) biaya FROM kode k ORDER BY dibuat DESC, kode LIMIT 1000',
  rata: 'SELECT COUNT(*) n, COALESCE(AVG(biaya),0) rata, COALESCE(MAX(biaya),0) maks FROM makalah WHERE biaya>0',
  aktif: 'UPDATE kode SET aktif=? WHERE kode=?',
  setel: 'INSERT INTO setelan VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v',
  setelan: 'SELECT v FROM setelan WHERE k=?',
}).map(([k, s]) => [k, db.prepare(s)]));

const TOKO = { nama: 'e-Draft', wa: '', paket: [{ nama: 'Coba', jatah: 1, harga: 0 }, { nama: 'Hemat', jatah: 3, harga: 0 }, { nama: 'Semester', jatah: 10, harga: 0 }] };
const toko = () => JSON.parse(q.setelan.get('toko')?.v ?? 'null') ?? TOKO;
const awalBulan = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1); };

/* --- alat --- */
class Galat extends Error { constructor(status, kode, pesan) { super(pesan); this.status = status; this.kode = kode; } }
const HURUF = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const kodeAcak = () => 'EDR-' + [0, 1, 2].map(() => Array.from({ length: 4 }, () => HURUF[randomInt(HURUF.length)]).join('')).join('-');
const sidik = s => createHash('sha256').update(String(s)).digest();
/* Railway mengisi X-Real-IP sendiri; proxy lain menambahkan alamat asli di akhir X-Forwarded-For */
const ip = r => (RAILWAY && r.headers['x-real-ip']) || (E.PROXY === '1' && r.headers['x-forwarded-for']?.split(',').at(-1).trim()) || r.socket.remoteAddress;
const gagalMasuk = new Map(); /* ip -> [jumlah, reset] */
const cekCoba = i => { const g = gagalMasuk.get(i); if (g && g[1] > Date.now() && g[0] >= 10) throw new Galat(429, 'coba', 'Terlalu banyak percobaan. Coba lagi 15 menit lagi.'); };
const catatGagal = i => { const g = gagalMasuk.get(i); if (g && g[1] > Date.now()) g[0]++; else gagalMasuk.set(i, [1, Date.now() + 9e5]); };
setInterval(() => { for (const [k, v] of gagalMasuk) if (v[1] < Date.now()) gagalMasuk.delete(k); }, 6e5).unref();
const kunci = r => (r.headers.authorization ?? '').replace(/^Bearer /, '').trim();
const badan = async (r, maks = 4e5) => {
  if (!/^application\/json/.test(r.headers['content-type'] ?? '')) throw new Galat(415, 'format', 'Format tidak didukung.');
  const b = []; let n = 0;
  for await (const c of r) { n += c.length; if (n > maks) throw new Galat(413, 'besar', 'Naskah terlalu panjang.'); b.push(c); }
  try { const x = JSON.parse(Buffer.concat(b)); if (x && typeof x === 'object') return x; } catch {}
  throw new Galat(400, 'format', 'Data tidak terbaca.');
};
const json = (s, status, x) => { s.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); s.end(JSON.stringify(x)); };
const pembeli = r => {
  const i = ip(r); cekCoba(i);
  const k = q.kode.get(kunci(r).toUpperCase());
  if (!k) { catatGagal(i); throw new Galat(401, 'kode', 'Kode akses tidak dikenal. Periksa lagi penulisannya.'); }
  if (!k.aktif) throw new Galat(403, 'kode', 'Kode akses ini dinonaktifkan. Hubungi penjual.');
  if (k.habis && k.habis < Date.now()) throw new Galat(403, 'kode', 'Masa berlaku kode akses ini sudah habis.');
  return k;
};
const admin = r => { const i = ip(r); cekCoba(i); if (!timingSafeEqual(sidik(kunci(r)), sidik(E.ADMIN_SANDI))) { catatGagal(i); throw new Galat(401, 'admin', 'Kata sandi salah.'); } };
const bulat = (v, a, b, nama) => { const n = Number(v); if (!Number.isInteger(n) || n < a || n > b) throw new Galat(400, 'isian', `${nama} harus ${a} sampai ${b}.`); return n; };

/* --- rute --- */
const sibuk = new Set();
const rute = {
  'GET /api/toko': (r, s) => json(s, 200, toko()),
  'GET /api/saya': (r, s) => { const k = pembeli(r); json(s, 200, { sisa: k.jatah - k.terpakai, jatah: k.jatah, habis: k.habis }); },
  'POST /api/makalah': (r, s) => {
    const k = pembeli(r);
    if (!q.ambil.run(k.kode, Date.now()).changes) throw new Galat(402, 'habis', 'Kuota makalah pada kode ini sudah habis. Beli paket baru untuk melanjutkan.');
    const id = randomBytes(16).toString('hex'); q.makalahBaru.run(id, k.kode, Date.now());
    json(s, 201, { id, sisa: k.jatah - k.terpakai - 1 });
  },
  'POST /api/ai': async (r, s) => {
    const k = pembeli(r), { makalah, prompt, cari } = await badan(r);
    if (typeof prompt !== 'string' || !prompt.trim()) throw new Galat(400, 'format', 'Permintaan kosong.');
    const m = q.makalah.get(String(makalah), k.kode);
    if (!m) throw new Galat(404, 'makalah', 'Makalah tidak ditemukan.');
    if (m.biaya >= MAKS_MAKALAH) throw new Galat(402, 'batas', 'Batas pemakaian AI untuk makalah ini habis. Anda masih bisa menyunting dan mengunduhnya, atau mulai makalah baru.');
    if (q.bulan.get(awalBulan()).n >= MAKS_BULAN) { console.error('BATAS_BULAN_USD tercapai'); throw new Galat(503, 'layanan', 'Layanan AI sedang penuh. Hubungi penjual.'); }
    if (sibuk.has(m.id)) throw new Galat(409, 'sibuk', 'Makalah ini masih diproses di tab lain.');
    sibuk.add(m.id);
    const batal = new AbortController(); s.on('close', () => { if (!s.writableFinished) batal.abort(); });
    s.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
    const tulis = x => s.write(JSON.stringify(x) + '\n'), detak = setInterval(() => tulis({}), 1e4); tulis({});
    try {
      const h = await ai({ prompt, cari: cari === true, signal: batal.signal, kirim: d => tulis({ d }), catat: b => { q.tambah.run(b, m.id); q.pakai.run(Date.now(), m.id, b); } });
      tulis({ selesai: true, ...h });
    } catch (e) {
      if (!batal.signal.aborted) { console.error('AI:', e?.status ?? '', e?.message); const [kode, pesan] = pesanGalat(e); tulis({ galat: kode, pesan }); }
    } finally { clearInterval(detak); sibuk.delete(m.id); s.end(); }
  },
  'GET /api/admin': (r, s) => { admin(r); json(s, 200, { toko: toko(), kode: q.semua.all(), ringkas: { ...q.rata.get(), bulan: q.bulan.get(awalBulan()).n, batasBulan: MAKS_BULAN, batasMakalah: MAKS_MAKALAH, model: E.MODEL || 'claude-opus-5-6' } }); },
  'POST /api/admin/kode': async (r, s) => {
    admin(r); const x = await badan(r), n = bulat(x.jumlah, 1, 100, 'Jumlah kode'), j = bulat(x.jatah, 1, 1000, 'Kuota'), h = x.hari ? bulat(x.hari, 1, 3650, 'Masa berlaku') : null;
    const baru = Array.from({ length: n }, kodeAcak), t = Date.now();
    for (const k of baru) q.kodeBaru.run(k, j, String(x.catatan ?? '').slice(0, 200), h && t + h * 864e5, t);
    json(s, 201, { kode: baru });
  },
  'POST /api/admin/aktif': async (r, s) => { admin(r); const x = await badan(r); q.aktif.run(x.aktif ? 1 : 0, String(x.kode)); json(s, 200, {}); },
  'POST /api/admin/toko': async (r, s) => {
    admin(r); const x = await badan(r), wa = String(x.wa ?? '').replace(/\D/g, '').replace(/^0/, '62');
    if (wa && !/^\d{9,15}$/.test(wa)) throw new Galat(400, 'isian', 'Nomor WhatsApp tidak valid.');
    const paket = (Array.isArray(x.paket) ? x.paket : []).slice(0, 6).filter(p => p?.nama).map(p => ({ nama: String(p.nama).slice(0, 40), jatah: bulat(p.jatah, 1, 1000, 'Kuota paket'), harga: bulat(p.harga || 0, 0, 1e9, 'Harga') }));
    q.setel.run('toko', JSON.stringify({ nama: String(x.nama || TOKO.nama).slice(0, 60), wa, paket })); json(s, 200, toko());
  },
};

const TIPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.ttf': 'font/ttf', '.svg': 'image/svg+xml', '.png': 'image/png' };
const HALAMAN = { '/': '/index.html', '/app': '/app.html', '/admin': '/admin.html', '/ketentuan': '/ketentuan.html' };
const PENGAMAN = {
  'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'strict-transport-security': 'max-age=31536000',
};
export const server = http.createServer(async (r, s) => {
  for (const [k, v] of Object.entries(PENGAMAN)) s.setHeader(k, v);
  try {
    const { pathname } = new URL(r.url, 'http://x'), f = rute[`${r.method} ${pathname}`];
    if (f) return await f(r, s);
    if (pathname.startsWith('/api/') || !['GET', 'HEAD'].includes(r.method)) throw new Galat(404, 'rute', 'Tidak ditemukan.');
    const p = path.join(AKAR, decodeURIComponent(HALAMAN[pathname] ?? pathname));
    if (!p.startsWith(AKAR + path.sep) || !TIPE[path.extname(p)]) throw new Galat(404, 'rute', 'Halaman tidak ditemukan.');
    const isi = await readFile(p).catch(() => { throw new Galat(404, 'rute', 'Halaman tidak ditemukan.'); });
    s.writeHead(200, { 'content-type': TIPE[path.extname(p)], 'cache-control': /\/(vendor|fonts)\//.test(p) ? 'public, max-age=86400' : 'no-cache' });
    s.end(r.method === 'HEAD' ? undefined : isi);
  } catch (e) {
    const g = e instanceof Galat ? e : e instanceof URIError || e?.code === 'ERR_INVALID_URL' ? new Galat(400, 'rute', 'Alamat tidak valid.') : null;
    if (!g) console.error(e);
    if (s.headersSent) return s.end();
    json(s, g?.status ?? 500, { galat: g?.kode ?? 'server', pesan: g?.message ?? 'Terjadi gangguan di server.' });
  }
});
server.requestTimeout = 6e4;
server.listen(PORT, () => console.log(`Berjalan di http://localhost:${server.address().port}`));
