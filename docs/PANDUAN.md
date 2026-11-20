# Panduan ORDINEX — semuanya dari nol

Dokumen ini menjelaskan **apa saja yang sudah kita bangun, kenapa bentuknya begini, dan bagaimana semua bagiannya terhubung**.
Ditulis untuk dibaca pelan-pelan, dari atas ke bawah. Kamu tidak perlu paham semuanya sekaligus.

Dokumen lain (bahasa Inggris), kalau nanti butuh detail:
- `SPEC.md`: apa yang harus dilakukan ORDINEX (sumber kebenaran)
- `ARCHITECTURE.md`: ringkasan teknis
- `SESSIONS.md`: log per sesi
- `DECISIONS.md`: perubahan spec beserta alasannya
- `CONCEPTS.md`: catatan konsep per sesi (bahasa Indonesia)

Terakhir diperbarui: 2026-11-20, setelah S1 berhasil di HP.

### Cara membaca dokumen ini

| Kamu siapa | Baca bagian |
| --- | --- |
| **Baru lihat / bukan programmer** | [A](#a-versi-2-menit-tanpa-istilah-teknis), [B](#b-kalau-ditanya-orang), lalu 1, 2, 3, 7, 14. Istilah yang asing ada di 16. |
| **Owner yang sedang belajar** | Semuanya, dari atas. Bagian 8–12 boleh dibaca belakangan, sebagai referensi. Bagian 17 menjelaskan Claude Code. |
| **Developer** | Langsung ke 4–13, atau baca `ARCHITECTURE.md`. |

Tanda **🔧 Referensi teknis** di awal sebuah bagian berarti bagian itu boleh dilewati oleh pembaca awam.

---

## Daftar isi

- [A. Versi 2 menit (tanpa istilah teknis)](#a-versi-2-menit-tanpa-istilah-teknis)
- [B. Kalau ditanya orang](#b-kalau-ditanya-orang)

1. [Apa yang sudah jadi](#1-apa-yang-sudah-jadi)
2. [Kenapa hari ini terasa ribet](#2-kenapa-hari-ini-terasa-ribet)
3. [Gambaran besar dengan analogi](#3-gambaran-besar-dengan-analogi)
4. [Kenapa Cloudflare](#4-kenapa-cloudflare)
5. [Apa yang kita lakukan di Cloudflare tadi, satu per satu](#5-apa-yang-kita-lakukan-di-cloudflare-tadi-satu-per-satu)
6. [Wrangler, deploy, dan secret](#6-wrangler-deploy-dan-secret)
7. [Push notification dan VAPID, dijelaskan pelan-pelan](#7-push-notification-dan-vapid-dijelaskan-pelan-pelan)
8. [Semua teknologi yang dipakai dan masalah yang diatasinya](#8-semua-teknologi-yang-dipakai-dan-masalah-yang-diatasinya)
9. [Semua script npm](#9-semua-script-npm)
10. [Struktur folder dan kenapa filenya banyak](#10-struktur-folder-dan-kenapa-filenya-banyak)
11. [Menelusuri satu tap "Full" dari HP sampai database](#11-menelusuri-satu-tap-full-dari-hp-sampai-database)
12. [Tes otomatis: apa dan kenapa](#12-tes-otomatis-apa-dan-kenapa)
13. [Workflow sehari-hari mulai sekarang](#13-workflow-sehari-hari-mulai-sekarang)
14. [Hasil tesmu di HP, dijelaskan](#14-hasil-tesmu-di-hp-dijelaskan)
15. [Pelajaran dari error hari ini](#15-pelajaran-dari-error-hari-ini)
16. [Kamus istilah](#16-kamus-istilah)
17. [Claude Code: alat yang membangun semua ini](#17-claude-code-alat-yang-membangun-semua-ini)

---

## A. Versi 2 menit (tanpa istilah teknis)

**ORDINEX itu apa?**
Aplikasi pribadi untuk menjalani hari: kebiasaan harian, catatan singkat tiap malam, dan pengingat di HP. Aplikasi ini dibuat untuk **satu orang saja**, yaitu pemiliknya.

**Idenya apa?**
Aplikasi yang menyesuaikan diri dengan hidupmu, bukan kamu yang dipaksa menyesuaikan diri dengan aplikasi. Tidak ada "rekor beruntun" yang hangus kalau kamu bolos sehari, dan tidak ada poin atau lencana. Yang dihitung hanya: dari hari-hari yang memang kamu jadwalkan, berapa yang benar-benar kamu jalani. Kalau sedang sakit atau sibuk, ada "mode libur", dan hari-hari itu tidak dihitung.

**Sekarang sudah sampai mana?**
Baru tahap pertama dari lima. Di tahap ini kita membuktikan bagian yang paling sulit lebih dulu: **HP bisa menerima pengingat walaupun aplikasinya tertutup, dan dari notifikasi itu kamu bisa langsung menekan "Selesai" tanpa membuka aplikasi.** Itu sudah berhasil di HP pemiliknya. Layar-layar utamanya (daftar kebiasaan, catatan malam, statistik) dibuat di tahap berikutnya.

**Jalannya bagaimana, dalam satu cerita?**
1. Aplikasinya "tinggal" di internet, di layanan milik perusahaan bernama **Cloudflare**. Mirip menyewa satu ruangan kecil di gedung besar: ada pintu masuk, meja kerja, dan lemari arsip.
2. Di pintu ada **penjaga** yang hanya mengizinkan pemilik masuk. Untuk masuk, pemilik mengetik alamat emailnya, lalu memasukkan kode yang dikirim ke email itu. Orang lain tidak bisa masuk.
3. Aplikasinya dibuka lewat browser di HP, lalu bisa **dipasang di layar HP** seperti aplikasi biasa, lengkap dengan ikon. Tidak lewat Play Store.
4. Saat pemilik menekan **"Aktifkan notifikasi"**, HP mendaftar ke **layanan pengantar notifikasi milik Google** (yang memang dipakai semua HP Android) dan menerima semacam "alamat kotak surat".
5. Saat ada pengingat, aplikasi kita menulis pesannya, **menyegelnya** sehingga hanya HP pemilik yang bisa membukanya (Google pun tidak bisa membaca isinya), lalu **memberi cap resmi** supaya Google tahu pengirimnya sah. Pesan itu dititipkan ke Google, dan Google mengantarnya ke HP.
6. Di HP ada **asisten kecil** milik aplikasi yang tetap siaga walaupun aplikasinya ditutup. Asisten ini membuka segel dan menampilkan notifikasi dengan tombol **Full** dan **Minimum**.
7. Saat pemilik menekan **Full**, asisten itu langsung melapor ke aplikasi, dan aplikasi menyimpannya di **lemari arsip** (database). Lalu muncul notifikasi kecil "Tersimpan".

**Kenapa repot memakai Cloudflare?**
Karena untuk pemakaian satu orang, Cloudflare menyediakan semuanya (tempat aplikasi, penjaga pintu, lemari arsip, dan nanti jam alarm untuk pengingat terjadwal) **gratis**, dan tidak ada komputer server yang harus dirawat sendiri.

**Ringkasnya dalam satu kalimat:**
> ORDINEX adalah aplikasi kebiasaan pribadi yang tinggal di Cloudflare, dikunci untuk satu orang, bisa dipasang di HP tanpa Play Store, dan bisa mengirim pengingat yang tombolnya langsung tercatat, gratis dan tanpa server yang perlu dirawat.

---

## B. Kalau ditanya orang

Jawaban singkat yang bisa langsung dipakai.

**"Itu aplikasi apa?"**
Aplikasi kebiasaan dan pengingat harian buatan sendiri, khusus untuk aku pakai sendiri. Isinya rutinitas harian, catatan singkat tiap malam, dan notifikasi pengingat.

**"Bedanya sama aplikasi habit yang sudah ada?"**
Tidak ada sistem rekor beruntun yang bikin stres kalau bolos sehari. Kalau lagi sakit atau sibuk, tinggal nyalakan mode libur, dan hari itu tidak dihitung. Semua pengaturannya (jam, rutinitas, jadwal) bisa diubah sendiri tanpa harus mengubah aplikasinya.

**"Datanya disimpan di mana?"**
Di database milik akunku sendiri di Cloudflare, perusahaan infrastruktur internet besar. Bukan di server pihak ketiga yang menjual data, dan bukan di aplikasi orang lain.

**"Aman nggak?"**
Pintu masuknya dijaga: hanya emailku yang bisa login, lewat kode yang dikirim ke email. Di dalam aplikasinya ada pemeriksaan kedua, jadi kalau penjaga pintu salah setel pun, datanya tetap tidak bisa diambil. Isi notifikasinya juga disegel, sehingga Google yang mengantarnya pun tidak bisa membaca.

**"Bayar berapa?"**
Gratis. Untuk pemakaian satu orang, semua layanan yang dipakai masih jauh di bawah batas paket gratis Cloudflare.

**"Kenapa nggak ada di Play Store?"**
Karena bentuknya aplikasi web yang bisa dipasang langsung dari browser (namanya PWA). Tidak perlu mendaftar ke Play Store, dan setiap pembaruan langsung aktif tanpa harus update dari toko aplikasi.

**"Kok notifikasinya bisa muncul padahal aplikasinya ditutup?"**
HP Android punya layanan pengantar notifikasi resmi dari Google. Aplikasiku menitipkan pesan tersegel ke layanan itu, dan layanan itu yang mengantarnya ke HP. Di HP ada bagian kecil dari aplikasi yang tetap siaga untuk menerima dan menampilkannya.

**"Kalau internet mati?"**
Aplikasinya tetap bisa dibuka karena tampilannya tersimpan di HP. Tapi menyimpan catatan baru dan menerima notifikasi butuh internet.

**"Orang lain bisa pakai?"**
Bisa, tapi tidak dengan masuk ke punyaku. Setiap orang memasang salinannya sendiri di akun Cloudflare masing-masing, jadi datanya juga terpisah.

**"Kamu bikin sendiri?"**
Rancangannya dariku: apa yang harus dilakukan aplikasi ini dan aturan-aturannya. Kodenya ditulis dengan bantuan AI. Aku yang memasangnya ke internet, mengujinya di HP, dan mempelajari cara kerjanya.

---

## 1. Apa yang sudah jadi

Hari ini kita menyelesaikan **S1 · Push spike**. "Spike" artinya percobaan kecil untuk membuktikan bagian yang paling berisiko **sebelum** membangun fitur lain.

Bagian paling berisiko di ORDINEX adalah **notifikasi push yang punya tombol**: HP harus bisa menerima pengingat walaupun aplikasinya tertutup, dan tombol "Full" di notifikasi harus bisa mencatat ke database tanpa membuka aplikasi. Kalau bagian ini tidak bisa, seluruh rencana ORDINEX harus diubah. Karena itu bagian ini dibuktikan duluan.

Yang sekarang berjalan di internet:

- Alamat `https://ordinex.tamilarsen88.workers.dev`, dikunci sehingga hanya emailmu yang bisa masuk.
- Aplikasi bisa di-install di HP seperti aplikasi biasa (PWA).
- Tombol **Enable notifications** mendaftarkan HP-mu untuk menerima push.
- Tombol **Send test** mengirim notifikasi ke HP-mu.
- Tombol **Full** di notifikasi mencatat ke database, dan catatannya muncul di daftar "Recorded taps".

Layar yang kamu lihat sekarang masih layar percobaan. Layar ORDINEX yang sebenarnya (Today, Evening check-in, Routines, Settings) dibangun di S3.

---

## 2. Kenapa hari ini terasa ribet

Jujur saja: hari ini memang hari paling ribet di seluruh proyek. Ada tiga alasan.

**a. Semua pemasangan awal terjadi sekaligus.** Membuat database, membuat kunci, memasang kunci login, deploy pertama: semua ini **sekali seumur proyek**. Mulai sekarang, pekerjaan rutinmu cuma `npm run deploy` dan `git push` (lihat [bagian 13](#13-workflow-sehari-hari-mulai-sekarang)).

**b. Push notification memang butuh banyak pihak.** Satu notifikasi melibatkan 5 pihak: HP-mu, Chrome, Google (layanan push), server kita, dan database. Semua harus saling percaya, jadi butuh kunci dan izin di beberapa tempat. Ini bukan karena pilihan kita aneh; begitulah cara kerja push di semua aplikasi web.

**c. Kita memilih "nol biaya dan nol server yang dirawat".** Pilihan ini membuat pemasangan awal sedikit lebih panjang (Cloudflare Access, secret), tapi setelahnya tidak ada server yang perlu di-update, di-restart, atau dibayar.

Juga ada beberapa langkah yang jadi panjang karena kesalahan kecil yang wajar (wrangler menambah binding kedua, nama secret tertukar dengan nilainya, kunci tertempel bersama labelnya). Semuanya sudah diperbaiki, dan sebagian sudah dicegah di kode supaya tidak terulang (lihat [bagian 15](#15-pelajaran-dari-error-hari-ini)).

---

## 3. Gambaran besar dengan analogi

Bayangkan ORDINEX sebagai **kantor pribadi** yang menyimpan catatan harianmu.

| Bagian | Analogi | Nama teknisnya |
| --- | --- | --- |
| Satpam di pintu depan, hanya kamu yang boleh masuk | Satpam | **Cloudflare Access** |
| Ruang depan berisi brosur dan formulir (tampilan aplikasi) | Ruang depan | **File statis**: HTML, JavaScript, CSS dari React |
| Petugas di loket yang memproses permintaanmu | Petugas loket | **Worker** (kode di `src/worker/`) yang menjalankan **API** (`/api/...`) |
| Lemari arsip tempat semua catatan disimpan | Lemari arsip | **D1** (database) |
| Kurir yang mengantar surat ke HP-mu | Kurir | **Push service** (Google FCM untuk Chrome di Android) |
| Asisten yang tinggal di HP-mu, tetap siaga walau aplikasi tertutup | Asisten di HP | **Service worker** (`src/web/sw.ts`) |

Alurnya:

```text
HP-mu ──► Satpam (Access) ──► Kantor (Worker) ──► Lemari arsip (D1)
                                   │
                                   └──► Kurir (Google FCM) ──► Asisten di HP (service worker) ──► Notifikasi
```

Semua ini (satpam, ruang depan, petugas, lemari arsip) disewa dari **satu perusahaan**, yaitu Cloudflare, dengan **satu kali deploy**.

---

## 4. Kenapa Cloudflare

### Kebutuhan ORDINEX

Dari SPEC, ORDINEX butuh:

1. Menyajikan aplikasi web ke HP.
2. API untuk menyimpan dan membaca data.
3. Database.
4. **Jam alarm** yang jalan tiap 5 menit untuk mengirim pengingat (dibangun di S4), walaupun kamu tidak membuka aplikasi.
5. Login, tapi **hanya untuk satu orang**: kamu.
6. Murah. Idealnya gratis selamanya untuk satu orang.
7. Gampang di-deploy ulang oleh orang lain (ORDINEX dirancang supaya tiap orang bisa memasang salinannya sendiri).

### Pilihan yang ada

| Pilihan | Kelebihan | Masalah untuk ORDINEX |
| --- | --- | --- |
| **VPS** (server sewaan, misalnya DigitalOcean) | Bebas melakukan apa saja | Bayar tiap bulan; kamu harus merawat server: update, keamanan, restart kalau mati. |
| **Vercel / Netlify** | Deploy frontend sangat mudah | Database dan cron terpisah (layanan lain, akun lain); login harus dibuat sendiri. |
| **Firebase** | Ada push, database, login | Terkunci di Google; model datanya (NoSQL) kurang cocok untuk statistik harian; aturan aksesnya rumit. |
| **Cloudflare Workers** | Semua kebutuhan 1–7 ada di satu tempat, gratis | Butuh belajar Wrangler, dan pemasangan awalnya agak panjang (hari ini). |

### Yang Cloudflare berikan, dicocokkan dengan kebutuhan

| Kebutuhan | Fitur Cloudflare |
| --- | --- |
| 1. Menyajikan aplikasi | **Workers Static Assets** |
| 2. API | **Workers**: kode kita jalan per permintaan |
| 3. Database | **D1**: SQLite di Cloudflare |
| 4. Jam alarm tiap 5 menit | **Cron Triggers** (S4) |
| 5. Login satu orang | **Cloudflare Access**: login tanpa menulis kode login sendiri |
| 6. Gratis | Semua fitur di atas punya paket gratis yang jauh di atas kebutuhan satu orang |
| 7. Mudah dipasang ulang | Satu file config (`wrangler.jsonc`) + satu perintah deploy |

### "Serverless" itu apa?

Server tradisional (misalnya Express di VPS) adalah program yang **menyala 24 jam** dan menunggu permintaan. Worker **tidak menyala terus**: Cloudflare baru menjalankan kode kita ketika ada permintaan masuk, di data center terdekat dengan pengguna, lalu selesai dalam hitungan milidetik. Akibatnya:

- Tidak ada server untuk dirawat atau di-restart.
- Kalau tidak ada yang memakai, tidak ada yang berjalan, dan tidak ada biaya.
- Tapi tidak ada "memori yang bertahan" antar permintaan. Semua yang harus diingat disimpan di D1.

---

## 5. Apa yang kita lakukan di Cloudflare tadi, satu per satu

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

| # | Yang kamu lakukan | Apa yang terjadi | Kenapa perlu | Diulang? |
| --- | --- | --- | --- | --- |
| 1 | `npx wrangler login` (sebelumnya) | Wrangler di laptopmu diberi izin mengatur akun Cloudflare-mu | Supaya perintah dari laptop bisa membuat database, deploy, dll. | Tidak |
| 2 | `npx wrangler d1 create ordinex` | Cloudflare membuat database kosong bernama `ordinex` dan memberi ID-nya | Butuh lemari arsip | Tidak |
| 3 | Mengisi `database_id` di `wrangler.jsonc` | Worker tahu database mana yang dipakai | Satu akun bisa punya banyak database | Tidak |
| 4 | `npm run db:migrate:remote` | Membuat **tabel** di database (`push_subscriptions`, `spike_actions`) dari file SQL di `src/worker/db/migrations/` | Database kosong belum punya struktur | **Ya**, setiap ada migrasi baru (S2 dst.) |
| 5 | `npm run deploy` | Kode dibangun lalu diunggah ke Cloudflare; aplikasi hidup di `ordinex.tamilarsen88.workers.dev` | Supaya bisa diakses dari HP | **Ya**, setiap ada perubahan kode |
| 6 | `npm run vapid:generate` + `wrangler secret put VAPID_…` (×3) | Membuat pasangan kunci untuk push dan menyimpannya diam-diam di Cloudflare | Google hanya meneruskan push yang ditandatangani (lihat [bagian 7](#7-push-notification-dan-vapid-dijelaskan-pelan-pelan)) | Tidak |
| 7 | Zero Trust: pilih paket Free, buat nama tim `arsen-ordinex` | Mengaktifkan layanan login Cloudflare | Syarat memakai Access | Tidak |
| 8 | Access app #1, policy **Allow** (emailmu) | Semua orang yang membuka alamat itu harus login dengan kode email; hanya emailmu yang diterima | Data pribadimu tidak boleh terbuka untuk umum | Tidak |
| 9 | Access app #2, policy **Bypass** untuk `manifest.webmanifest`, `icons/*`, `sw.js` | Tiga file itu boleh diambil tanpa login | Saat meng-install aplikasi, Chrome mengambil file-file ini **tanpa** cookie login; kalau dikunci, install gagal. Isinya juga tidak rahasia. | Tidak |
| 10 | `wrangler secret put ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` | Worker tahu cara memeriksa "tiket login" dari Access | Lapisan pengaman kedua (lihat di bawah) | Tidak |

### Kenapa ada dua lapis pengaman (Access + pemeriksaan di Worker)?

- **Lapis 1, Access:** satpam di pintu. Orang yang belum login tidak bisa lewat sama sekali.
- **Lapis 2, Worker:** setiap kali Access mengizinkan seseorang lewat, ia menempelkan **tiket bertanda tangan** (`Cf-Access-Jwt-Assertion`) ke permintaan itu. Worker memeriksa tiket ini di setiap `/api/...` (`src/worker/access.ts`).

Kenapa perlu lapis 2? Kalau suatu hari setting Access salah (misalnya hostname dobel seperti yang terjadi tadi), lapis 1 jebol tanpa kamu sadari. Lapis 2 tetap menolak, karena tanpa tiket sah API menjawab **401 (ditolak)**. Prinsipnya disebut **fail closed**: kalau ragu, tolak.

Itu juga sebabnya sebelum `ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` diisi, API selalu 401. Worker belum tahu cara memeriksa tiket, jadi semuanya ia tolak.

---

## 6. Wrangler, deploy, dan secret

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

### Wrangler

**Wrangler** adalah alat baris perintah (CLI) resmi dari Cloudflare. Bisa dibilang ia "remote control" untuk akun Cloudflare-mu dari terminal:

| Perintah | Fungsi |
| --- | --- |
| `wrangler login` | Menghubungkan laptop ke akunmu |
| `wrangler d1 create` | Membuat database |
| `wrangler d1 migrations apply` | Membuat atau mengubah tabel |
| `wrangler d1 execute` | Menjalankan SQL langsung (misalnya `select * from spike_actions`) |
| `wrangler secret put / list / delete` | Mengatur secret |
| `wrangler deploy` | Mengunggah aplikasi |
| `wrangler types` | Membuat file tipe TypeScript dari config |

Kenapa ditulis `npx wrangler`? `npx` menjalankan Wrangler yang terpasang **di dalam proyek** (`node_modules`), bukan yang global. Hasilnya, semua orang yang memakai proyek ini memakai versi Wrangler yang sama.

### Apa yang terjadi saat `npm run deploy`

`npm run deploy` = `npm run build && wrangler deploy`. Dua tahap:

**Tahap 1, build (`vite build`).** Mengubah kode yang kita tulis menjadi file siap pakai:

```text
src/web/   (React, TypeScript)  ──► dist/client/   index.html, assets/*.js, *.css, sw.js, manifest, ikon
src/worker/ (TypeScript)        ──► dist/ordinex/  index.js (kode Worker dalam satu file) + wrangler.json
```

Kenapa perlu di-build? Browser tidak bisa menjalankan TypeScript atau JSX secara langsung, dan ratusan file kecil lebih lambat daripada beberapa file yang sudah digabung dan dikecilkan.

**Tahap 2, `wrangler deploy`.** Mengunggah `dist/client/` sebagai file statis dan `dist/ordinex/index.js` sebagai Worker, lalu mengaktifkan versi baru. Dalam beberapa detik versi baru sudah hidup di seluruh dunia.

Arti beberapa pesan di output deploy:
- `No updated asset files to upload`: file tampilan tidak berubah, jadi tidak diunggah ulang (hemat).
- `Using secrets defined in .dev.vars`: hanya untuk menjalankan di laptop. Isi `.dev.vars` **tidak** ikut ke Cloudflare.
- `Current Version ID`: nomor versi. Cloudflare menyimpan versi lama, jadi bisa di-rollback.

### Secret

**Secret** adalah nilai rahasia (kunci, token) yang dibutuhkan kode tapi **tidak boleh ada di GitHub**. Repo ini nantinya publik; kalau kunci ada di kode, siapa pun bisa memalsukan notifikasimu.

- Di Cloudflare: disimpan dengan `wrangler secret put NAMA`. Nilainya diketik di prompt, tersimpan terenkripsi, dan tidak bisa dibaca lagi (bahkan `secret list` hanya menampilkan nama).
- Di laptop: disimpan di file `.dev.vars`. File ini diabaikan Git (`.gitignore`), jadi tidak pernah ter-push.
- `.dev.vars.example` adalah contoh berisi nama-namanya saja, tanpa nilai, untuk orang lain yang mau memasang ORDINEX.

Lima secret ORDINEX:

| Secret | Isinya | Dipakai untuk |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY` | Kunci publik push (teks ±87 karakter, diawali `B`) | Diberikan ke browser saat mendaftar push |
| `VAPID_PRIVATE_KEY` | Kunci privat push (JSON `{"kty":…}`) | Menandatangani setiap push. **Paling rahasia.** |
| `VAPID_SUBJECT` | `mailto:emailmu` | Kontak yang bisa dihubungi Google kalau ada masalah |
| `ACCESS_TEAM_DOMAIN` | `arsen-ordinex.cloudflareaccess.com` | Tempat Worker mengambil kunci untuk memeriksa tiket login |
| `ACCESS_AUD` | ID aplikasi Access (64 karakter) | Memastikan tiket itu memang untuk aplikasi ORDINEX, bukan aplikasi lain |

> `ACCESS_TEAM_DOMAIN` dan `ACCESS_AUD` sebenarnya tidak rahasia. Keduanya disimpan sebagai secret supaya repo tetap generik: orang lain cukup mengisi miliknya sendiri, tanpa mengubah kode.

---

## 7. Push notification dan VAPID, dijelaskan pelan-pelan

### Masalahnya

Server kita tidak bisa langsung "menelepon" HP-mu. HP tidak punya alamat tetap di internet, dan baterai akan habis kalau setiap aplikasi membuka koneksi sendiri. Solusinya: setiap browser punya **satu kurir resmi**. Untuk Chrome, kurirnya **Google FCM**. Server mengirim surat ke kurir, lalu kurir mengantarnya ke HP.

### Langkah 1: mendaftar (tombol "Enable notifications")

1. Browser meminta izin notifikasi kepadamu.
2. Browser meminta ke Google: "buatkan alamat pengiriman untuk aplikasi ini."
3. Google memberi **subscription**, yang isinya:
   - `endpoint`: alamat kotak surat di Google, misalnya `https://fcm.googleapis.com/fcm/send/fyBW…`
   - `p256dh`: **gembok terbuka** milik browser. Siapa pun bisa mengunci kotak dengan gembok ini, tapi hanya browser yang punya kuncinya.
   - `auth`: kode rahasia kecil tambahan.
4. Aplikasi mengirim subscription ini ke server kita (`POST /api/push/subscriptions`), dan server menyimpannya di tabel `push_subscriptions`.

### Langkah 2: mengirim (tombol "Send test")

1. Server menulis pesannya: judul, isi, tombol Full/Minimum.
2. Server **mengunci pesan itu dengan gembok browser** (`p256dh` + `auth`). Ini enkripsi **`aes128gcm`** (standar RFC 8291). Artinya Google pun **tidak bisa membaca** isi notifikasimu. Kodenya ada di `src/worker/push/encrypt.ts`.
3. Server **menandatangani amplopnya** dengan kunci privat VAPID. Ini **VAPID** (standar RFC 8292), kodenya di `src/worker/push/vapid.ts`.
4. Server mengirim amplop itu ke `endpoint` milik Google.
5. Google memeriksa tanda tangan: apakah cocok dengan kunci publik yang dipakai saat mendaftar? Kalau cocok, pesan diantar ke HP.
6. Di HP, service worker bangun, membuka gembok dengan kuncinya, lalu menampilkan notifikasi.

### Jadi VAPID itu apa?

**VAPID = bukti identitas pengirim.** Saat mendaftar, browser memberi tahu Google: "aplikasi ini memakai kunci publik X." Setelah itu Google hanya meneruskan pesan yang ditandatangani dengan **pasangan** kunci X, yaitu kunci privat yang hanya ada di secret Worker-mu. Tanpa VAPID, siapa pun yang tahu alamat `endpoint` bisa mengirim spam ke HP-mu.

Itu sebabnya:
- Kunci publik dan privat **harus dari hasil generate yang sama**. Keduanya sepasang.
- Kalau kunci publik di server rusak, browser menolak mendaftar. Itulah error "applicationServerKey is not valid" yang kamu alami tadi.
- Kalau suatu hari pasangan kunci diganti, semua HP harus mendaftar ulang.

### Kenapa enkripsinya kita tulis sendiri?

Library populer `web-push` tidak bisa jalan di Cloudflare Workers, karena ia butuh fitur khusus Node.js. Library alternatif yang dicoba, `@pushforge/builder`, ternyata memakai **format enkripsi lama** (`aesgcm`), padahal dokumentasinya mengklaim format baru. **Tes otomatis kita yang menangkapnya.** SPEC sudah menyiapkan rencana cadangan untuk kasus ini, jadi kita menulis sendiri sekitar 100 baris kode dan membuktikannya dengan **contoh resmi dari dokumen standar RFC 8291**: hasilnya sama persis sampai byte terakhir. Lalu terbukti lagi di HP-mu.

### Langkah 3: tap "Full"

1. Kamu tap **Full** di notifikasi.
2. Service worker (`src/web/sw.ts`) bangun dan mengirim `POST /api/spike/actions {action: "full"}`, ikut membawa cookie login Access-mu.
3. Access memeriksa cookie, lalu meneruskan permintaan dengan tiket. Worker memeriksa tiket lalu menyimpan baris ke D1.
4. Service worker menampilkan "Saved: Full". Kalau gagal (misalnya sesi login habis), ia menampilkan "Couldn't save — open ORDINEX". Kita sengaja **tidak** menampilkan "Saved" palsu.

---

## 8. Semua teknologi yang dipakai dan masalah yang diatasinya

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

### Bagian yang jalan di HP / browser

| Teknologi | Masalah yang diatasi | Di mana |
| --- | --- | --- |
| **React** | Membuat tampilan dari komponen yang bisa dipakai ulang; tampilan otomatis ter-update saat data berubah | `src/web/` |
| **TypeScript** | JavaScript plus "tipe": salah ketik nama atau salah bentuk data ketahuan **sebelum** dijalankan | Semua file `.ts`/`.tsx` |
| **Tailwind CSS** | Menulis gaya langsung di elemen (`className="rounded-lg p-4"`), tanpa file CSS terpisah yang membengkak | `className` di komponen |
| **Vite** | Server pengembangan yang cepat (perubahan langsung terlihat) dan builder untuk produksi | `vite.config.ts` |
| **PWA** (Progressive Web App) | Aplikasi web bisa di-install di HP, punya ikon, bisa dibuka offline, dan bisa menerima push | `manifest.webmanifest`, `sw.ts` |
| **vite-plugin-pwa** | Membuat file manifest dan service worker secara otomatis saat build | `vite.config.ts` |
| **Service worker** | Skrip yang tetap hidup di HP walau aplikasi tertutup; menerima push dan menangani tombol notifikasi | `src/web/sw.ts` |
| **Workbox** | Menyimpan file aplikasi di HP supaya terbuka cepat dan bisa offline | Dipakai di `sw.ts` |

Nanti (sudah diputuskan di SPEC): **TanStack Query** (S3, supaya tap terasa instan), **Recharts** (S4, grafik), **Motion** (S5, animasi saat "hadiah").

### Bagian yang jalan di Cloudflare

| Teknologi | Masalah yang diatasi | Di mana |
| --- | --- | --- |
| **Cloudflare Workers** | Menjalankan kode server tanpa server sendiri | `src/worker/` |
| **Hono** | Mengatur "alamat ini dijawab oleh fungsi ini" (routing), mirip Express tapi kecil dan dibuat untuk Workers | `src/worker/index.ts`, `routes/` |
| **Zod** | Memeriksa data yang masuk: kalau bentuknya salah, tolak dengan 400 sebelum menyentuh database | `src/shared/push.ts`, routes |
| **D1** | Database SQL (SQLite) | Binding `DB` di `wrangler.jsonc` |
| **Drizzle ORM** | Menulis query database dengan TypeScript (bertipe, minim salah ketik) dan membuat file migrasi SQL otomatis | `src/worker/db/` |
| **jose** | Memeriksa tiket login Access (JWT) dan menandatangani VAPID (JWT) | `access.ts`, `push/vapid.ts` |
| **WebCrypto** | Fungsi kriptografi bawaan runtime; dipakai untuk enkripsi push | `push/encrypt.ts` |
| **Cloudflare Access** | Login tanpa menulis kode login | Dashboard Zero Trust |

### Alat bantu pengembangan

| Alat | Masalah yang diatasi |
| --- | --- |
| **Node.js + npm** | Menjalankan alat-alat di laptop dan memasang library (`node_modules/`) |
| **Wrangler** | Remote control Cloudflare dari terminal |
| **@cloudflare/vite-plugin** | Satu perintah (`npm run dev`) menjalankan tampilan dan API bersamaan di laptop, persis seperti di Cloudflare |
| **Vitest + @cloudflare/vitest-plugin** | Tes otomatis yang dijalankan **di dalam runtime Cloudflare yang asli**, lengkap dengan database lokal |
| **ESLint** | Memeriksa pola kode yang sering menimbulkan bug |
| **drizzle-kit** | Membandingkan `schema.ts` dengan migrasi terakhir, lalu menulis file SQL migrasi baru |
| **Git + GitHub** | Riwayat perubahan dan cadangan kode |

---

## 9. Semua script npm

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

Script adalah "perintah pendek" yang didefinisikan di `package.json`. `npm run X` menjalankan perintah panjang di belakangnya.

| Perintah | Sebenarnya menjalankan | Fungsinya | Kapan kamu memakainya |
| --- | --- | --- | --- |
| `npm install` | — | Memasang semua library ke `node_modules/` sesuai `package-lock.json` | Sekali setelah clone, atau setelah library berubah |
| `npm run dev` | `vite` | Menjalankan aplikasi di laptop (`http://localhost:5173`) dengan database lokal; perubahan kode langsung terlihat | Saat mengembangkan atau mencoba sesuatu |
| `npm test` | `vitest run` | Menjalankan semua tes otomatis | Sebelum deploy |
| `npm run typecheck` | `tsc -b` | Memeriksa tipe TypeScript di seluruh proyek | Sebelum deploy |
| `npm run lint` | `eslint .` | Memeriksa gaya dan pola bug | Sebelum deploy |
| `npm run build` | `vite build` | Membangun versi produksi ke `dist/` | Jarang langsung; dipanggil oleh `deploy` |
| `npm run preview` | `vite preview` | Menjalankan hasil build di laptop | Untuk memeriksa hasil build |
| `npm run deploy` | `npm run build && wrangler deploy` | Build lalu unggah ke Cloudflare | **Setiap ada perubahan yang mau dipakai di HP** |
| `npm run db:generate` | `drizzle-kit generate` | Membuat file migrasi SQL baru dari perubahan `schema.ts` | Biasanya aku yang menjalankan saat mengubah tabel |
| `npm run db:migrate:local` | `wrangler d1 migrations apply ordinex --local` | Menerapkan migrasi ke database **di laptop** | Setelah ada migrasi baru |
| `npm run db:migrate:remote` | `wrangler d1 migrations apply ordinex --remote` | Menerapkan migrasi ke database **di Cloudflare** | Setelah ada migrasi baru, **sebelum** `deploy` |
| `npm run vapid:generate` | `node scripts/generate-vapid.ts` | Membuat pasangan kunci VAPID baru | Hampir tidak pernah lagi |
| `npm run cf-typegen` | `wrangler types …` | Memperbarui file tipe dari `wrangler.jsonc` | Aku yang menjalankan saat config berubah |

---

## 10. Struktur folder dan kenapa filenya banyak

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

### Kenapa banyak file?

1. **Kode jalan di 3 tempat berbeda**, dan masing-masing punya aturan sendiri:
   - **Browser** (halaman aplikasi): punya `window`, `document`, tombol.
   - **Service worker** (asisten di HP): tidak punya `window`, tapi punya event `push`.
   - **Worker** (server Cloudflare): tidak punya keduanya, tapi punya `env.DB`.

   Karena itu ada folder `src/web/`, file `src/web/sw.ts`, dan folder `src/worker/`. Kode yang dipakai bersama (misalnya bentuk data notifikasi) ditaruh di `src/shared/` supaya cukup ditulis sekali.
2. **Satu file = satu tugas.** Misalnya `encrypt.ts` hanya mengenkripsi dan `vapid.ts` hanya menandatangani. File kecil lebih mudah dibaca, dites, dan diganti. Kalau enkripsinya bermasalah, kita tahu harus membuka file mana.
3. **Setiap alat butuh file config sendiri.** Vite, Vitest, Wrangler, TypeScript, ESLint, dan Drizzle masing-masing membaca satu file config. Itu konvensi masing-masing alat, bukan pilihan kita.
4. **Tes punya file sendiri.** Setiap bagian penting punya file tes di `tests/`.

### Peta lengkap

```text
ORDINEX/
│
├── docs/                         ── DOKUMENTASI
│   ├── PANDUAN.md                   dokumen ini
│   ├── SPEC.md                      apa yang harus dilakukan ORDINEX (sumber kebenaran)
│   ├── ARCHITECTURE.md              ringkasan teknis (Inggris)
│   ├── SESSIONS.md                  log per sesi (Inggris)
│   ├── DECISIONS.md                 perubahan spec beserta alasan
│   ├── CONCEPTS.md                  catatan konsep untukmu
│   └── superpowers/plans/           rencana kerja per sesi
│
├── src/                          ── KODE APLIKASI
│   │
│   ├── worker/                   ── JALAN DI CLOUDFLARE (server)
│   │   ├── index.ts                 pintu masuk: membuat aplikasi Hono, memasang satpam lapis 2, mendaftarkan semua rute
│   │   ├── access.ts                satpam lapis 2: memeriksa tiket login Access di setiap /api/*
│   │   ├── env.ts                   daftar nama secret dan binding (supaya TypeScript tahu env.DB, env.VAPID_… itu ada)
│   │   ├── deps.ts                  "fetch" yang bisa diganti saat tes (supaya tes tidak benar-benar mengirim ke Google)
│   │   ├── worker-configuration.d.ts   file tipe buatan wrangler (otomatis, jangan diedit)
│   │   ├── routes/                  ── LOKET-LOKET API
│   │   │   ├── push.ts                 /api/push/…: daftar/hapus HP, kunci publik, kirim tes
│   │   │   └── spike.ts                /api/spike/actions: mencatat tap Full/Minimum (khusus S1, dihapus di S2)
│   │   ├── push/                    ── MESIN PUSH
│   │   │   ├── encrypt.ts              mengunci pesan dengan gembok browser (RFC 8291)
│   │   │   ├── vapid.ts                menandatangani amplop (RFC 8292) + memeriksa kunci publik
│   │   │   └── send.ts                 menggabungkan keduanya lalu mengirim ke Google
│   │   └── db/                      ── DATABASE
│   │       ├── schema.ts               bentuk tabel, ditulis dalam TypeScript
│   │       ├── client.ts               membuka koneksi Drizzle ke D1
│   │       └── migrations/             file SQL yang benar-benar membuat tabel
│   │           ├── 0000_s1_push_spike.sql
│   │           └── meta/               catatan internal drizzle-kit (otomatis)
│   │
│   ├── web/                      ── JALAN DI HP / BROWSER
│   │   ├── main.tsx                 pintu masuk React: menempelkan aplikasi ke halaman
│   │   ├── App.tsx                  komponen paling atas (sekarang hanya menampilkan layar Spike)
│   │   ├── index.css                memuat Tailwind
│   │   ├── pages/Spike.tsx          layar percobaan S1 (tombol Enable, Send test, daftar tap)
│   │   ├── lib/push.ts              fungsi-fungsi push di sisi browser: daftar, hapus, daftar ulang, kirim tes
│   │   ├── sw.ts                    service worker: menerima push, menampilkan notifikasi, menangani tombol
│   │   └── sw-actions.ts            logika "tap tombol → panggil API → Saved / Couldn't save" (dipisah supaya bisa dites)
│   │
│   └── shared/                   ── DIPAKAI KEDUA SISI
│       ├── push.ts                  bentuk data notifikasi & subscription (Zod)
│       ├── base64url.ts             mengubah byte ↔ teks (format yang dipakai push)
│       ├── ulid.ts                  pembuat ID unik yang urut berdasarkan waktu
│       └── vapid-keys.ts            pembuat pasangan kunci VAPID
│
├── tests/                        ── TES OTOMATIS (lihat bagian 12)
│   ├── *.test.ts                    satu file per bagian
│   ├── helpers/push-keys.ts         pembuat kunci palsu untuk tes
│   ├── apply-migrations.ts          membuat tabel di database tes sebelum tes jalan
│   └── env.d.ts                     tipe untuk lingkungan tes
│
├── scripts/generate-vapid.ts     ── skrip untuk `npm run vapid:generate`
├── public/icons/                 ── ikon aplikasi (192px, 512px, maskable)
├── index.html                    ── halaman HTML tunggal; React mengisi <div id="root">
│
├── package.json                  ── daftar library + script npm
├── package-lock.json             ── versi persis setiap library (otomatis; menjamin semua orang memasang versi yang sama)
├── wrangler.jsonc                ── config Cloudflare: nama Worker, database, aturan file statis
├── vite.config.ts                ── config build: React, Tailwind, Cloudflare, PWA (manifest)
├── vitest.config.ts              ── config tes: memakai runtime Cloudflare, menyiapkan database tes
├── drizzle.config.ts             ── config drizzle-kit: di mana schema dan migrasi berada
├── eslint.config.js              ── aturan lint
├── tsconfig.json                 ── TypeScript: menunjuk ke 4 config di bawah
├── tsconfig.base.json               aturan bersama (strict, dll.)
├── tsconfig.web.json                untuk kode browser (kenal window, document)
├── tsconfig.sw.json                 untuk service worker (kenal event push)
├── tsconfig.worker.json             untuk Worker + tes (kenal env.DB, runtime Cloudflare)
├── tsconfig.node.json               untuk file config & skrip (kenal Node.js)
│
├── .dev.vars.example             ── contoh nama secret untuk dev lokal (tanpa nilai)
├── .env.typegen                  ── file kosong; mencegah `cf-typegen` membaca secret lokal
├── .gitignore                    ── file yang tidak boleh masuk Git (.dev.vars, node_modules, dist, …)
├── .gitattributes                ── semua file teks memakai akhir baris LF (Windows & Linux konsisten)
├── .claude/settings.json         ── aturan izin untukku (Claude): apa yang boleh dan tidak boleh kujalankan
├── CLAUDE.md                     ── instruksi proyek untukku
└── README.md                     ── halaman depan repo
```

Folder yang **tidak** ada di Git (dibuat otomatis, boleh dihapus kapan saja):
- `node_modules/`: library hasil `npm install`
- `dist/`: hasil build
- `.wrangler/`: database lokal dan cache Wrangler
- `.superpowers/`: catatan kerja sementaraku
- `.dev.vars`: secret lokal (**jangan** dihapus kalau masih mau `npm run dev`)

### Kenapa tsconfig ada 6?

Ini memang bagian yang paling terlihat berlebihan. Tiga tempat jalan kode (browser, service worker, Worker), ditambah file config Node, masing-masing punya kosakata berbeda. Kalau digabung dalam satu tsconfig, TypeScript akan mengira `window` ada di server, atau `env.DB` ada di browser, dan bug semacam itu baru ketahuan saat aplikasi jalan. Dengan dipisah, kesalahan itu ketahuan saat `npm run typecheck`. `tsconfig.base.json` berisi aturan bersama supaya tidak ditulis berulang, dan `tsconfig.json` hanya menunjuk ke yang lain.

---

## 11. Menelusuri satu tap "Full" dari HP sampai database

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

Ini cara terbaik untuk memahami kodenya: ikuti satu kejadian dari awal sampai akhir.

1. **Kamu tap "Send test"** di `src/web/pages/Spike.tsx` → memanggil `sendTestPush()` di `src/web/lib/push.ts` → `fetch("/api/push/test", { method: "POST" })`.
2. **Cloudflare Access** memeriksa cookie login → OK → meneruskan permintaan dengan header tiket.
3. **Worker** menerima permintaan di `src/worker/index.ts`:
   - `accessMiddleware()` (`access.ts`) memeriksa tiket → sah.
   - Hono mencocokkan `/api/push/test` → fungsi di `routes/push.ts`.
4. **`routes/push.ts`** mengambil semua baris `push_subscriptions` dari D1, lalu untuk setiap HP memanggil `sendPush()`.
5. **`push/send.ts`**:
   - `encryptPayload()` (`encrypt.ts`) mengunci pesan `{title: "ORDINEX test", actions: [full, minimum]}`.
   - `vapidAuthorization()` (`vapid.ts`) membuat tanda tangan.
   - `fetch(endpoint Google, …)`.
6. **Google** menjawab 201 (diterima) → `routes/push.ts` menghitung "sent: 1" dan mencatat `last_ok_at`. Kalau Google menjawab 404/410 (HP sudah tidak terdaftar), baris HP itu dihapus.
7. **Di HP**, Google mengantar pesan → **service worker** (`src/web/sw.ts`) bangun → event `push` → `showNotification()` dengan tombol Full dan Minimum.
8. **Kamu tap "Full"** → event `notificationclick` di `sw.ts` → `recordAction("full")` di `sw-actions.ts` → `fetch("/api/spike/actions", { body: {action: "full"}, credentials: "include" })`.
9. Access dan Worker memeriksa lagi seperti langkah 2–3 → `routes/spike.ts` → `INSERT INTO spike_actions` di D1.
10. `sw-actions.ts` melihat jawaban 201 berisi JSON → `sw.ts` menampilkan notifikasi "Saved: Full".
11. Saat kamu membuka aplikasi, `Spike.tsx` memanggil `GET /api/spike/actions` → daftar "Recorded taps" menampilkan baris itu.

---

## 12. Tes otomatis: apa dan kenapa

> 🔧 **Referensi teknis.** Pembaca awam boleh melewati bagian ini; ringkasannya ada di [bagian A](#a-versi-2-menit-tanpa-istilah-teknis).

**Tes otomatis** adalah kode yang memeriksa kode lain. Contohnya: "kalau tiket login kedaluwarsa, API harus menjawab 401." `npm test` menjalankan semuanya dalam beberapa detik.

### Kenapa repot menulis tes?

- **Menangkap bug sebelum sampai ke HP.** Tes `encrypt.test.ts` yang menangkap bahwa library pushforge memakai format lama. Tanpa tes itu, kita baru tahu setelah deploy, saat notifikasi tidak pernah sampai, tanpa petunjuk kenapa.
- **Berani mengubah kode.** Di S2 banyak kode akan berubah; kalau ada yang rusak, tes langsung merah.
- **Cara kerja kita: tes dulu, baru kode** (TDD). Setiap perilaku dimulai dari tes yang gagal, lalu kode ditulis sampai tes itu lulus. Dengan begitu kita yakin tesnya benar-benar memeriksa sesuatu.

### Daftar tes sekarang (38 tes)

| File | Yang dibuktikan |
| --- | --- |
| `health.test.ts` | API hidup |
| `db.test.ts` | Satu HP = satu baris; ID unik dan urut waktu |
| `access.test.ts` | Tiket palsu, kedaluwarsa, untuk aplikasi lain, atau tidak ada → ditolak; tiket sah → diterima; config kosong → ditolak |
| `encrypt.test.ts` | Enkripsi sama persis dengan contoh resmi RFC 8291 |
| `vapid.test.ts` | Tanda tangan VAPID benar |
| `push.test.ts` | Daftar ulang tidak membuat duplikat; HP mati dihapus; error Google sementara tidak menghapus HP; kunci VAPID yang salah tempel dijelaskan dengan pesan jelas |
| `spike.test.ts` | Tap tercatat; aksi tak dikenal ditolak |
| `sw-actions.test.ts` | "Saved" hanya muncul kalau benar-benar tersimpan |

---

## 13. Workflow sehari-hari mulai sekarang

> 👤 **Untuk owner.** Berisi langkah dan catatan kerja; pembaca lain boleh melewatinya.

Pemasangan awal sudah selesai. Mulai sekarang, setiap sesi kerja polanya begini:

```text
1. Aku menulis kode + tes          (kamu: membaca, bertanya, belajar)
2. Aku menjalankan npm test, typecheck, lint → semua hijau
3. Aku commit di laptop
4. Kamu:  git push
5. Kalau ada migrasi baru:  npm run db:migrate:remote
6. Kamu:  npm run deploy
7. Kamu:  coba di HP
```

Kenapa langkah 4–6 kamu yang menjalankan? Itu aturan proyek kita (CLAUDE.md): aku tidak boleh push ke GitHub atau deploy ke Cloudflare. Semua yang keluar ke internet melewati tanganmu, jadi kamu selalu tahu apa yang sedang hidup.

Yang **tidak** perlu diulang: membuat database, membuat kunci VAPID, setting Access, `wrangler login`.

---

## 14. Hasil tesmu di HP, dijelaskan

| Yang kamu lihat | Artinya | Normal? |
| --- | --- | --- |
| Notifikasi muncul di status bar setelah "Send test" | Seluruh rantai push bekerja: enkripsi, VAPID, Google, service worker | ✅ |
| Tap **Full** → muncul di daftar aplikasi | Tombol notifikasi → API → D1 bekerja. **Ini syarat selesai S1.** | ✅ |
| "Sent 1" | Push terkirim ke **1 perangkat**, yaitu HP-mu. Kalau nanti laptop juga didaftarkan, angkanya jadi 2. | ✅ |
| Test 3× tanpa dijawab, tapi notifikasi hanya ada 1 | Setiap notifikasi tes memakai label yang sama (`tag: "spike"`), jadi yang baru **menggantikan** yang lama. Ini disengaja supaya panel notifikasi tidak penuh. | ✅ |
| Tap **Minimum** → **tidak** muncul di daftar | **Belum diketahui.** Kodenya memakai jalur yang sama dengan Full, jadi seharusnya tercatat. | ❓ Perlu dicek di sesi berikutnya |

Untuk Minimum, langkah pengecekan berikutnya (belum dikerjakan, karena kamu minta berhenti dulu):
1. Saat tap Minimum, notifikasi apa yang muncul setelahnya: "Saved: Minimum", "Couldn't save", atau tidak ada?
2. Jalankan `npx wrangler d1 execute ordinex --remote --command "select * from spike_actions"` dan lihat apakah ada baris `minimum`.

Jawaban keduanya akan menunjukkan apakah masalahnya di tombol, di API, atau di tampilan daftar.

---

## 15. Pelajaran dari error hari ini

> 👤 **Untuk owner.** Berisi langkah dan catatan kerja; pembaca lain boleh melewatinya.

| Error | Penyebab | Pelajaran | Pencegahan yang sudah ditambahkan |
| --- | --- | --- | --- |
| `database 00000000-… could not be found` | Wrangler menawarkan "tambahkan ke config?" lalu membuat binding **kedua**; binding `DB` yang dipakai kode masih berisi ID palsu | Kalau wrangler menawarkan mengubah config, jawab **no**, lalu minta aku yang mengubahnya | Config sudah dibetulkan |
| Hostname Access dobel (`ordinex.….workers.dev.tamilarsen88.workers.dev`) | Alamat lengkap ditulis di kolom subdomain, padahal kolom domain sudah terisi | Kolom subdomain hanya diisi `ordinex` | Lapis pengaman 2 tetap menolak API selama itu |
| Secret bernama `arsen-ordinex.cloudflareaccess.com` | Di `wrangler secret put NAMA`, kata setelah `put` adalah **nama**; **nilai** diketik di prompt. Teks setelah `#` hanyalah catatan. | Perhatikan bentuk `secret put NAMA` → prompt → nilai | — |
| Prompt secret tanpa `****` | Enter ditekan sebelum nilai masuk, jadi nilainya kosong | Pastikan bintang muncul sebelum Enter; di PowerShell tempel dengan klik kanan | Worker menolak (fail closed) kalau nilainya kosong |
| `applicationServerKey is not valid` | Kunci publik tertempel bersama labelnya (`VAPID_PUBLIC_KEY=…`), karena output skrip lama satu baris | Tempel hanya nilainya | Skrip sekarang mencetak nilai saja; server memeriksa kunci dan memberi pesan jelas |

---

## 16. Kamus istilah

| Istilah | Arti singkat |
| --- | --- |
| **API** | "Loket" di server yang menerima permintaan dan menjawab dengan data (JSON). Di ORDINEX, semua yang diawali `/api/`. |
| **Binding** | Sambungan dari Worker ke sumber daya Cloudflare. `DB` adalah binding ke database D1. |
| **Build** | Mengubah kode sumber menjadi file siap pakai di `dist/`. |
| **CLI** | Program yang dipakai lewat terminal (Wrangler, npm, git). |
| **Cron** | Jadwal otomatis ("jalankan tiap 5 menit"). Dipakai di S4. |
| **D1** | Database SQL di Cloudflare. |
| **Deploy** | Mengunggah versi baru aplikasi ke internet. |
| **Endpoint (push)** | Alamat kotak surat di layanan push milik satu browser. |
| **Fail closed** | Kalau ragu atau config tidak lengkap, tolak. Kebalikan dari "fail open". |
| **HTTP 200 / 201 / 302 / 400 / 401 / 404 / 410 / 500** | OK / berhasil dibuat / dialihkan (misalnya ke halaman login) / data salah / tidak berizin / tidak ada / sudah hilang selamanya / error server. |
| **JWT** | Token bertanda tangan digital: siapa pun bisa membacanya, tapi tidak bisa memalsukannya. Dipakai Access (tiket login) dan VAPID. |
| **Migrasi** | File SQL yang mengubah struktur database selangkah demi selangkah, dan tercatat mana yang sudah diterapkan. |
| **Middleware** | Fungsi yang berjalan sebelum setiap rute, misalnya pemeriksaan tiket login. |
| **ORM** | Library untuk menulis query database dengan bahasa pemrograman, bukan SQL mentah (Drizzle). |
| **PWA** | Aplikasi web yang bisa di-install, punya ikon, bekerja offline, dan menerima push. |
| **Push service** | Kurir resmi browser untuk mengantar notifikasi (Google FCM untuk Chrome). |
| **Route / rute** | Pasangan "alamat + metode → fungsi". Contoh: `POST /api/push/test` → kirim tes. |
| **Secret** | Nilai rahasia yang disimpan di Cloudflare atau `.dev.vars`, tidak pernah di Git. |
| **Serverless** | Kode yang dijalankan per permintaan oleh penyedia; tidak ada server milikmu yang menyala terus. |
| **Service worker** | Skrip milik aplikasi yang hidup di browser, terpisah dari halaman; bisa bangun saat ada push. |
| **Spike** | Percobaan kecil untuk membuktikan bagian paling berisiko lebih dulu. |
| **Static assets** | File yang tidak berubah per pengguna: HTML, JS, CSS, gambar. |
| **Subscription (push)** | Paket "alamat + gembok" dari browser yang disimpan server untuk mengirim push. |
| **TDD** | Test-Driven Development: tulis tes yang gagal dulu, baru kodenya. |
| **ULID** | Format ID unik yang bisa diurutkan berdasarkan waktu pembuatan. |
| **VAPID** | Kunci yang membuktikan ke layanan push bahwa pengirimnya memang server kita. |
| **Worker** | Kode server kita yang dijalankan Cloudflare. |
| **Wrangler** | CLI resmi Cloudflare. |
| **Zero Trust** | Nama produk Cloudflare yang berisi Access (login). |

---

## 17. Claude Code: alat yang membangun semua ini

> 👤 **Untuk owner.** Penjelasan tentang alat yang kita pakai untuk bekerja, bukan tentang ORDINEX.

### Claude Code itu apa?

**Claude Code** adalah AI (Claude) yang bekerja **langsung di komputermu** lewat terminal. Bedanya dengan chat AI biasa:

| Chat AI biasa | Claude Code |
| --- | --- |
| Kamu menyalin kode dari chat ke file sendiri | Claude membaca dan menulis file di proyekmu langsung |
| Kamu menjalankan perintah dan menempelkan hasilnya kembali | Claude menjalankan perintah sendiri (`npm test`, `git commit`) dan membaca hasilnya |
| AI menebak apakah kodenya jalan | Claude menjalankan tes, melihat yang gagal, memperbaiki, lalu menjalankan ulang |

Semua aksinya terlihat di layar. Aksi yang berisiko akan **meminta izinmu dulu**, atau sudah diblokir sama sekali oleh aturan proyek.

### Kenapa hasilnya bisa jalan?

Bukan karena AI-nya "pintar menebak". Ada umpan balik yang nyata:

1. **Claude bisa memeriksa hasil kerjanya sendiri.** Tes otomatis, typecheck, dan lint memberi jawaban objektif: lulus atau gagal. Contohnya hari ini: tes menangkap bahwa library pushforge memakai format enkripsi yang salah.
2. **Claude membaca dokumentasi terbaru** lewat Context7 (lihat di bawah), bukan hanya mengandalkan ingatan. Contohnya: paket tes Cloudflare ternyata sudah ganti nama, dan itu ketahuan dari dokumentasi.
3. **Ada rencana tertulis** (`docs/superpowers/plans/…`) dan aturan proyek (`CLAUDE.md`), jadi pekerjaannya terarah.
4. **Kamu tetap memegang kendali** atas semua hal yang keluar ke internet: push dan deploy.

### File-file yang mengatur Claude Code di proyek ini

| File | Isinya | Analogi |
| --- | --- | --- |
| `CLAUDE.md` | Aturan proyek yang dibaca Claude di **setiap** sesi: bahasa, aturan git, stack yang sudah diputuskan, aturan waktu, sesi saat ini | Buku pegangan karyawan |
| `.claude/settings.json` | Daftar izin: perintah yang boleh dijalankan tanpa bertanya (`npm test`, `git status`) dan yang **dilarang** (`git push`, `wrangler deploy`, membaca `.dev.vars`, tool GitHub yang bisa menulis) | Kartu akses gedung |
| `.claude/settings.local.json` | Setting pribadimu untuk proyek ini (tidak masuk Git) | Laci pribadi |
| `~/.claude/settings.json` | Setting global untuk semua proyek: plugin yang aktif, hook | Aturan perusahaan |
| `~/.claude/rules/context7.md` | Aturan global: "selalu cek dokumentasi terbaru lewat Context7" | Memo dari atasan |
| `.mcp.json` | Daftar MCP server khusus proyek ini (GitHub, Playwright) | Daftar alat di meja kerja |

### MCP: memberi Claude "tangan" ke layanan lain

**MCP (Model Context Protocol)** adalah cara standar untuk menyambungkan Claude ke alat atau layanan di luar komputermu. Satu **MCP server** = satu sambungan yang menambah beberapa **tool** baru untuk Claude. Ibaratnya colokan: Claude-nya sama, alatnya bisa diganti-ganti.

| MCP server | Fungsinya | Dipakai hari ini? | Dipasang di |
| --- | --- | --- | --- |
| **context7** | Mengambil dokumentasi **terbaru** dari ribuan library (Cloudflare, Vite, Hono, dll.) | ✅ Ya. Dipakai untuk config Cloudflare Workers, vite-plugin-pwa, vitest-plugin, dan validasi JWT Access. | Global (`~/.claude.json`) |
| **playwright** | Mengendalikan browser Chrome sungguhan: buka halaman, klik tombol, jalankan kode di halaman | ✅ Ya. Dipakai untuk uji end-to-end lokal: langganan FCM asli, kirim push, notifikasi muncul, tap Full disimulasikan. | Proyek (`.mcp.json`) |
| **codebase-memory-mcp** | Membuat "peta" kode (fungsi apa memanggil apa) supaya pencarian di proyek besar lebih cepat; dipasang bersama **hook** yang menambah konteks setiap kali Claude mencari atau membaca file | ⚪ Hampir tidak. Proyek kita masih kecil. | Global |
| **github** | Membaca dan mengelola repo GitHub (issue, PR) lewat Docker | ⚪ Tidak. Tool yang bisa **menulis** (push file, merge, buat branch) sudah kita **blokir** supaya aturan "hanya owner yang push" tidak bisa diakali. | Proyek (`.mcp.json`) |
| **cloudflare** | Membaca dan mengelola akun Cloudflare-mu (login OAuth saat pertama dipakai) | ⚪ Belum. Baru terpasang bersama plugin Cloudflare. | Plugin |
| **claude.ai connectors** (Gmail, Drive, Calendar, Notion, Sheets, Docs, Artifacts) | Sambungan dari akun claude.ai-mu | ⚪ Tidak. Tidak relevan untuk ORDINEX. | Akun claude.ai |

Ketik `/mcp` di Claude Code untuk melihat status semua MCP server.

### Skill: buku resep yang dibuka saat dibutuhkan

**Skill** adalah instruksi siap pakai untuk satu jenis pekerjaan. Contohnya "cara menulis rencana kerja yang baik" atau "cara melakukan TDD". Claude membuka skill saat pekerjaannya cocok, lalu mengikuti langkah-langkahnya. Hasilnya, kualitas kerja lebih konsisten daripada kalau Claude mengandalkan kebiasaan sendiri.

Skill yang **dipakai hari ini**:

| Skill | Dari plugin | Apa yang dilakukannya hari ini |
| --- | --- | --- |
| `writing-plans` | superpowers | Membuat rencana S1: 7 task, file yang terlibat, tes untuk setiap task, dan bagian "Review Focus" (risiko yang harus diwaspadai) |
| `executing-plans` | superpowers | Menjalankan rencana task demi task, dengan **ledger** (catatan progres di `.superpowers/`) supaya tidak ada yang terlewat atau dikerjakan dua kali |
| `test-driven-development` | superpowers | Memaksa urutan: tulis tes → lihat gagal → tulis kode → lihat lulus. Inilah yang menangkap bug pushforge. |

Skill yang **tersedia untuk nanti**:

| Skill | Dari plugin | Kapan berguna |
| --- | --- | --- |
| `frontend-design` | frontend-design | **S3/S5**: desain tampilan yang tidak terlihat generik atau "AI banget" |
| `brainstorming` | superpowers | Saat merancang fitur baru yang belum jelas bentuknya |
| `systematic-debugging` | superpowers | Saat ada bug, misalnya kasus tombol Minimum. Cari penyebab dulu, baru perbaiki. |
| `requesting-code-review` / `/code-review` | superpowers / bawaan | Review kode sebelum merge |
| `workers-best-practices`, `cloudflare`, `web-perf`, dll. | cloudflare | Praktik terbaik Workers/D1 dari Cloudflare sendiri (aktif setelah restart) |
| `claude-security` / `/security-review` | claude-security / bawaan | Memindai kerentanan keamanan di kode |
| `modern-web-guidance` | modern-web-guidance | Praktik web terbaru dari tim Google Chrome (PWA, performa, aksesibilitas) |
| `context7-mcp` | (skill user) | Petunjuk cara memakai Context7 |
| `codebase-memory` | (skill user) | Petunjuk cara memakai codebase-memory-mcp |

Kamu juga bisa memanggil skill secara langsung dengan mengetik `/nama-skill`.

### Plugin dan hook

**Plugin** adalah paket berisi skill, MCP server, dan/atau hook, yang dipasang sekali jalan dari "marketplace". Plugin yang terpasang (semuanya dari marketplace resmi `anthropics/claude-plugins-official`):

| Plugin | Isinya |
| --- | --- |
| **superpowers** | Skill alur kerja: brainstorming, rencana, TDD, debugging, code review |
| **frontend-design** | Skill desain tampilan |
| **security-guidance** | Hook yang memberi peringatan keamanan saat Claude mengedit kode, plus review keamanan otomatis |
| **cloudflare** | Skill Cloudflare + MCP server Cloudflare |
| **claude-security** | Pemindaian kerentanan mendalam (`/claude-security`) |
| **modern-web-guidance** | Skill praktik web modern |

**Hook** adalah perintah yang **berjalan otomatis** saat sesuatu terjadi, misalnya "setiap kali Claude menjalankan Bash" atau "setiap kali sesi dimulai". Hook yang aktif sekarang:
- **codebase-memory-mcp**: menambah konteks setiap kali Claude mencari atau membaca file. Hook ini dibuat supaya tidak pernah memblokir.
- **claude-security**: menampilkan banner dan saran pemindaian.
- **security-guidance**: memeriksa pola berbahaya saat kode diedit.

Ketik `/plugin` untuk melihat dan mengatur plugin.

### Apa saja yang kita pasang atau ubah hari ini

| Yang dilakukan | Kenapa |
| --- | --- |
| Memasang plugin **cloudflare**, **claude-security**, **modern-web-guidance** | Kamu minta skill backend, test, dan keamanan; ketiganya yang relevan dengan stack kita |
| Menambah daftar **deny** di `.claude/settings.json` | Supaya aku tidak bisa push, deploy, mengubah secret, membaca `.dev.vars`, atau menulis ke GitHub lewat MCP |
| Mengunci versi Playwright MCP dan image GitHub MCP di `.mcp.json` | Supaya alat tidak berganti versi diam-diam setiap kali dijalankan |
| Menghapus `install.ps1` dan mengabaikan `.mcp.json` di Git | `install.ps1` adalah installer codebase-memory yang tertinggal; `.mcp.json` adalah setting alat pribadi |

Yang masih perlu kamu lakukan: **restart Claude Code** supaya plugin baru aktif, dan sebaiknya **buat API key Context7 yang baru**, karena key lama sempat tampil di output sesi ini.

### Kenapa pemakaiannya terasa hemat?

Sesi ini berjalan sekitar **2 jam 15 menit** (sekitar pukul 12.15–14.30), termasuk deploy dan tes di HP. Model yang menjalankan sesi ini adalah **Claude Opus 5.5**, bukan Sonnet. Aku **tidak bisa melihat** angka "daily usage"-mu, dan aku juga tidak tahu persis bagaimana batas pemakaian dihitung untuk tiap produk (Claude Code dibandingkan aplikasi desktop atau web). Tapi ada beberapa hal yang memang membuat Claude Code cenderung hemat untuk pekerjaan seperti ini:

1. **Prompt caching.** Setiap kali Claude merespons, seluruh percakapan dikirim ulang. Bagian yang sama dengan sebelumnya diambil dari cache, dan itu jauh lebih murah daripada memproses ulang dari awal. Claude Code memakai cache ini secara konsisten sepanjang sesi.
2. **Konteks yang masuk hanya yang perlu.** Claude membaca file dan output perintah secukupnya. Di chat biasa, kamu sering menempelkan file atau log utuh, dan semuanya ikut diproses di setiap balasan berikutnya.
3. **Tidak memakai subagent.** Subagent adalah "Claude tambahan" yang mulai dari nol dan membaca ulang proyek. Hari ini semua dikerjakan dalam satu sesi, dengan satu review di akhir yang dikerjakan sendiri.
4. **Output panjang tidak ditampilkan penuh.** Hasil tes dan build disimpan ke file, lalu hanya baris penting yang dibaca (misalnya `grep -E 'failed|passed'`).
5. **Hanya membaca bagian yang perlu.** Dari SPEC hanya bagian §3, §4, §6, dan §11 yang dibaca, sesuai instruksi CLAUDE.md.
6. **Rencana dulu, baru kode.** Lebih sedikit coba-coba dan kerja ulang.

Cara melihat pemakaian: ketik `/usage` (atau `/status`) di Claude Code. `/context` menunjukkan seberapa penuh "ingatan" percakapan saat ini, dan `/model` menunjukkan atau mengganti model.

### Perintah Claude Code yang berguna

| Perintah / tombol | Fungsi |
| --- | --- |
| `! perintah` | Menjalankan perintah terminal dari prompt; hasilnya langsung terlihat oleh Claude (misalnya `! npx wrangler secret list`) |
| `Esc` | Menghentikan Claude di tengah pekerjaan |
| `Shift+Tab` | Mengganti mode izin (misalnya mode rencana: Claude hanya merencanakan, tidak mengubah file) |
| `/help` | Daftar semua perintah |
| `/model` | Melihat atau mengganti model |
| `/mcp` | Status MCP server |
| `/plugin` | Mengatur plugin |
| `/clear` | Memulai percakapan baru (ingatan percakapan dihapus; file dan CLAUDE.md tetap) |
| `/compact` | Meringkas percakapan panjang supaya hemat |
| `/context` | Melihat seberapa penuh konteks |
| `/code-review`, `/security-review` | Review kode atau keamanan perubahan saat ini |

**Tip untuk sesi berikutnya:** mulai dengan `/clear`, lalu bilang misalnya "Mulai S2, sesuai SPEC". `CLAUDE.md`, `SESSIONS.md`, dan `DECISIONS.md` sudah menyimpan semua konteks penting, jadi percakapan baru tidak kehilangan apa pun dan lebih hemat daripada melanjutkan percakapan yang sudah sangat panjang.
