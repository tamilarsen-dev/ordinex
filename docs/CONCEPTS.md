# Catatan Konsep

Satu catatan per sesi: konsep → kenapa → di kode kita → satu pertanyaan untukmu.

---

## S1 · Push spike (2026-11-20)

### 1. Worker serverless vs server Express yang hidup terus

**Konsep.** Server Express adalah satu proses yang menyala 24 jam dan menunggu request. Cloudflare Worker bukan proses yang menunggu: kode kita baru dijalankan saat ada request (atau saat cron berbunyi), di data center terdekat dengan pengguna, lalu selesai. Tidak ada variabel global yang bisa diandalkan antar request, dan tidak ada `setInterval`.

**Kenapa.** Gratis untuk pemakaian kecil, tidak ada server yang perlu dirawat, dan satu deploy berisi semuanya: file statis React, API, dan (di S4) cron.

**Di kode kita.**
- `wrangler.jsonc`: `assets.run_worker_first: ["/api/*"]` artinya hanya `/api/*` yang masuk ke Worker; sisanya (HTML, JS, ikon) dilayani langsung sebagai file statis. `not_found_handling: "single-page-application"` mengembalikan `index.html` untuk rute React seperti `/settings`.
- `src/worker/index.ts`: `createApp()` membuat aplikasi Hono. Bentuknya mirip Express (`app.get`, `app.route`), tapi diekspor sebagai objek `fetch` yang dipanggil Cloudflare per request.
- Data tidak disimpan di memori, tapi di D1 (SQLite milik Cloudflare) lewat `env.DB`.

### 2. Web Push: subscription, VAPID, push service

**Konsep.** Server kita tidak bisa langsung "menelepon" HP-mu. Alurnya:
1. Browser meminta izin, lalu membuat **subscription**: sebuah URL `endpoint` milik **push service** (untuk Chrome/Android: Google FCM) plus dua kunci, `p256dh` dan `auth`.
2. Browser mengirim subscription itu ke server kita, dan kita menyimpannya di tabel `push_subscriptions`.
3. Untuk mengirim notifikasi, server **mengenkripsi** pesannya dengan kunci browser (`aes128gcm`, RFC 8291), sehingga Google pun tidak bisa membacanya. Lalu pesan di-POST ke `endpoint`.
4. **VAPID** (RFC 8292) adalah tanda tangan digital (JWT ES256) yang membuktikan ke push service bahwa pengirimnya pemilik kunci yang sama dengan yang dipakai saat subscribe. Kunci publiknya ada di browser, kunci privatnya hanya ada di secret Worker.
5. Push service meneruskan pesan ke HP. Kalau HP sudah uninstall, push service menjawab 404/410, dan kita menghapus barisnya.

**Di kode kita.**
- `src/worker/push/encrypt.ts`: enkripsi RFC 8291. Diuji dengan contoh resmi RFC sampai byte terakhir (`tests/encrypt.test.ts`).
- `src/worker/push/vapid.ts`: header `Authorization: vapid t=<JWT>, k=<kunci publik>`.
- `src/worker/routes/push.ts`: daftar/hapus perangkat dan "Send test". Hasil 404/410 menghapus perangkat.
- Catatan: library `@pushforge/builder` ternyata memakai format lama `aesgcm`. Tes menangkapnya, jadi kita menulis versi sendiri (lihat D3 di `docs/DECISIONS.md`).

### 3. Siklus hidup service worker

**Konsep.** Service worker adalah skrip yang dipasang browser terpisah dari halaman. Ia tetap bisa bangun saat aplikasi tertutup, misalnya ketika ada push masuk atau notifikasi diketuk. Siklusnya: **install** (unduh dan simpan file untuk offline) → **activate** (mengambil alih kontrol) → tidur → dibangunkan oleh event (`push`, `notificationclick`, `fetch`) → tidur lagi. Versi baru menunggu sampai versi lama tidak dipakai, kecuali kita memanggil `skipWaiting()`.

**Di kode kita.**
- `src/web/sw.ts`: `precacheAndRoute` (file app untuk offline), `skipWaiting()` + `clientsClaim()` (versi baru langsung aktif), event `push` (tampilkan notifikasi dengan tombol Full/Minimum), event `notificationclick` (kirim tap ke API).
- `event.waitUntil(...)` memberi tahu browser: "jangan tidurkan aku sampai pekerjaan ini selesai."
- `src/web/sw-actions.ts`: tap hanya dianggap tersimpan kalau API menjawab 2xx berisi JSON. Kalau login Cloudflare Access sudah kedaluwarsa, jawabannya berupa redirect atau halaman login HTML, dan notifikasi akan bilang "Couldn't save", bukan "Saved" palsu.

### Pertanyaan untukmu

Di `src/worker/routes/push.ts`, kita menghapus perangkat kalau push service menjawab **404/410**, tapi menyimpannya kalau jawabannya **500**. Kenapa dibedakan? Apa yang akan terjadi pada notifikasimu kalau kita juga menghapus perangkat setiap kali dapat 500?

---

## S2 · Data + API (2026-11-20)

### 1. Memodelkan data dari kebutuhan

**Konsep.** Tabel tidak dimulai dari "data apa yang mungkin berguna", tapi dari pertanyaan yang harus bisa dijawab aplikasi. "Apakah DSA sudah dicentang hari ini?" melahirkan tabel `checkins` dengan satu baris per rutinitas per hari. "Berapa konsistensiku 28 hari terakhir?" tidak butuh tabel baru, karena bisa dihitung dari `checkins` saat dibaca (*derived value*, SPEC §4.3).

**Kenapa.** Angka yang disimpan dua kali (misalnya kolom `consistency` yang di-update terus) cepat atau lambat akan berbeda dari data aslinya. Menghitung saat dibaca berarti hanya ada satu sumber kebenaran.

**Di kode kita.**
- `src/worker/db/schema.ts`: aturan dijaga oleh database, bukan hanya oleh kode. `UNIQUE(date, routine_id)` di `checkins`, `CHECK (value IN ('full','minimum','missed','off'))`, `CHECK (id = 1)` di `settings` supaya baris pengaturan hanya ada satu.
- Rutinitas tidak pernah dihapus, hanya diberi `archived_at`, supaya riwayat check-in lama tetap punya pasangan.
- `src/worker/domain/stats.ts` dan `derived.ts`: konsistensi, "missed yesterday", dan teks minimum dihitung setiap kali diminta.

### 2. Migrasi

**Konsep.** Migrasi adalah file SQL bernomor yang mengubah struktur database selangkah demi selangkah. Database mencatat migrasi mana yang sudah dijalankan, jadi `0002` tidak akan jalan dua kali, dan database lokal maupun produksi berakhir di bentuk yang sama.

**Di kode kita.**
- Kita mengubah `schema.ts`, lalu `npm run db:generate` (drizzle-kit) menulis SQL-nya: `0001_s2_schema.sql` (semua tabel baru) dan `0002_drop_spike_actions.sql` (hapus tabel S1).
- `npm run db:migrate:local` / `:remote` menjalankannya. Tes juga menjalankan semua migrasi sebelum setiap file tes (`tests/apply-migrations.ts`), jadi tes selalu memakai struktur yang sama dengan produksi.
- Migrasi yang sudah dijalankan di produksi **tidak boleh diedit**; perubahan berikutnya selalu file baru.

### 3. UTC vs tanggal lokal

**Konsep.** Waktu kejadian (`created_at`) disimpan dalam UTC, karena satu momen punya satu nilai UTC di mana pun kamu berada. Tapi "hari" adalah konsep lokal: jam 00:40 WIB tanggal 21 masih dihitung hari tanggal 20, karena harimu baru tutup jam `day_end` (03:00). Maka kolom `date` menyimpan teks `YYYY-MM-DD` menurut zona waktumu, bukan UTC.

**Kenapa server yang menghitung "hari ini".** Jam HP bisa salah atau zona waktunya beda saat kamu bepergian. Server mengambil `settings.timezone` + `day_end` dan menghitung sendiri, jadi semua perangkat setuju tentang tanggal berapa sekarang.

**Di kode kita.**
- `src/shared/time.ts`: `localDate(now, timezone, dayEnd)` memakai `Intl.DateTimeFormat`, yang paham pergantian jam musim panas (DST).
- `src/worker/domain/day.ts`: `requireDay` menghitung `today` dari jam server (`deps.now()`), tidak pernah dari klien.
- `tests/time.test.ts`: kasus 23:59, 00:00, 02:59, 03:00, zona negatif, zona +5:30, +14, dan dua pergantian DST di Berlin.

### 4. Upsert yang idempoten

**Konsep.** *Idempoten* artinya menjalankan aksi yang sama dua kali hasilnya sama dengan sekali. *Upsert* = "insert, atau kalau sudah ada, update". Gabungannya: tap **Full** yang terkirim dua kali (sinyal jelek, browser mengulang request) tetap menghasilkan satu baris.

**Di kode kita.**
- `src/worker/routes/checkins.ts`: `insert ... onConflictDoUpdate({ target: [date, routine_id] })`. Tap Full lalu Minimum = satu baris, nilainya `minimum`, `id` dan `created_at` tetap.
- `src/worker/routes/reviews.ts`: review malam di-upsert per tanggal, dan check-in dari review memakai `onConflictDoNothing`, jadi tidak pernah menimpa centangan dari notifikasi.
- Itu sebabnya endpoint-nya `PUT`, bukan `POST` (D1): `PUT` memang berarti "jadikan seperti ini", aman diulang.

### Pertanyaan untukmu

Di `tests/checkins.test.ts`, check-in jam **00:40 WIB tanggal 21** disimpan dengan `date = "2026-11-20"`. Bayangkan besok kamu terbang ke Tokyo (UTC+9) dan mengganti `timezone` di Settings. Check-in yang sudah tersimpan kemarin, apakah tanggalnya ikut berubah? Kenapa desain kita memilih begitu?

---

## S3 · Core UI (2026-11-20)

### 1. Server state vs UI state

**Konsep.** Ada dua jenis "keadaan" di aplikasi. *Server state* adalah data yang pemilik aslinya database: rutinitas, check-in, pengaturan. *UI state* hanya hidup di layar: langkah onboarding ke berapa, teks yang sedang diketik, sheet terbuka atau tidak. Keduanya diperlakukan berbeda.

**Kenapa.** Server state bisa basi (data diubah dari HP lain, atau dari tombol notifikasi), jadi perlu diambil ulang, di-cache, dan disegarkan. UI state cukup disimpan dengan `useState`.

**Di kode kita.**
- `src/web/lib/queries.ts`: semua server state lewat TanStack Query dengan *query key* (`["today"]`, `["routines"]`, …). Satu key = satu cache.
- Setelah menyimpan, kita memanggil `invalidateQueries({ queryKey: keys.today })`, artinya "data ini sudah basi, ambil lagi". Contoh: mengganti jam check-in di Settings membuat Today ikut diperbarui.
- Draft form (Settings, Plan, RoutineForm) adalah UI state. Baru dikirim ke server saat kamu menekan **Save**.

### 2. Optimistic update dengan rollback

**Konsep.** Saat kamu tap rutinitas, pill langsung terisi *sebelum* server menjawab. Itu "optimis": kita anggap berhasil. Kalau ternyata gagal (offline, login kedaluwarsa), tampilan dikembalikan ke keadaan semula dan muncul pesan.

**Kenapa.** Tap terasa instan walau sinyal lambat, tapi layar tidak pernah berbohong lama-lama: yang menang tetap jawaban server.

**Di kode kita.**
- `src/web/pages/Today.tsx`: `onMutate` menyimpan salinan data lama lalu memasang nilai baru (`withCheckin` di `lib/today.ts`, fungsi murni yang dites). `onError` memasang salinan lama lagi. `onSettled` meminta data segar dari server.
- Diuji di browser: request `PUT /api/checkins` sengaja digagalkan, pill kembali ke **Minimum**, dan muncul "You're offline. Check your connection and try again."

### 3. Satu kontrak API, dua sisi

**Konsep.** Bentuk data yang dikirim aplikasi ke Worker didefinisikan **sekali** dengan Zod di `src/shared/api.ts`. Worker memakainya untuk menolak request yang salah, dan aplikasi web memakai tipe yang sama.

**Kenapa.** Kalau aturan ditulis dua kali (sekali di form, sekali di server), suatu hari keduanya akan berbeda dan muncul bug "di form boleh, tapi server menolak".

**Di kode kita.**
- `tests/web-settings-plan.test.ts`: hasil `changedSettings()` dan `planToInput()` dicek langsung dengan `settingsPatch.safeParse` dan `planInput.safeParse`, skema yang sama dengan yang dipakai Worker.
- Settings hanya mengirim field yang **berubah** (`PATCH`), jadi menyimpan nama tidak ikut menimpa tema yang baru saja kamu ganti di tab lain.

### Pertanyaan untukmu

Di Today, kamu tap **Read** dua kali dengan cepat saat sinyal jelek: tap pertama gagal, tap kedua berhasil. Menurutmu, pill akhirnya menunjukkan apa, dan kenapa `onSettled` yang mengambil ulang data dari server penting di kasus ini?

## S3b · UI ala database (2026-11-20)

### 1. Lapisan tampilan terpisah dari data
- **Konsep:** UI hanyalah cara menampilkan data yang sama. Kalau API dan database dirancang baik, tampilan bisa diganti total tanpa menyentuh backend.
- **Kenapa:** redesign ini mengganti semua layar, tapi backend hanya bertambah satu field (`days` di `/stats`, D22). Check-in, review, dan aturan hari tetap sama.
- **Di kode kita:** `src/web/pages/*` ditulis ulang, sedangkan `src/worker/*` hampir tidak berubah. Tes backend tetap hijau tanpa diubah.

### 2. Design token
- **Konsep:** warna, ukuran teks, dan font disimpan sebagai variabel (token), bukan ditulis langsung di tiap komponen.
- **Kenapa:** mengganti seluruh gaya cukup dengan mengganti token di satu file. Dark mode juga cuma menukar nilai variabelnya.
- **Di kode kita:** `src/web/index.css` mendefinisikan `--paper`, `--line`, `--tag-green`, dan lainnya. Komponen memakai `bg-paper` dan `text-muted`, bukan kode warna.

### 3. Tabel dengan baris rekap
- **Konsep:** satu baris = satu hari, satu kolom = satu routine, dan baris paling bawah (`tfoot`) berisi ringkasan, seperti fitur "Calculate" di Notion.
- **Di kode kita:** `src/web/pages/Log.tsx` membaca `/stats`, lalu menampilkan `consistency_7` dan `consistency_28` di footer setiap kolom.

### Pertanyaanmu
Kenapa di halaman Log, tanggal yang lebih dulu disimpan di server (urutan lama → baru), tapi tabel menampilkannya terbalik (baru → lama)? Di mana sebaiknya pembalikan urutan itu dilakukan, dan kenapa?

## S4 · Scheduler + import Notion (2026-11-20)

### 1. Cron = server yang bangun sendiri
- **Konsep:** cron menjalankan kode sesuai jadwal tanpa ada yang membuka aplikasi. Di Cloudflare, Worker punya handler `scheduled()` yang dipanggil tiap 5 menit.
- **Kenapa:** reminder harus tetap terkirim walaupun HP dan laptop sedang tertutup.
- **Di kode kita:** `wrangler.jsonc` (`triggers.crons`) → `scheduled()` di `src/worker/index.ts` → `src/worker/domain/dispatch.ts`.

### 2. Idempotensi: "klaim dulu, baru kirim"
- **Konsep:** operasi idempoten aman dijalankan berkali-kali, karena hasilnya tetap sama. Caranya: tulis dulu baris unik di database. Kalau baris itu sudah ada, berarti sudah dikerjakan.
- **Kenapa:** cron bisa telat, dobel, atau jalan bersamaan. Tanpa kunci unik, satu reminder bisa terkirim dua kali.
- **Di kode kita:** dispatcher menyisipkan baris `notification_log` dengan `UNIQUE(date, kind, ref_id)` lewat `ON CONFLICT DO NOTHING ... RETURNING`, dan hanya mengirim baris yang berhasil diklaim (D24). Script import Notion memakai pola yang sama, jadi dijalankan dua kali pun aman (D26).

### 3. Import data = transformasi, bukan salin mentah
- **Konsep:** data lama jarang punya bentuk yang sama dengan sistem baru, jadi perlu dipetakan (mapping), misalnya "Penuh" → `full`. Yang tidak bisa dipetakan dengan pasti dilaporkan, bukan ditebak.
- **Di kode kita:** `src/shared/notion-import.ts` membaca CSV, mencocokkan kolom ke routine berdasarkan nama, lalu menghasilkan SQL. Kamu bisa membaca file SQL itu sebelum menjalankannya. `created_at` routine dimundurkan supaya hari-hari lama ikut dihitung (D8).

### Pertanyaanmu
Dispatcher mencatat reminder di `notification_log` *sebelum* push dikirim, bukan sesudahnya. Apa yang bisa salah kalau urutannya dibalik (kirim dulu, baru catat), dan apa harga yang kita bayar dengan urutan sekarang?
