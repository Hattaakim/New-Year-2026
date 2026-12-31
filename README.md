# LUMEN — Countdown Tahun Baru & Dasbor Kosmis

Aplikasi web interaktif untuk menyambut Tahun Baru: hitung mundur ke 1 Januari berikutnya, kirim harapan untuk dinding harapan dunia, jelajahi Bumi 3D, dan saksikan tata surya dinamis dengan klimaks kembang api saat tengah malam tiba.

Dibangun dengan **Vite + vanilla JavaScript + Three.js**. Tidak ada framework UI, tidak ada CDN runtime — font dan tekstur Bumi dibundel lokal.

## Fitur

- **Hitung mundur dinamis** ke 1 Januari berikutnya menurut zona waktu perangkat, dengan progres tahun berjalan.
- **Gerbang Dasbor**: dasbor terkunci sampai pukul **23.00 waktu lokal tanggal 31 Desember**, terbuka selama pra-perayaan, lalu berubah menjadi **perayaan** saat 00.00 tiba.
- **27 ucapan multibahasa** yang berputar otomatis, termasuk bahasa daerah (Jawa, Sunda, Batak Toba, Bali, Betawi Tangerang, Hakka) dan Jaksel Accent (huruf Latin digambar sebagai animasi stroke SVG bertahap; aksara lain memakai reveal kaligrafi dengan subset font lokal).
- **Musik latar otomatis & looping** (`/music-assets/The_Winter_Threshold.mp3`) dengan default **unmute**, tombol mute di topbar, dan preferensi tersimpan di IndexedDB (fallback localStorage). Browser yang memblokir autoplay bersuara akan memulai musik pada interaksi pertama.
- **Harapan lazy loading & pop-up**: area gulir khusus menampilkan batch harapan baru saat digulir, dan klik harapan membuka pop-up detail dengan tombol tutup.
- **Modal harapan**: validasi alias (maks. 28) dan pesan (4–240 karakter), deteksi negara otomatis + fallback manual, sanitasi teks, filter umpatan sadar-leetspeak (Indonesia + Inggris), dan cooldown anti-spam.
- **Dasbor kosmis**: ringkasan malam, penghitung rotasi Bumi, tahun baru manusia (basis Homo sapiens vs kalender tercatat), dan estimasi generasi — semuanya dengan asumsi terbuka.
- **Globe Bumi 3D**: permukaan siang/malam, lampu kota, kilau laut, atmosfer, marker per negara dengan ukuran/ warna mengikuti jumlah harapan; klik marker atau chip untuk memfilter dinding harapan.
- **Dinding harapan**: pencarian, urutan terbaru/terlama, pagination, dan filter negara yang tersinkron dengan globe.
- **Tata surya 3D**: mode 4 planet dalam atau tata surya lengkap (8 planet), informasi planet saat diklik, dan **klimaks Tahun Baru** (kamera sinematik ke Bumi, aurora, gelombang cahaya, kembang api 3D) yang aktif otomatis saat 00.00 atau dari Demo Mode.
- **Demo Mode**: time-travel lewat voucher, sandbox data terisolasi per sesi, preset 20:00 / 23:00 / 23:30 / 23:59:50 / 00:00:00.
- **Dasbor Admin terpisah** (`admin.html`): login voucher, pengaturan global Tulis Harapan (aktif/nonaktif langsung atau terjadwal), hapus harapan satuan/bulk, dan reset database dengan dua langkah konfirmasi + backup otomatis. Halaman pengguna dan dasbor kosmis tidak lagi memuat kontrol reset.
- **Fallback lokal**: IndexedDB (utama) + localStorage; aplikasi tetap berfungsi penuh tanpa serverless/GitHub.
- **Responsif, aksesibel, reduced-motion aware**: focus trap modal, skip link, `aria-*`, penghormatan `prefers-reduced-motion`, DPR adaptif.

## Mulai Cepat

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # hasil di dist/ (index.html + dashboard.html + admin.html)
npm run preview   # http://localhost:4173
npm test          # 27 pengujian Node (clock, validasi, filter, obfuskasi, server)
```

Tanpa konfigurasi server, aplikasi berjalan dalam **mode lokal murni**: harapan disimpan di perangkat, reset hanya berlaku untuk data lokal, dan 57 harapan benih tersedia dari `src/data/seed.js`.

## Demo Mode & Voucher Admin

Demo Mode diaktifkan dari tombol **Pengaturan (ikon roda gigi)** di halaman utama.

- **Voucher admin (plaintext):** `58SYA_Gi-gUoGYGqpMd+_=qq`
- **SHA-256 (satu-satunya nilai yang boleh ada di kode):** `fbb58d6fd4d6598012227a0ff8eb26d7c66051fa2351d75eb99454d4490ceddd`

Yang terjadi setelah voucher benar:

1. Demo Mode aktif untuk sesi tab tersebut dan bilah kendali waktu virtual muncul di atas halaman.
2. Dasbor langsung dapat diakses walau waktu nyata belum 23.00.
3. Harapan yang dibuat di Demo Mode masuk ke **sandbox sesi** (`sessionStorage`, disalin dari data asli dengan timestamp diselaraskan ke jam virtual) dan tidak pernah dikirim ke GitHub atau mengubah data asli.
4. Menggeser slider ke 900 (00:00:00) memicu perayaan penuh: overlay kembang api di halaman utama, klimaks tata surya di dasbor, dan suara (bila diaktifkan).
5. Keluar Demo Mode mengembalikan aplikasi ke waktu nyata; bila dasbor sedang terkunci, Anda diarahkan kembali ke halaman utama.

Percobaan voucher salah dibatasi 5 kali per 10 menit di sisi klien (sesi), di samping pembatasan di server.

### Dasbor Admin (`/admin.html`)

Fitur pengelolaan dipisahkan dari halaman pengguna dan dasbor kosmis. Buka `admin.html` langsung, lalu masuk dengan kode voucher admin. Voucher diverifikasi ke `POST /api/admin/verify` (hash `ADMIN_VOUCHER_SHA256` di server, constant-time, dibatasi 5 percobaan gagal per 10 menit per IP); sesi admin disimpan di `sessionStorage` tab tersebut dan hilang saat logout/tab ditutup.

Yang tersedia di dasbor admin:

- **Pengaturan global Tulis Harapan** — sakelar instan aktif/nonaktif dan satu jadwal perubahan pada tanggal-waktu tertentu (mengikuti zona waktu lokal perangkat admin, disimpan sebagai ISO/UTC). Pengaturan disimpan di dokumen `data/wishes.obf`; saat nonaktif, tombol Tulis Harapan di halaman utama dinonaktifkan, formulir menampilkan pemberitahuan, dan `POST /api/quotes` menolak dengan `403 writing_disabled`. Perubahan terjadwal dievaluasi saat request masuk/UI dimuat, jadi tidak memerlukan cron.
- **Hapus harapan** — pencarian, pilih satu atau beberapa harapan (termasuk "Pilih semua hasil"), lalu konfirmasi lewat modal. Penghapusan langsung berlaku di server/GitHub dan cache lokal.
- **Reset database** — dua langkah konfirmasi (voucher + ketik `RESET`), backup JSON otomatis diunduh, backup terobfuskasi disimpan di `data/backups/wishes-backup-<timestamp>.obf` (serverless), lalu dokumen dikosongkan. Pengaturan global Tulis Harapan dipertahankan. Gangguan jaringan tidak di-fallback ke reset lokal saat API aktif.

> Di preview statis (tanpa `/api`), seluruh aksi admin hanya mengubah cache/penyimpanan lokal perangkat dan login memakai hash di `src/config.js`. Ini bukan pengganti pengelolaan server untuk produksi.

## Deployment Serverless (Vercel + GitHub Contents API)

Repositori sudah menyertakan `vercel.json`, fungsi `api/quotes.js`, serta `api/admin/reset.js`, `api/admin/settings.js`, `api/admin/wishes.js`, dan `api/admin/verify.js`. Tidak ada token atau secret yang dikirim ke frontend.

### 1. Siapkan repositori data GitHub

Buat repositori (boleh repositori yang sama dengan aplikasi) dan siapkan berkas `data/wishes.obf`. Buat **fine-grained personal access token** dengan izin **Contents: Read and write** hanya untuk repositori tersebut.

### 2. Konfigurasikan environment variables di Vercel

Salin dari `.env.example`. Variabel tanpa prefix `VITE_` hanya tersedia di serverless dan tidak pernah masuk bundel klien:

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `GITHUB_TOKEN` | ya | Fine-grained PAT dengan izin Contents read/write. |
| `GITHUB_REPO` | ya | `pemilik/repo`, mis. `Hattaakim/New-Year-2026`. |
| `GITHUB_BRANCH` | tidak | Default `main` (fallback ke ref commit Vercel). |
| `GITHUB_DATA_PATH` | tidak | Default `data/wishes.obf`. |
| `DATA_XOR_KEY` | ya | Kunci obfuskasi XOR; ganti contoh dengan string acak panjang milik Anda. |
| `ADMIN_VOUCHER_SHA256` | ya | Hash SHA-256 voucher admin. Bisa memakai hash yang sama dengan `src/config.js` atau hash voucher baru. |
| `RATE_LIMIT_SALT` | disarankan | Salt untuk hash IP sementara di rate limiter. |
| `VITE_API_BASE` | tidak | Kosongkan untuk otomatis memakai `/api` di domain Vercel; isi untuk domain API terpisah. |

Frontend mengaktifkan API otomatis ketika `VITE_API_BASE` diset, parameter `?api=1`/`?api=<url>` diberikan, atau aplikasi berjalan di produksi pada domain `*.vercel.app`, `*.netlify.app`, `*.workers.dev`. Pada host lain, set `VITE_API_BASE=/api` saat build atau buka dengan `?api=1`. Paksa mode lokal dengan `?api=0`.

### 3. Ganti kunci obfuskasi dan bangun ulang data

Data benih yang di-commit dibuat dengan kunci contoh `lumen-example-obfuscation-key-change-me`. Sebelum produksi:

```bash
DATA_XOR_KEY="kunci-acak-panjang-anda" npm run obfuscate
```

Perintah ini membaca `src/data/seed.js`, menulis `data/wishes.obf` (format `LUMEN1:` + Base64), dan memverifikasi round-trip. Samakan `DATA_XOR_KEY` di serverless. Untuk kunci baru, Anda juga dapat mengosongkan `data/wishes.obf` agar dibuat otomatis pada penulisan pertama, atau menjalankan ulang skrip di atas.

### 4. Deploy

```bash
npm run build
npx vercel --prod
```

Atau hubungkan repositori ke Vercel (framework Vite, output `dist`). `vercel.json` sudah mengatur header keamanan (`nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), `Cache-Control: no-store` untuk `/api/*`, dan durasi fungsi 15 detik.

### API

| Metode & rute | Fungsi |
| --- | --- |
| `GET /api/quotes` | Membaca dokumen GitHub, mendekode di server, mengembalikan `{ wishes, settings, meta }`. |
| `POST /api/quotes` | Validasi (`shared/validation.js`), filter umpatan, menolak bila Tulis Harapan nonaktif (`403 writing_disabled`), rate limit per IP-hash, lalu menambahkan harapan dengan retry optimistis. |
| `POST /api/admin/verify` | Header `x-admin-voucher`. Memeriksa voucher admin tanpa mengubah data. |
| `POST /api/admin/settings` | Header `x-admin-voucher`. Body `{ writing: { enabled, schedule } }`; memvalidasi jadwal harus di masa depan lalu menyimpan pengaturan global. |
| `POST /api/admin/wishes` | Header `x-admin-voucher`. Body `{ ids: string[] }` untuk menghapus harapan satuan atau bulk dalam satu commit. |
| `POST /api/admin/reset` | Header `x-admin-voucher`. Memverifikasi SHA-256 constant-time, membatasi 5 percobaan gagal/10 menit, menulis backup ke `data/backups/`, mengosongkan harapan, mempertahankan pengaturan, mengembalikan backup JSON. |

**Konkurensi & penyimpanan**: setiap penulisan membaca dokumen + SHA terbaru, menulis lewat Contents API, dan mengulang hingga 5 kali dengan backoff eksponensial bila GitHub mengembalikan konflik SHA (409/422). Rate limiter bersifat in-memory per instance serverless (cocok untuk skala kecil); untuk traffic tinggi gunakan penyimpanan bersama seperti Redis/KV.

## Keamanan & Batasan Obfuskasi

- **Obfuskasi bukan enkripsi.** `data/wishes.obf` adalah JSON → gzip → XOR dengan keystream SHA-256 → Base64. Siapa pun yang memiliki `DATA_XOR_KEY` (atau akses ke environment serverless) dapat membacanya. Jangan menyimpan data pribadi sensitif: tidak ada email, koordinat presisi, atau IP mentah di dokumen.
- Token GitHub, `DATA_XOR_KEY`, `ADMIN_VOUCHER_SHA256`, dan salt hanya ada di environment serverless. Frontend hanya menyimpan hash voucher dan kunci API non-rahasia.
- Semua input pengguna dirender lewat `textContent`/DOM API (tidak pernah `innerHTML`), divalidasi ulang di server, dan dibersihkan dari karakter kontrol/zero-width.
- IP untuk rate limit di-hash dengan salt; tidak disimpan mentah.
- Deteksi negara memakai `https://ipwho.is` (tanpa GPS). Bila gagal/diblokir, aplikasi memakai zona waktu perangkat, lalu locale, lalu pilihan manual; pengguna selalu dapat mengganti negara.
- Layanan gratis `ipwho.is` dapat membalas HTTP 429 pada jaringan bersama; fallback di atas tetap berjalan.

## Asumsi Penghitung Kosmis

| Kartu | Rumus / basis |
| --- | --- |
| Rotasi Bumi | `4,54 miliar tahun × 365,2425 hari/tahun`, ditambah fraksi tahun berjalan × 365,2425. Fraksi hari ini = jam/menit/detik lokal ÷ 24 jam. |
| Tahun Baru Manusia | Basis **Homo sapiens**: `±300.000 + fraksi tahun` (astronomis, bukan perayaan kalender). Basis **kalender tercatat**: `±5.000 + fraksi tahun`. |
| Generasi Tercatat | `±5.000 tahun ÷ 27,5 tahun` → `±182 generasi`; rentang wajar 167–200 (basis 25–30 tahun per generasi). |
| Tata surya | Ukuran/jarak diskalakan agar nyaman dijelajahi; periode orbit disederhanakan; Bumi memakai tekstur lokal. |

## Struktur Proyek

```
index.html / dashboard.html / admin.html  Tiga halaman Vite (multi-page)
src/main.js                      Entry halaman utama (countdown, voice, modal, demo)
src/dashboard.js                 Entry dasbor kosmis (tanpa kontrol admin/reset)
src/admin.js                     Entry dasbor admin (login, pengaturan, hapus, reset)
src/config.js                    Hash voucher, batas rate limit, apiBase()
src/lib/                         clock, data, store, audio, geo, voice, cards, session, ui, fireworks, sha256
src/three/globe.js, solar.js     Scene Three.js (dimuat dinamis / lazy)
src/styles/                      base, components, fonts, main, dashboard, admin
src/data/                        countries, greetings (27 bahasa), seed (57 harapan)
src/assets/fonts/                Font inti + subset kaligrafi lokal
public/textures/                 Tekstur Bumi (siang, lampu malam, specular)
shared/validation.js, filter.js, settings.js  Dipakai bersama klien & serverless
server/                          obfuscation, github (commit/backup/retry), http, rateLimit
api/                             Handler Vercel (quotes, admin/verify, admin/settings, admin/wishes, admin/reset)
data/wishes.obf                  Dokumen benih terobfuskasi
tests/                           core.test.mjs, server.test.mjs (node --test)
scripts/obfuscate-data.mjs       Encode ulang data benih
```

## Pengujian

`npm test` menjalankan 27 pengujian tanpa dependensi tambahan:

- pemetaan waktu Demo Mode & fase gerbang dasbor (termasuk 1 Januari),
- format countdown & sisa waktu akses,
- validasi harapan, sanitasi, filter umpatan leetspeak (dan kata wajar yang tidak boleh tertangkap),
- round-trip obfuskasi, determinisme, penolakan kunci salah, validasi `data/wishes.obf`,
- validasi format hash voucher serta tidak adanya batas panjang minimum voucher di frontend,
- pengaturan global Tulis Harapan: default, sakelar instan, jadwal satu kali, validasi jadwal lampau, dan kontrol reset hanya ada di dasbor admin,
- jumlah & kelengkapan 27 ucapan (termasuk 7 ucapan daerah/Jaksel baru),
- alur serverless dengan GitHub tiruan: baca/tulis dokumen, retry konflik 409, backup sebelum reset, penolakan voucher salah (401), verifikasi voucher admin, pengaturan global + penolakan `POST /api/quotes` saat nonaktif, hapus harapan satuan/bulk, reset yang mempertahankan pengaturan, validasi + cooldown `POST /api/quotes`, dan 503 saat konfigurasi belum lengkap.

Verifikasi browser (Chromium + Playwright) dilakukan terhadap hasil `npm run build`: 27 ucapan dan animasi stroke, musik autoplay/loop, mute default-unmute tersimpan di IndexedDB dan dipulihkan setelah reload, fallback autoplay setelah interaksi, area gulir quotes dengan lazy loading hingga 57 harapan, pop-up quotes (klik, keyboard, tombol tutup, Escape), voucher pendek tanpa error panjang minimum, dasbor admin (login, pengaturan langsung/terjadwal, hapus satuan/bulk, reset dengan unduhan backup), halaman pengguna saat Tulis Harapan nonaktif, dasbor pengguna tanpa kontrol reset, serta tata letak desktop dan mobile tanpa overflow horizontal.

## Aksesibilitas & Privasi

- Struktur heading semantik, `aria-label` pada kontrol ikon, `aria-pressed` untuk toggle, `role="dialog"` + focus trap + Escape pada modal, `aria-live` pada daftar harapan, dan tautan lompat ke konten.
- Animasi aurora, bintang, kembang api, dan kamera menghormati `prefers-reduced-motion`; canvas berhenti saat tab tersembunyi atau di luar viewport, dan pixel ratio turun otomatis bila frame time tinggi.
- Suara tidak pernah autoplay; hanya aktif setelah pengguna menyalakan toggle.
- Tidak ada analytics atau cookie pihak ketiga.

---

<!-- omgithub:readme:start -->
## 🚀 Build, play, and remix with OMGithub

**Remixed using [OMGithub.com](https://go.ondev.store/).**

[![OMGithub](https://img.shields.io/badge/OMGithub-Open%20project-orange?style=for-the-badge)](https://go.ondev.store/Hattaakim/New-Year-2026)
[![GitHub](https://img.shields.io/badge/GitHub-Source-181717?logo=github&style=for-the-badge)](https://github.com/Hattaakim/New-Year-2026)

- 🎮 [Open the project](https://go.ondev.store/Hattaakim/New-Year-2026).
- ✨ [Remix this project](https://go.ondev.store/Hattaakim/New-Year-2026?remix=1).
- 💻 [Explore the source](https://github.com/Hattaakim/New-Year-2026).
- 🛠️ [Check build runs](https://github.com/Hattaakim/New-Year-2026/actions).
- 🐛 [Report an issue](https://github.com/Hattaakim/New-Year-2026/issues).
- 👤 [Explore the creator's projects](https://go.ondev.store/Hattaakim).
- 🌍 [Create with OMGithub](https://go.ondev.store/).
- 🧬 [Explore the remix source](https://go.ondev.store/Hattaakim/New-Year-2026).
<!-- omgithub:readme:end -->
