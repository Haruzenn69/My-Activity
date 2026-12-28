# My Activity

Pencatat waktu layar lokal untuk Windows dan Linux. My Activity berjalan di latar belakang, mencatat aplikasi yang sedang aktif, lalu menampilkan riwayat dan batas waktu harian lewat dasbor di peramban.

Semua data disimpan di komputer sendiri. Tidak ada akun, cloud, telemetri, atau koneksi internet.

## Fitur

- **Hari ini**: total waktu layar hari ini, aplikasi yang sedang aktif, garis waktu pemakaian, dan daftar aplikasi paling lama dipakai.
- **Riwayat**: grafik 30 hari terakhir, rincian per hari, serta ekspor CSV dan JSON.
- **Batas waktu**: batas harian per aplikasi. Saat batas tercapai, My Activity mengirim notifikasi Windows. Aplikasi tidak diblokir atau ditutup paksa.
- **Pengaturan**: jeda pencatatan, ambang idle (1 sampai 60 menit), bahasa (Indonesia, English, atau otomatis), masa simpan data (7 sampai 365 hari), buka folder data, dan mulai otomatis saat masuk Windows.
- **Baki sistem**: klik ikon My Activity untuk membuka dasbor, atau pakai menu klik kanan untuk membuka dasbor, menjeda pencatatan, dan keluar.

## Kebutuhan

- Windows 10 atau Windows 11, 64-bit, atau Linux x86_64 dengan sesi X11 atau Wayland (GNOME, KDE Plasma 6, atau Hyprland).
- Untuk pengembangan: Node.js 24 atau lebih baru dan npm.

## Instalasi di Linux

1. Unduh `My-Activity-<versi>-x86_64.AppImage`.
2. Jadikan dapat dieksekusi: `chmod +x My-Activity-<versi>-x86_64.AppImage`.
3. Jalankan berkas itu. Bila FUSE tidak tersedia, pakai `--appimage-extract-and-run`.

Catatan:

- Di Linux dengan sesi X11, My Activity memakai `libX11` untuk membaca jendela aktif.
- Di sesi Wayland:
  - **Hyprland**: memakai `hyprctl`.
  - **KDE Plasma 6**: memakai `kdotool` (pasang dulu, misalnya `sudo pacman -S kdotool` atau `cargo install kdotool`).
  - **GNOME**: memakai ekstensi GNOME Shell `my-activity@local` yang dipasang otomatis ke `~/.local/share/gnome-shell/extensions/my-activity@local`. Setelah pemasangan pertama, keluar lalu masuk lagi agar ekstensi aktif. Bila ekstensi itu tidak tersedia, My Activity mencoba ekstensi pihak ketiga "Focused Window D-Bus".
  - Bila penyedia Wayland tidak tersedia, My Activity kembali ke X11 dan hanya dapat melacak jendela XWayland.
- Waktu idle di Wayland bergantung pada dukungan sistem; bila tidak tersedia, nilainya dianggap nol.
- Mulai otomatis di Linux ditulis ke `~/.config/autostart/my-activity.desktop`.
- Folder data ada di `~/.config/My Activity`.

## Build di Linux

Kebutuhan: Node.js 24 atau lebih baru dan npm.

```bash
npm install
npm run build          # build antarmuka dan Electron ke folder dist
npm run dist:linux     # build lalu buat AppImage di folder release
```

Hasil `npm run dist:linux`:

- `release/My-Activity-<versi>-x86_64.AppImage` (bisa langsung dijalankan)
- `release/linux-unpacked/my-activity` (versi tanpa AppImage)

Versi di nama berkas mengikuti `version` di `package.json`.

Untuk menjalankan dari kode sumber tanpa membuat AppImage:

```bash
npm start
```

Bila Electron menolak jalan karena sandbox, pakai:

```bash
npx electron . --no-sandbox
```

## Instalasi di Windows

1. Jalankan `release\My-Activity-Setup-<versi>.exe`.
2. Pilih folder instalasi bila perlu, lalu ikuti langkah pemasang.
3. Setelah selesai, My Activity terbuka di peramban pada alamat lokal `http://127.0.0.1:47820`.

Catatan:

- Pemasang belum ditandatangani secara digital, jadi Windows SmartScreen dapat menampilkan peringatan. Pilih **Info selengkapnya**, lalu **Jalankan tetap**.
- Instalasi dilakukan per pengguna di `%LOCALAPPDATA%\Programs\My Activity`, tanpa hak administrator.
- Pintasan dibuat di Desktop dan menu Mulai.
- Untuk menghapus, buka **Pengaturan Windows > Aplikasi > My Activity**, atau jalankan `Uninstall My Activity.exe` di folder instalasi. Data pemakaian tidak ikut dihapus.

## Menjalankan dari kode sumber

```powershell
npm install
npm start
```

`npm start` membangun antarmuka dan proses Electron, lalu membuka dasbor.

Perintah lain:

```powershell
npm run typecheck   # pemeriksaan tipe TypeScript
npm run build       # build antarmuka dan Electron ke folder dist
npm run dist        # build lalu buat pemasang NSIS di folder release
npm run dist:linux  # build lalu buat AppImage Linux di folder release
```

Hasil `npm run dist`:

- `release\My-Activity-Setup-<versi>.exe` (pemasang)
- `release\win-unpacked\My-Activity.exe` (versi tanpa pemasang)
- `release\latest.yml` dan `release\My-Activity-Setup-<versi>.exe.blockmap`

## Rilis otomatis

Setiap kali tag `v*` di-push, GitHub Actions membangun pemasang di runner Windows lalu mengunggahnya ke GitHub Release untuk tag itu. Lihat `.github/workflows/release.yml`.

```powershell
npm version <versi> --no-git-tag-version   # samakan versi di package.json
git commit -am "Rilis <versi>"
git tag v<versi>
git push origin main --tags
```

Versi di `package.json` harus sama dengan nama tag, jika tidak job berhenti sebelum build. Pemasang tetap tidak ditandatangani.

## Data dan privasi

- Folder data: `%APPDATA%\My Activity`
- Basis data: `%APPDATA%\My Activity\myactivity.db` (SQLite dengan mode WAL)
- Server dasbor hanya mendengarkan di `127.0.0.1:47820` dan memeriksa header Host serta Origin untuk permintaan yang mengubah data.
- My Activity hanya mencatat aplikasi yang sedang aktif, bukan isi layar, ketikan, atau riwayat peramban.
- Masa simpan bawaan adalah 90 hari. Data yang lebih lama dari batas masa simpan dihapus otomatis setiap jam.
- Ekspor CSV berisi kolom `date,app,path,title,start,end,duration_ms`.
- Menghapus aplikasi tidak menghapus data. Hapus folder `%APPDATA%\My Activity` secara manual bila ingin membersihkan semuanya.

## Cara kerja singkat

- Proses utama Electron mengambil jendela aktif dan proses pemiliknya lewat Windows API di Windows, X11 (`libX11`) di Linux X11, atau penyedia Wayland yang sesuai (`hyprctl`, `kdotool`, atau ekstensi GNOME lewat D-Bus), dengan sampel setiap detik.
- Sesi dipisah saat aplikasi, jendela, atau judul berubah. Saat tidak ada aktivitas atau waktu idle melewati ambang, sesi ditutup.
- Dasbor adalah halaman React dengan Material 3 Expressive yang dibuka di peramban dan dilayani oleh proses utama Electron.
- Notifikasi batas diperiksa setiap 15 detik dan dicatat agar tidak dikirim berulang untuk aplikasi dan hari yang sama.

## Batasan

- Hanya untuk Windows 64-bit dan Linux x86_64.
- Di Linux dengan Wayland, hanya GNOME, KDE Plasma 6, dan Hyprland yang didukung untuk pelacakan jendela aktif. Kompositor Wayland lain memakai jalur XWayland, jadi jendela Wayland asli tidak terbaca.
- Di GNOME Wayland, ekstensi `my-activity@local` perlu keluar lalu masuk sekali setelah dipasang.
- Pemblokiran aplikasi tidak disediakan. Batas waktu hanya memicu notifikasi.
- Notifikasi mengikuti pengaturan fokus dan notifikasi Windows. Bila notifikasi dimatikan, pengingat tidak akan terlihat.
- Mulai otomatis saat masuk Windows hanya tersedia pada aplikasi hasil pemasangan, bukan saat dijalankan dari kode sumber.
- Beberapa jendela sistem atau proses tanpa nama yang dapat dibaca dapat muncul dengan nama proses yang tidak biasa.
- Belum ada pembaruan otomatis dan pemasang belum ditandatangani.

## Struktur proyek

| Lokasi | Isi |
| --- | --- |
| `electron/main.ts` | Siklus hidup aplikasi, baki sistem, jendela dasbor, dan pengaturan mulai otomatis |
| `electron/win32.ts` | Deteksi jendela aktif dan proses lewat Windows API |
| `electron/linux.ts` | Deteksi jendela aktif dan proses lewat X11 (`libX11`) atau penyedia Wayland |
| `electron/gnomeExtension.ts` | Kode ekstensi GNOME Shell `my-activity@local` yang dipasang saat dibutuhkan |
| `electron/foreground.ts` | Pemilih deteksi jendela aktif sesuai sistem operasi |
| `electron/tracker.ts` | Pencatatan sesi pemakaian |
| `electron/db.ts` | Skema dan operasi SQLite |
| `electron/server.ts` | Server HTTP lokal dan endpoint API |
| `electron/settings.ts` | Pengaturan dan bahasa |
| `electron/time.ts` | Batas hari dan tanggal lokal |
| `src/` | Antarmuka React, komponen, halaman, gaya, dan teks dua bahasa |
| `scripts/` | Pembuat ikon dan bundel proses utama Electron |
| `build/` | Ikon aplikasi dan pemasang |
| `electron-builder.yml` | Konfigurasi pemasang NSIS |
