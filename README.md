# Sijilkan

Satu tempat untuk urus program: pautan sesi dalam talian, borang kehadiran dengan kod QR, dan e-sijil automatik yang diemel sebaik sahaja peserta mengisi borang.

Dibina dengan Google Apps Script. Berjalan dalam akaun Google pemilik, tanpa pelayan luar.

**Mahu guna sendiri?** Ikut [panduan pemasangan](pemasangan/PANDUAN.md). Tak perlu pengetahuan pengaturcaraan.

## Tangkap skrin

Semua contoh di bawah menggunakan data olok-olok.

**Halaman utama**: senarai program dan satu butang untuk memulakan program baharu.

![Halaman utama](docs/tangkap-skrin/1-halaman-utama.png)

**Program**: lima langkah di sebelah kiri, dan satu panel bagi setiap langkah.

![Halaman program](docs/tangkap-skrin/2-program.png)

**Pautan sesi**: pautan Google Meet dan teks hebahan WhatsApp yang siap disalin.

![Pautan sesi](docs/tangkap-skrin/3-pautan-sesi.png)

**Borang kehadiran dan kod QR**: borang dijana sendiri, bersama poster QR untuk dipaparkan atau dikongsi.

![Borang kehadiran dan kod QR](docs/tangkap-skrin/4-borang-kehadiran-qr.png)

**Templat sijil**: tag seperti `<<NAMA PENUH>>` ditaip dalam templat Google Slides dan diganti secara automatik. Klik tag untuk menyalinnya.

![Templat sijil](docs/tangkap-skrin/5-templat-sijil.png)

**Layari Drive**: pilih templat terus daripada Google Drive, dengan pilihan folder lalai.

![Layari Drive](docs/tangkap-skrin/6-layari-drive.png)

**Peserta dan sijil**: senarai dikemas kini sendiri, dengan status penghantaran bagi setiap peserta.

![Peserta dan sijil](docs/tangkap-skrin/7-peserta-dan-sijil.png)

**Senarai kehadiran (PDF)**: dijana daripada jawapan borang, sesuai untuk dimuat naik sebagai bukti kehadiran.

![Senarai kehadiran PDF](docs/tangkap-skrin/8-senarai-kehadiran-pdf.png)

**Paparan telefon**: halaman menyesuaikan diri dengan skrin kecil.

![Paparan telefon](docs/tangkap-skrin/9-paparan-telefon.png)

## Struktur

```
src/Code.gs          logik (borang, sijil, emel, log)
src/Index.html       antara muka web app
src/appsscript.json  manifes (kebenaran + perkhidmatan Google)
pemasangan/          panduan pemasangan untuk pengguna lain
docs/tangkap-skrin/  tangkap skrin untuk README
CHANGELOG.md         versi dan catatan perubahan
pemasangan/PRIVASI.md, TERMA.md  dasar privasi dan terma (juga dalam pautan footer web app)
.github/workflows/   deploy automatik bila push ke main
```

## Pemasangan automatik (untuk pemilik repo)

1. Di komputer: pasang Node.js, kemudian jalankan
   `npm install -g @google/clasp` dan `clasp login`.
   Pilih akaun Google yang memiliki projek Apps Script.
2. Hidupkan **Apps Script API**: https://script.google.com/home/usersettings
3. Buka fail `~/.clasprc.json` (folder rumah anda). **Fail ini adalah kata laluan akaun Google anda. Jangan kongsi dan jangan commit.**
4. Dalam repo GitHub: **Settings → Secrets and variables → Actions → New repository secret**. Tambah tiga secret:

| Nama | Nilai |
|---|---|
| `CLASPRC_JSON` | seluruh isi `~/.clasprc.json` |
| `SCRIPT_ID` | Apps Script: Project Settings → Script ID |
| `DEPLOYMENT_ID` | Apps Script: Deploy → Manage deployments → Deployment ID (bermula `AKfycb…`) |

5. Push ke cabang `main`. Tab **Actions** akan menunjukkan deploy berjalan.

URL web app kekal sama selepas setiap deploy.

## Kemas kini kod

Ubah fail dalam `src/`, commit dan push. Selesai.

## Had Google (akaun Gmail biasa)

100 emel sehari. Akaun Workspace: 1,500 sehari.

## Hak cipta

© 2026 Zar S. Hak cipta terpelihara.
