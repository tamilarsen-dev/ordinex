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
