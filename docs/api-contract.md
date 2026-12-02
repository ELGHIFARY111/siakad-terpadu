# SISRI Terintegrasi (Model To-Be) — Canonical REST API & Data Contract

All backend routes (`server/src/routes/*.js`) and frontend API callers (`client/src/api/client.js`) MUST adhere strictly to the paths, parameter names, and JSON response shapes below.

## Roles & Stages Enum
- **Roles:** `'mahasiswa' | 'dosen_wali' | 'dospem_lain' | 'prodi' | 'penguji' | 'sistem'`
- **Stages:** `'INITIATION' | 'API_VALIDATION' | 'FORM_APPROVAL' | 'BAB13_GUIDANCE' | 'SEMPRO' | 'BAB45_RESEARCH' | 'SIDANG' | 'FINAL_GRADING' | 'COMPLETED'`
- **Stage Index Map:** `INITIATION=1, API_VALIDATION=2, FORM_APPROVAL=3, BAB13_GUIDANCE=4, SEMPRO=5, BAB45_RESEARCH=6, SIDANG=7, FINAL_GRADING=8, COMPLETED=9`
- **Stage Status:** `'ACTIVE' | 'WAITING_GATEWAY' | 'REWORK_REQUIRED' | 'GATEWAY_BLOCKED' | 'COMPLETED'`

## Canonical Enriched Case Object (`SkripsiCaseDTO`)
Returned by `GET /api/skripsi`, `GET /api/skripsi/:id`, and all mutation endpoints (`{ message, data: SkripsiCaseDTO }`):
```json
{
  "id": 1,
  "mahasiswaId": 1,
  "mahasiswa": {
    "id": 1,
    "name": "Mohammad Elghifary",
    "nim": "240411100108",
    "prodi": "Teknik Informatika"
  },
  "jalur": "MBKM Riset",
  "currentStage": "INITIATION",
  "stageNumber": 1,
  "stageStatus": "ACTIVE",
  "dosenWali": { "id": 4, "name": "Dr. Rika Yunitarini, S.T., MT", "nip": "198306072006042001" },
  "posisiWali": "Dospem 1",
  "dospemLain": { "id": 5, "name": "Dr. Ir. Budi Santoso, M.Kom", "nip": "197804122005011002", "kuotaTerpakai": 4, "kuotaMaks": 10 },
  "penguji": { "id": 8, "name": "Prof. Dr. Arif Muntasa, S.Si., M.T.", "nip": "197501102002121001" },
  "topik": "Transformasi Proses Bisnis Akademik Berbasis BPMN & Otomasi",
  "judul": "Perancangan dan Implementasi Sistem Informasi Skripsi Terintegrasi...",
  "abstrak": "...",
  "similarityPct": 9,
  "kuotaOk": true,
  "external": {
    "sksTotal": 132,
    "krsSkripsiAktif": true,
    "bebasPerpus": true,
    "plagiasiPct": 11
  },
  "mbkm": {
    "fileName": null,
    "fileUrl": null,
    "rubrikAutoOk": false,
    "prodiApproved": false
  },
  "apiValidation": {
    "validated": false,
    "failReason": null
  },
  "formApproval": {
    "submitted": false,
    "waliApproved": null,
    "dospemApproved": null,
    "catatanTolak": "",
    "slaDeadline": null
  },
  "bab13": {
    "draftName": null,
    "draftUrl": null,
    "waliValid": false,
    "dospemValid": false,
    "revisiCatatan": ""
  },
  "bab45": {
    "draftName": null,
    "draftUrl": null,
    "waliValid": false,
    "dospemValid": false,
    "revisiCatatan": ""
  },
  "bimbinganLogs": [
    {
      "id": 1,
      "tahap": "BAB13",
      "tanggalBimbingan": "2026-11-28",
      "tanggalInput": "2026-11-29",
      "selisihHari": 1,
      "tepatWaktu": true,
      "materi": "...",
      "catatanDosen": ""
    }
  ],
  "ujianSessions": [
    {
      "id": 1,
      "jenis": "SEMPRO",
      "attemptNo": 1,
      "status": "SCHEDULED",
      "tanggal": "2026-12-10",
      "jamSlot": "09:00 WIB",
      "ruang": "Ruang Sidang R.302 FT UTM",
      "pengujiName": "Prof. Dr. Arif Muntasa, S.Si., M.T.",
      "naskahName": "...",
      "naskahUrl": "...",
      "hasilKeputusan": null,
      "nilaiSempro": null,
      "draftNilaiWali": null,
      "draftNilaiDospem": null,
      "draftNilaiPenguji": null,
      "catatanRevisi": "",
      "revisiFileName": null,
      "revisiFileUrl": null,
      "pengujiRevOk": false,
      "waliRevOk": false,
      "dospemRevOk": false,
      "revisiCatatanTolak": ""
    }
  ],
  "finalGrading": {
    "docName": null,
    "docUrl": null,
    "qrHash": null,
    "qrGeneratedAt": null,
    "nilaiWaliSah": false,
    "nilaiDospemSah": false,
    "nilaiPengujiSah": false,
    "slaDeadline": null,
    "nilaiAkhirAngka": null,
    "nilaiAkhirHuruf": null,
    "syncedSiakad": false,
    "syncedSiakadAt": null
  },
  "auditLogs": [
    {
      "id": 1,
      "actorRole": "sistem",
      "actorName": "Sistem SISRI",
      "actionType": "SYSTEM_INIT",
      "bpmnElement": "Service Task",
      "bpiPrinciple": "Integrate",
      "message": "...",
      "createdAt": "2026-12-02T08:00:00.000Z"
    }
  ]
}
```

## Endpoints

### 1. Auth (`/api/auth`)
- `GET /api/auth/actors` mengembalikan `{ actors: User[], lecturers: User[] }` untuk akun contoh.
- `POST /api/auth/register` menerima `{ name, nim, password }`. NIM terdiri dari 12 angka dan kata sandi dari 8–128 karakter. Respons `201 { user }` membuat satu akun mahasiswa beserta kasus awal. Data tidak valid menghasilkan `400 { error }` dan NIM duplikat menghasilkan `409 { error }`.
- `POST /api/auth/login` menerima `{ username, password, role? }`. Jika dikirim, `role` harus cocok dengan peran akun. Responsnya `200 { user, token }` atau `401 { error }`.
- `POST /api/auth/quick-switch` menerima `{ role, userId? }` dan mengembalikan `200 { user, token }` untuk akun contoh. `User.isDemo` dan `SkripsiCaseDTO.mahasiswa.isDemo` menandai akun contoh.

### 2. Skripsi & Stages 1, 2, 3, 8 (`/api/skripsi`)
- `GET /api/skripsi` -> `{ cases: SkripsiCaseDTO[] }`
- `GET /api/skripsi/:id` -> `{ data: SkripsiCaseDTO }`
- `POST /api/skripsi/:id/initiate` -> `multipart/form-data` or JSON: `jalur`, `posisi_dosen_wali` (`DP1` atau `DP2`), `dospem_lain_id`, `topik`, optional `file` (PDF for MBKM). Advances `Reguler` to `API_VALIDATION`; for `MBKM Riset`, validates PDF + sets `mbkm_rubrik_ok=1` awaiting Prodi 1-click.
- `POST /api/skripsi/:id/mbkm-approve` -> body `{ actorName? }` -> Prodi 1-click approval, advances `MBKM Riset` case to `API_VALIDATION`.
- `POST /api/skripsi/:id/validate-api` -> runs Stage 2 Service Task against `external_student_records`. Returns `200` on pass (`FORM_APPROVAL`), or `422 { error, missingPrerequisites, data }` (setting `stageStatus='GATEWAY_BLOCKED'`).
- `POST /api/skripsi/:id/form-terpadu` -> JSON `{ judul, abstrak, posisi_dosen_wali?, dospem_lain_id? }` -> calculates similarity `< 25%`, checks quota, starts `72h` SLA deadline (`AND1`). Returns `422` if similarity `>= 25%` or quota full, else `200`.
- `POST /api/skripsi/:id/form-approve` -> JSON `{ role: 'dosen_wali'|'dospem_lain', approved: boolean, catatan?: string }` -> updates AND1 join or triggers rework loop.
- `POST /api/skripsi/:id/final-doc` -> `multipart/form-data` (`file`: PDF) -> generates `qrHash`, sets `gradingSlaDeadline = +72h`, opens AND6.
- `POST /api/skripsi/:id/grade-ratify` menerima `{ role, nilai? }`. DP 1, DP 2, Penguji Utama, dan Penguji Anggota masing-masing mengesahkan draft terkunci. Sistem menghitung rata-rata aritmetika empat nilai, mengonversinya ke huruf, dan menyimpan hasil di Mock SIAKAD saat AND6 lengkap.

### 3. Bimbingan Stages 4 & 6 (`/api/bimbingan`)
- `POST /api/bimbingan/:caseId/draft` -> `multipart/form-data` (`tahap: 'BAB13'|'BAB45'`, `file`: PDF, optional `tanggalBimbingan`, `tanggalInput`, `materi`).
- `POST /api/bimbingan/:caseId/log` -> JSON `{ tahap: 'BAB13'|'BAB45', tanggalBimbingan, tanggalInput?, materi, catatanDosen? }` -> calculates `selisihHari` & `tepatWaktu = selisihHari <= 3`.
- `POST /api/bimbingan/:caseId/validate` -> JSON `{ tahap: 'BAB13'|'BAB45', role: 'dosen_wali'|'dospem_lain', approved: boolean, catatan?: string }` -> One-Click Validation or Request Revision. Both approved advances `BAB13` -> `SEMPRO` or `BAB45` -> `SIDANG`.

### 4. Ujian Stages 5 & 7 (`/api/ujian`)
Peran majelis menggunakan kunci `dp1`, `dp2`, `penguji_utama`, dan `penguji_anggota`. Kasus dan setiap sesi memuat `majelis`. Sesi juga memuat `evaluasi`, `draftNilai`, dan `revisiDisetujui`, sedangkan `finalGrading.sah` mencatat pengesahan tiap pihak. Tindakan majelis membutuhkan token dari sesi login atau masuk cepat demo yang valid.

- `POST /api/ujian/:caseId/{sempro|sidang}/evaluation` menerima `{ role, nilai, catatan? }` dari masing-masing penguji independen sebelum keputusan disahkan. Endpoint `result` hanya tersedia bagi DP 1 yang ditugaskan.
- `POST /api/ujian/:caseId/sempro/register` -> `multipart/form-data` (`file`: PDF) -> calls `autoScheduler` for conflict-free Sempro slot.
- `POST /api/ujian/:caseId/sempro/result` -> JSON `{ keputusan: 'lulus'|'revisi'|'mengulang', nilaiSempro: number, catatanRevisi?: string }` -> advances `lulus` to `BAB45_RESEARCH`, sets `revisi` awaiting AND3, or `mengulang` for reschedule.
- `POST /api/ujian/:caseId/sempro/revisi` -> `multipart/form-data` (`file`: PDF) -> uploads paperless Sempro revision.
- `POST /api/ujian/:caseId/sempro/validate-revisi` menerima `{ role, approved, catatan? }`. AND3 menunggu persetujuan empat pihak.
- `POST /api/ujian/:caseId/sidang/register` -> `multipart/form-data` (`file`: PDF) -> enforces `bebasPerpus === true` & `plagiasiPct <= 20` (422 if failed), then calls `autoScheduler` for conflict-free Sidang slot.
- `POST /api/ujian/:caseId/sidang/result` menerima `{ keputusan, nilaiDp1, nilaiDp2, nilaiPengujiUtama, nilaiPengujiAnggota, catatanRevisi? }`. DP 1 mengesahkan berita acara dan mengunci empat draft PP7 (0–100).
- `POST /api/ujian/:caseId/sidang/revisi` -> `multipart/form-data` (`file`: PDF) -> uploads paperless Sidang revision.
- `POST /api/ujian/:caseId/sidang/validate-revisi` menerima `{ role, approved, catatan? }`. AND5 menunggu persetujuan empat pihak.

### 5. External Simulator & System (`/api/external`)
- `GET /api/external/status/:mahasiswaId` -> `{ student, external }`
- `PATCH /api/external/simulator/:mahasiswaId` -> JSON `{ sksTotal?, krsSkripsiAktif?, bebasPerpus?, plagiasiPct? }` -> updates mock SIAKAD/Perpus/Plagiasi + writes audit log.
- `POST /api/external/reset-demo` mengatur ulang kasus dan akun contoh, lalu mengembalikan `{ message, cases }`. Akun hasil registrasi dan kasusnya tetap tersimpan.
- `GET /api/external/audit-logs` -> `{ logs }`
- `GET /api/external/schedules` -> `{ schedules }` (all scheduled Sempro & Sidang slots across students for Prodi/Penguji).
