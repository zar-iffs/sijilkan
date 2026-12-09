# Pasang Sijilkan sendiri

Panduan ini untuk pegawai yang mahu menggunakan Sijilkan dengan akaun Google sendiri. Semua data (program, borang, sijil, log) disimpan dalam Google Drive anda, dan sijil dihantar daripada emel anda. Tiada pelayan luar dan tiada data dikongsi dengan orang lain.

**Masa:** kira-kira 20 minit, sekali sahaja.
**Perlu ada:** akaun Google, pelayar Chrome, dan sambungan internet.

---

## Bahagian A. Muat turun fail

1. Pada halaman repo ini, klik butang hijau **Code**, kemudian **Download ZIP**.
2. Ekstrak (unzip) fail ZIP itu.
3. Masuk ke folder **`src`**. Anda akan nampak tiga fail:
   - `Code.gs`
   - `Index.html`
   - `appsscript.json`

Biarkan folder itu terbuka. Anda akan menyalin kandungan tiga fail ini pada bahagian B.

## Bahagian B. Cipta projek Apps Script

1. Buka https://script.google.com dan log masuk dengan akaun Google yang mahu digunakan.
2. Klik **New project**. Namakan projek itu **Sijilkan** (klik "Untitled project" di atas).
3. Klik ikon **roda gigi (Project Settings)** di sebelah kiri. Tanda kotak **Show "appsscript.json" manifest file in editor**.
4. Klik ikon **Editor** (`<>`) untuk kembali. Dalam senarai fail anda kini ada `Code.gs` dan `appsscript.json`.
5. Klik **`appsscript.json`**. Padam semua kandungannya, kemudian tampal kandungan `appsscript.json` daripada folder `src`. Tekan **Ctrl+S** untuk simpan.
6. Klik **`Code.gs`**. Padam semua kandungannya (termasuk `function myFunction()`), kemudian tampal kandungan `Code.gs` daripada folder `src`. Tekan **Ctrl+S**.
7. Klik tanda **+** di sebelah "Files", pilih **HTML**. Taip nama **`Index`** (tanpa `.html`) dan tekan Enter. Padam kandungan yang ada, kemudian tampal kandungan `Index.html` daripada folder `src`. Tekan **Ctrl+S**.

**Semak:** senarai fail kini ada tiga: `Code.gs`, `Index.html`, `appsscript.json`.

> Tip: buka fail dengan Notepad, tekan Ctrl+A (pilih semua), Ctrl+C (salin), kemudian tampal dengan Ctrl+V dalam editor Apps Script.

## Bahagian C. Beri kebenaran (setup)

1. Klik **`Code.gs`**.
2. Di bar atas editor, dalam menu pilihan fungsi, pilih **`setup`**.
3. Klik **Run**.
4. Klik **Review permissions** dan pilih akaun anda.
5. Jika muncul amaran **"Google hasn't verified this app"**, ini normal kerana skrip ini milik anda sendiri. Klik **Advanced**, kemudian **Go to Sijilkan (unsafe)**, kemudian **Allow**.
6. Tunggu sehingga panel **Execution log** di bawah menunjukkan pelaksanaan selesai.

## Bahagian D. Deploy sebagai web app

1. Klik **Deploy** (kanan atas), kemudian **New deployment**.
2. Klik ikon **roda gigi** di sebelah "Select type", pilih **Web app**.
3. Tetapkan:
   - **Execute as:** Me
   - **Who has access:** Only myself
4. Klik **Deploy**. Luluskan kebenaran jika diminta.
5. Salin **Web app URL**. Simpan sebagai penanda halaman (bookmark).
6. Buka URL itu. Anda akan nampak halaman Sijilkan.

   ![Halaman utama Sijilkan](../docs/tangkap-skrin/1-halaman-utama.png)

**Jika pelayar anda log masuk beberapa akaun Google** dan URL gagal dibuka ("Unable to open the file"), tukar `/macros/s/` dalam URL kepada `/macros/u/0/s/` (atau `/u/1/`, `/u/2/` mengikut akaun yang betul). Cara lain: buka profil Chrome berasingan dan log masuk dengan satu akaun sahaja.

## Bahagian E. Cuba buat pertama kali

1. Klik **Program baharu**. Isi tajuk, tarikh, masa dan tempat atau platform.
2. Ikut langkah dalam halaman: Pautan sesi, Kehadiran (borang dan QR), Templat sijil, Sijil automatik.
3. Pada langkah Templat sijil, klik **Pratonton** dan hantar sijil contoh ke emel anda untuk memastikan semuanya berfungsi.
4. Isi borang kehadiran sendiri sekali sebagai ujian. Sijil akan sampai ke emel anda. Selepas itu padam program ujian (butang **Padam program**).

---

## Perkara yang perlu diketahui

| Perkara | Penjelasan |
|---|---|
| Had emel | Akaun Gmail biasa boleh hantar sehingga 100 emel sehari. Akaun Google Workspace (contoh emel kerja) sehingga 1,500. Baki hari ini ditunjukkan di penjuru atas halaman. |
| Google Meet | Akaun Gmail biasa had mesyuarat 60 minit jika ada 3 peserta atau lebih. Jika perlu lebih lama, jana pautan Meet daripada akaun Workspace anda, kemudian tampal pautan itu pada langkah Pautan sesi. |
| Emel kerja | Sesetengah organisasi menyekat Apps Script atau penghantaran emel ke luar domain. Jika langkah B hingga D gagal atau sijil tak sampai kepada peserta luar, hubungi pentadbir IT organisasi anda. |
| Data anda | Folder **Sijilkan** dicipta dalam Google Drive anda. Jangan padam folder itu. Nama folder boleh diubah, tetapi jangan alihkan ia ke Tong Sampah. |

## Kemas kini kepada versi baharu

Salinan anda tidak dikemas kini sendiri. Versi anda dipaparkan di bahagian bawah halaman Sijilkan (contoh: "Sijilkan versi 1.0.0"). Bandingkan dengan versi terkini dalam fail `CHANGELOG.md`. Jika nombor anda lebih rendah, ikut langkah ini:

1. Muat turun ZIP terkini (Bahagian A).
2. Dalam editor Apps Script, tampal kandungan `Code.gs` dan `Index.html` yang baharu menggantikan yang lama. Jika `appsscript.json` turut berubah, ganti juga.
3. Klik **Deploy**, kemudian **Manage deployments**. Klik ikon **pensel**, pada ruangan **Version** pilih **New version**, kemudian klik **Deploy**.

URL kekal sama dan program lama tidak hilang.

## Ralat biasa

| Mesej atau masalah | Punca dan cara selesai |
|---|---|
| "Unable to open the file" semasa buka URL | Pelayar log masuk beberapa akaun. Guna `/macros/u/0/s/…` (atau `u/1`, `u/2`), atau profil Chrome berasingan. |
| "Tidak dapat dimulakan. Jalankan fungsi setup…" | Bahagian C belum selesai. Jalankan `setup` dan luluskan kebenaran, kemudian muat semula halaman. |
| "Perkhidmatan Google Calendar API belum diaktifkan" atau "Drive is not defined" | `appsscript.json` belum ditampal dengan betul. Ulang langkah B3 hingga B5 dan deploy semula versi baharu. |
| Halaman lama masih keluar selepas kemas kini | Anda belum memilih **New version** pada Manage deployments. Ulang langkah kemas kini, kemudian muat semula dengan Ctrl+F5. |
| Borang tak boleh dibuka semula selepas ditutup | Dalam Form, buka tab **Responses** dan hidupkan **Accepting responses** secara manual. |
| Sijil tak sampai | Semak folder spam peserta. Semak baki emel di penjuru atas halaman. Jika emel peserta di domain luar dan anda guna emel kerja, tanya pentadbir IT. |
| Amaran "Google hasn't verified this app" | Normal. Klik Advanced, kemudian Go to Sijilkan (unsafe). |

Jika masih tersekat, catat mesej ralat penuh (atau tangkap skrin) dan hantar kepada pembangun repo ini.
