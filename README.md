# SISRI Terintegrasi (Model To-Be) — Program Studi Teknik Informatika UTM

Aplikasi web *full-stack* (**React + Vite + Tailwind CSS + Express.js + SQLite**) yang mengimplementasikan **100% alur BPMN 2.0 To-Be** dan **7 Prinsip Business Process Improvement (BPI)** (*Eliminate, Simplify, Automate, Integrate, Parallelize, Standardize, Control*) untuk proses skripsi pada Program Studi Teknik Informatika, Universitas Trunojoyo Madura (UTM).

---

## Arsitektur & Struktur Proyek

```text
sisri-tobe-utm/
├── package.json                # Script orkestrasi root (install, seed, dev, build, test)
├── dev.mjs                     # Menjalankan backend & frontend secara bersamaan
├── docs/api-contract.md        # Kontrak REST API kanonik
├── client/                     # Frontend: React 18 + Vite + React Router + Tailwind + Radix + Recharts + QRCode
└── server/                     # Backend: Express.js + better-sqlite3 + Multer + CORS
```

---

## Prasyarat

- **Node.js** v18+ (teruji pada Node.js v24)
- **npm** v9+

---

## Cara Instalasi & Menjalankan

### 1. Instalasi Dependensi (Backend & Frontend)

```bash
cd sisri-tobe-utm
npm run install:all
```

Atau secara terpisah:

```bash
cd sisri-tobe-utm/server && npm install
cd ../client && npm install
```

### 2. Inisialisasi / Seed Database SQLite (Opsional, otomatis saat server jalan)

```bash
cd sisri-tobe-utm
npm run seed
```

### 3. Menjalankan Backend & Frontend Secara Bersamaan

```bash
cd sisri-tobe-utm
npm run dev
```

Atau jalankan di dua terminal terpisah:

```bash
# Terminal 1 (Backend Express di http://localhost:5000)
cd sisri-tobe-utm/server
npm run dev

# Terminal 2 (Frontend Vite di http://localhost:5173)
cd sisri-tobe-utm/client
npm run dev
```

Buka browser pada `http://localhost:5173`. Di halaman **`/login`**, pilih **Peran akun** lalu isi kredensial yang sesuai atau klik **Masuk Cepat Demo**. Mahasiswa dapat memilih **Daftar akun** untuk membuat akun lokal dan kasus skripsi awal. Pendaftaran belum terhubung ke SIAKAD UTM.

Di dalam portal, dropdown pada bilah atas memuat kasus mahasiswa dan pilihan peran demo. Klik **Beralih Peran** untuk mengonfirmasi pergantian sesi.

---

## Akun Demo & Data Seed Default

Kata sandi demo untuk seluruh akun: **`sisri2026`**

| Peran (`role`) | Nama | Username (NIM/NIP) | Kondisi Awal Seed |
|---|---|---|---|
| `mahasiswa` | Mohammad Elghifary | `240411100108` | Tahap 1 (`INITIATION` - Jalur MBKM Riset) |
| `mahasiswa` | RB. Ainul Yakin | `240411100129` | Tahap 5 (`SEMPRO` - Terjadwal Otomatis) |
| `mahasiswa` | Mutia Awalul Syifani | `240411100159` | Tahap 7 (`SIDANG` - Terjadwal Otomatis) |
| `dosen_wali` | Dr. Rika Yunitarini, S.T., MT | `198306072006042001` | Auto-fill Dospem 1 / 2 |
| `dospem_lain` | Dr. Ir. Budi Santoso, M.Kom | `197804122005011002` | Kuota bimbingan `4/10` |
| `dospem_lain` | Siti Aminah, S.Kom., M.T. | `198709152014042001` | Kuota bimbingan `6/10` |
| `prodi` | Koordinator Skripsi Prodi IF | `prodi01` | Pengesahan 1-Klik MBKM & Monitor SLA |
| `penguji` | Prof. Dr. Arif Muntasa, S.Si., M.T. | `197501102002121001` | Penguji Sempro/Sidang & PP7 Draft Nilai |
| `penguji` | Dr. Arik Kurniawati, S.Kom., M.T. | `197901152005012001` | Penguji Anggota |
| `penguji` | Dr. Aditya Pratama, S.Kom., M.Kom. | `198305232009121001` | Penguji cadangan |
| `sistem` | Admin Sistem SISRI UTM | `admin` | Simulator API SIAKAD, Perpus, Plagiasi & Audit Log |

Gunakan tombol **Reset Demo** di bilah atas untuk mengembalikan kasus dan akun contoh ke kondisi awal presentasi. Akun yang didaftarkan dan progres skripsinya tetap tersimpan.

---

## Pengujian & Build Produksi

```bash
cd sisri-tobe-utm
npm test      # Menjalankan tes backend dan frontend
npm run build # Build produksi client ke client/dist
```
# siakad-terpadu
