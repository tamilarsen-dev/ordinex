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
