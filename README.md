# e-Draft (versi jual)

Pembeli memasukkan kode akses, membuat makalah, lalu mengunduh Word/PDF. Penjual membuat kode di `/admin`.

## Yang disiapkan
1. **Kunci API Claude**: buat akun di https://platform.claude.com, isi saldo, buat API key, pasang batas belanja bulanan, dan pastikan web search aktif. Ini terpisah dari langganan claude.ai.
2. **Hosting** yang menjalankan Docker atau Node.js 22.13+ dan punya **penyimpanan permanen** (Railway, Render, atau VPS). Hosting statis dan serverless seperti Vercel tidak cocok, karena kode akses disimpan di satu file database.
3. **Domain** (opsional).

## Pasang di Railway
1. Masuk ke https://railway.com dengan akun GitHub, buat project baru dari repositori ini. `Dockerfile` dikenali otomatis. Pemasangan pertama akan gagal sampai langkah 2 dan 3 selesai.
2. Tambahkan **volume** ke service ini dengan mount path `/data`. Tanpa volume, server sengaja tidak mau menyala supaya kode akses tidak hilang.
3. Di **Variables**, isi `ANTHROPIC_API_KEY` dan `ADMIN_SANDI` (minimal 10 karakter), lalu terapkan (Deploy).
4. Di **Settings > Networking**, buat domain publik (Generate Domain).
5. Buka `/admin`, isi nama toko, nomor WhatsApp, paket, dan harga.
6. Buat satu kode untuk diri sendiri dan buat 3-5 makalah percobaan **sebelum menentukan harga**.

Di Render atau VPS langkahnya serupa: pasang disk di `/data` dan tambahkan `PROXY=1` bila ada proxy di depannya.

Jalankan hanya satu instance. Cadangkan `/data` secara berkala.

## Coba di komputer sendiri
Salin `.env.contoh` menjadi `.env`, isi, lalu jalankan `npm ci` dan `npm start`. Buka http://localhost:3000. Pakai `PROXY=0` bila tanpa proxy.

## Menjual
Pembeli menekan "Beli lewat WhatsApp" dan membayar lewat transfer/QRIS. Anda membuat kode di `/admin` lalu mengirimkannya. Kode bisa dinonaktifkan kapan saja.

## Biaya dan pengaman
- `/admin` menampilkan biaya AI rata-rata dan tertinggi per makalah. Harga jual harus di atas angka itu plus hosting.
- `BATAS_MAKALAH_USD` (4) menghentikan AI untuk satu makalah; `BATAS_BULAN_USD` (50) menghentikan AI untuk semua pembeli. Satu panggilan terakhir bisa sedikit melewati batas.
- `MODEL=claude-sonnet-5-6` kira-kira separuh harga token; bandingkan mutunya dulu.
- Permintaan yang ditolak model otomatis dicoba dengan model cadangan (`fallbacks`), dan biayanya dihitung menurut tarif bawaan bila modelnya tidak ada di `ai.js`.

## Batas yang perlu diketahui
- Kebijakan Anthropic melarang mengumpulkan karya berbantuan AI tanpa izin atau keterangan. Karena itu ada persetujuan pembeli, batas usia 18+, dan halaman pernyataan AI. Jangan mengiklankan "anti detektor AI" atau "langsung kumpul".
- Instruksi AI (prompt) berada di kode browser, jadi orang teknis bisa melihatnya.
- `/ketentuan` adalah naskah awal, bukan nasihat hukum. Tambahkan identitas usaha dan aturan pengembalian dana.

## Uji
`npm test`
