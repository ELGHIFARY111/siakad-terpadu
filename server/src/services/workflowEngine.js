import path from 'node:path';
import { PANEL_ROLES } from '../db/examPanel.js';

export const STAGE_INDEX_MAP = {
  INITIATION: 1,
  API_VALIDATION: 2,
  FORM_APPROVAL: 3,
  BAB13_GUIDANCE: 4,
  SEMPRO: 5,
  BAB45_RESEARCH: 6,
  SIDANG: 7,
  FINAL_GRADING: 8,
  COMPLETED: 9,
};

const ARCHIVE_THESIS_TITLES = [
  'Sistem Informasi Perpustakaan Digital Berbasis Web Menggunakan Laravel dan MySQL',
  'Implementasi Chatbot Layanan Akademik Mahasiswa Menggunakan Natural Language Processing',
  'Klasifikasi Sentimen Ulasan Layanan Publik Menggunakan IndoBERT dan Support Vector Machine',
  'Optimasi Penjadwalan Kuliah Menggunakan Algoritma Genetika di Fakultas Teknik',
];

const STOPWORDS = new Set([
  'dan',
  'atau',
  'yang',
  'untuk',
  'pada',
  'dengan',
  'di',
  'ke',
  'dari',
  'dalam',
  'sebagai',
  'terhadap',
  'oleh',
  'secara',
]);

export class WorkflowError extends Error {
  /**
   * @param {number} statusCode
   * @param {string} message
   * @param {Record<string, unknown>} [details]
   */
  constructor(statusCode, message, details = {}) {
    super(message);
    this.name = 'WorkflowError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function addHoursIso(hours) {
  return new Date(Date.now() + hours * 60 * 60 * 1000).toISOString();
}

function toFileUrl(filePath) {
  if (!filePath) return null;
  if (filePath.startsWith('/uploads/')) return filePath;
  return `/uploads/${path.basename(filePath)}`;
}

function toTriBool(val) {
  if (val === null || val === undefined) return null;
  return Boolean(val);
}

function extractFileMeta(input, { required = true } = {}) {
  if (!input) {
    if (required) {
      throw new WorkflowError(422, 'Dokumen PDF wajib diunggah');
    }
    return null;
  }

  const candidate = input.fileMeta || input.file || input;
  const fileName = candidate.fileName || candidate.originalname || candidate.filename;
  const filePath =
    candidate.filePath || candidate.path || (fileName ? `uploads/${fileName}` : null);
  const mimetype = candidate.mimetype;

  if (!fileName || !filePath) {
    if (required) {
      throw new WorkflowError(422, 'Dokumen PDF wajib diunggah');
    }
    return null;
  }

  const isPdfMime = !mimetype || mimetype === 'application/pdf';
  const isPdfExt = fileName.toLowerCase().endsWith('.pdf');
  if (!isPdfMime || !isPdfExt) {
    throw new WorkflowError(422, 'Format file harus PDF (.pdf)');
  }

  return { fileName, filePath };
}

function parseScore(value, label) {
  if (value === null || value === undefined || value === '') {
    throw new WorkflowError(422, `${label} wajib diisi dengan rentang nilai 0-100`);
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    throw new WorkflowError(422, `${label} harus berupa angka antara 0 hingga 100`);
  }
  return num;
}

function tokenizeTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOPWORDS.has(token));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Compute deterministic percentage title similarity against other active/past titles.
 * @param {import('better-sqlite3').Database} db
 * @param {number} caseId
 * @param {string} judul
 * @returns {number}
 */
export function computeTitleSimilarity(db, caseId, judul) {
  const normalizedTarget = String(judul || '').trim().toLowerCase();
  const targetTokens = tokenizeTitle(judul);

  const otherRows = db
    .prepare("SELECT judul FROM skripsi_cases WHERE id != ? AND judul IS NOT NULL AND TRIM(judul) != ''")
    .all(caseId);

  const corpus = [
    ...ARCHIVE_THESIS_TITLES,
    ...otherRows.map((row) => row.judul),
  ];

  let maxRatio = 0;
  for (const existingTitle of corpus) {
    if (existingTitle.trim().toLowerCase() === normalizedTarget) {
      return 100;
    }
    const ratio = jaccardSimilarity(targetTokens, tokenizeTitle(existingTitle));
    if (ratio > maxRatio) {
      maxRatio = ratio;
    }
  }

  return maxRatio === 0 ? 5 : Math.round(maxRatio * 100);
}

/**
 * Map numeric thesis final score (0-100) to UTM letter grade.
 * @param {number} score
 * @returns {string}
 */
export function mapLetterGrade(score) {
  if (score >= 80) return 'A';
  if (score >= 75) return 'B+';
  if (score >= 70) return 'B';
  if (score >= 65) return 'C+';
  if (score >= 60) return 'C';
  return 'D';
}

/**
 * Insert an immutable BPMN/BPI audit log record.
 */
export function appendAuditLog(
  db,
  { caseId = null, actorRole, actorName, actionType, bpmnElement, bpiPrinciple, message, metadata = {} }
) {
  db.prepare(
    `INSERT INTO audit_logs (
      case_id, actor_role, actor_name, action_type, bpmn_element, bpi_principle, message, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    caseId,
    actorRole,
    actorName,
    actionType,
    bpmnElement,
    bpiPrinciple,
    message,
    JSON.stringify(metadata),
    nowIso()
  );
}

function getCaseRowOrThrow(db, caseId) {
  const row = db.prepare('SELECT * FROM skripsi_cases WHERE id = ?').get(caseId);
  if (!row) {
    throw new WorkflowError(404, `Kasus skripsi dengan id ${caseId} tidak ditemukan`);
  }
  return row;
}

function assertCaseStage(caseRow, expectedStage, allowedStatuses) {
  if (caseRow.current_stage !== expectedStage) {
    throw new WorkflowError(
      400,
      `Aksi ini hanya valid pada tahap ${expectedStage} (tahap saat ini: ${caseRow.current_stage})`
    );
  }
  if (allowedStatuses && !allowedStatuses.includes(caseRow.stage_status)) {
    throw new WorkflowError(
      400,
      `Status tahap saat ini (${caseRow.stage_status}) tidak mengizinkan aksi ini`
    );
  }
}

function getActorDisplayName(db, role, fallbackName) {
  const row = db.prepare('SELECT name FROM users WHERE role = ? ORDER BY id ASC LIMIT 1').get(role);
  return row?.name ?? fallbackName;
}

function getCaseParticipantName(db, caseRow, role) {
  const userIdMap = {
    mahasiswa: caseRow.mahasiswa_id,
    dosen_wali: caseRow.dosen_wali_id,
    dospem_lain: caseRow.dospem_lain_id,
    penguji: caseRow.penguji_id,
  };
  const targetId = userIdMap[role];
  if (targetId) {
    const user = db.prepare('SELECT name FROM users WHERE id = ?').get(targetId);
    if (user?.name) return user.name;
  }
  return getActorDisplayName(db, role, role);
}

function mapUserSummary(userRow, includeQuota = false) {
  if (!userRow) return null;
  const base = {
    id: userRow.id,
    name: userRow.name,
    nip: userRow.nidn_or_nim,
  };
  if (includeQuota) {
    base.kuotaTerpakai = userRow.kuota_terpakai;
    base.kuotaMaks = userRow.kuota_maks;
  }
  return base;
}

const PANEL_ID_COLUMNS = {
  dp1: 'ketua_penguji_id',
  dp2: 'dp2_id',
  penguji_utama: 'penguji_utama_id',
  penguji_anggota: 'penguji_anggota_id',
};

export function examPanel(db, row) {
  const get = db.prepare('SELECT id, name, role FROM users WHERE id = ?');
  return Object.fromEntries(PANEL_ROLES.map((role) => [role, get.get(row[PANEL_ID_COLUMNS[role]] ?? null) ?? null]));
}

function readAdvisorPosition(payload, row) {
  if (payload?.posisi_dosen_wali !== undefined) {
    if (payload.posisi_dosen_wali === 'DP1') return 'Dospem 1';
    if (payload.posisi_dosen_wali === 'DP2') return 'Dospem 2';
    throw new WorkflowError(422, 'Posisi Dosen Wali harus DP1 atau DP2');
  }
  if (payload?.posisiWali != null) return payload.posisiWali;
  if (row.dospem_lain_id != null) return row.posisi_wali;
  throw new WorkflowError(422, 'Pilih posisi Dosen Wali sebelum menetapkan pasangan pembimbing');
}

function requirePanelRole(session, role, actorId) {
  if (!PANEL_ROLES.includes(role)) {
    throw new WorkflowError(422, 'Peran majelis tidak valid');
  }
  if (actorId !== undefined && session[PANEL_ID_COLUMNS[role]] !== actorId) {
    throw new WorkflowError(403, 'Akun Anda tidak menempati peran ini pada sesi ujian');
  }
}

function normalizePanelRole(caseRow, role) {
  if (role === 'dosen_wali') return caseRow.posisi_dosen_wali === 'DP1' ? 'dp1' : 'dp2';
  if (role === 'dospem_lain') return caseRow.posisi_dosen_wali === 'DP1' ? 'dp2' : 'dp1';
  return role === 'penguji' ? 'penguji_utama' : role;
}

/**
 * Fetch and hydrate a single SkripsiCaseDTO matching docs/api-contract.md.
 * @param {import('better-sqlite3').Database} db
 * @param {number} caseId
 * @returns {object|null}
 */
export function getEnrichedCase(db, caseId) {
  const c = db.prepare('SELECT * FROM skripsi_cases WHERE id = ?').get(caseId);
  if (!c) return null;

  const getUser = db.prepare('SELECT * FROM users WHERE id = ?');
  const mahasiswaRow = getUser.get(c.mahasiswa_id);
  const dosenWaliRow = c.dosen_wali_id ? getUser.get(c.dosen_wali_id) : null;
  const dospemLainRow = c.dospem_lain_id ? getUser.get(c.dospem_lain_id) : null;
  const pengujiRow = c.penguji_id ? getUser.get(c.penguji_id) : null;

  const extRow = db
    .prepare('SELECT * FROM external_student_records WHERE mahasiswa_id = ?')
    .get(c.mahasiswa_id);

  const bimbinganRows = db
    .prepare('SELECT * FROM bimbingan_logs WHERE case_id = ? ORDER BY id ASC')
    .all(c.id);

  const ujianRows = db
    .prepare(
      `SELECT u.*, p.name AS penguji_name
       FROM ujian_sessions u
       LEFT JOIN users p ON p.id = u.penguji_id
       WHERE u.case_id = ?
       ORDER BY u.id ASC`
    )
    .all(c.id);

  const auditRows = db
    .prepare('SELECT * FROM audit_logs WHERE case_id = ? ORDER BY id DESC')
    .all(c.id);

  return {
    id: c.id,
    mahasiswaId: c.mahasiswa_id,
    mahasiswa: {
      id: mahasiswaRow.id,
      name: mahasiswaRow.name,
      nim: mahasiswaRow.nidn_or_nim,
      isDemo: Boolean(mahasiswaRow.is_demo),
      prodi: mahasiswaRow.prodi,
    },
    jalur: c.jalur,
    currentStage: c.current_stage,
    stageNumber: STAGE_INDEX_MAP[c.current_stage],
    stageStatus: c.stage_status,
    dosenWali: mapUserSummary(dosenWaliRow),
    posisiWali: c.posisi_wali,
    posisiDosenWali: c.dospem_lain_id ? c.posisi_dosen_wali : null,
    majelis: examPanel(db, c.dospem_lain_id ? c : { ...c, ketua_penguji_id: null, dp2_id: null }),
    dospemLain: mapUserSummary(dospemLainRow, true),
    penguji: mapUserSummary(pengujiRow),
    topik: c.topik ?? '',
    judul: c.judul ?? '',
    abstrak: c.abstrak ?? '',
    similarityPct: c.similarity_pct ?? 0,
    kuotaOk: Boolean(c.kuota_ok),
    external: {
      sksTotal: extRow?.sks_total ?? 0,
      krsSkripsiAktif: Boolean(extRow?.krs_skripsi_aktif),
      bebasPerpus: Boolean(extRow?.bebas_perpus),
      plagiasiPct: extRow?.plagiasi_pct ?? 0,
    },
    mbkm: {
      fileName: c.mbkm_file_name ?? null,
      fileUrl: toFileUrl(c.mbkm_file_path),
      rubrikAutoOk: Boolean(c.mbkm_rubrik_ok),
      prodiApproved: Boolean(c.mbkm_prodi_approved),
    },
    apiValidation: {
      validated: Boolean(c.api_validated),
      failReason: c.api_fail_reason ?? null,
    },
    formApproval: {
      submitted: Boolean(c.form_submitted),
      waliApproved: toTriBool(c.wali_form_approved),
      dospemApproved: toTriBool(c.dospem_form_approved),
      catatanTolak: c.form_catatan_tolak ?? '',
      slaDeadline: c.form_sla_deadline ?? null,
    },
    bab13: {
      draftName: c.bab13_draft_name ?? null,
      draftUrl: toFileUrl(c.bab13_draft_path),
      waliValid: Boolean(c.bab13_wali_valid),
      dospemValid: Boolean(c.bab13_dospem_valid),
      revisiCatatan: c.bab13_revisi_catatan ?? '',
    },
    bab45: {
      draftName: c.bab45_draft_name ?? null,
      draftUrl: toFileUrl(c.bab45_draft_path),
      waliValid: Boolean(c.bab45_wali_valid),
      dospemValid: Boolean(c.bab45_dospem_valid),
      revisiCatatan: c.bab45_revisi_catatan ?? '',
    },
    bimbinganLogs: bimbinganRows.map((log) => ({
      id: log.id,
      tahap: log.tahap,
      tanggalBimbingan: log.tanggal_bimbingan,
      tanggalInput: log.tanggal_input,
      selisihHari: log.selisih_hari,
      tepatWaktu: Boolean(log.tepat_waktu),
      materi: log.materi,
      catatanDosen: log.catatan_dosen ?? '',
    })),
    ujianSessions: ujianRows.map((u) => ({
      id: u.id,
      jenis: u.jenis,
      attemptNo: u.attempt_no,
      status: u.status,
      majelis: examPanel(db, u),
      revisiDisetujui: Object.fromEntries(PANEL_ROLES.map((role) => [role, Boolean(u[`rev_${role}_ok`])])),
      draftNilai: Object.fromEntries(PANEL_ROLES.map((role) => [role, u[`nilai_${role}`]])),
      evaluasi: { penguji_utama: u.catatan_penguji_utama, penguji_anggota: u.catatan_penguji_anggota },
      tanggal: u.tanggal || null,
      jamSlot: u.jam_slot || null,
      ruang: u.ruang || null,
      pengujiName: u.penguji_name ?? null,
      naskahName: u.naskah_name ?? null,
      naskahUrl: toFileUrl(u.naskah_path),
      accDp1: toTriBool(u.acc_dp1),
      accDp2: toTriBool(u.acc_dp2),
      accProdi: toTriBool(u.acc_prodi),
      accWali: toTriBool(c.posisi_dosen_wali === 'DP1' ? u.acc_dp1 : u.acc_dp2),
      accDospem: toTriBool(c.posisi_dosen_wali === 'DP1' ? u.acc_dp2 : u.acc_dp1),
      accCatatan: u.acc_catatan ?? '',
      hasilKeputusan: u.hasil_keputusan ?? null,
      nilaiSempro: u.nilai_sempro ?? null,
      draftNilaiWali: u.draft_nilai_wali ?? null,
      draftNilaiDospem: u.draft_nilai_dospem ?? null,
      draftNilaiPenguji: u.draft_nilai_penguji ?? null,
      catatanRevisi: u.catatan_revisi ?? '',
      revisiFileName: u.revisi_file_name ?? null,
      revisiFileUrl: toFileUrl(u.revisi_file_path),
      pengujiRevOk: Boolean(u.rev_penguji_utama_ok),
      waliRevOk: Boolean(u[c.posisi_dosen_wali === 'DP1' ? 'rev_dp1_ok' : 'rev_dp2_ok']),
      dospemRevOk: Boolean(u[c.posisi_dosen_wali === 'DP1' ? 'rev_dp2_ok' : 'rev_dp1_ok']),
      revisiCatatanTolak: u.revisi_catatan_tolak ?? '',
    })),
    finalGrading: {
      docName: c.final_doc_name ?? null,
      docUrl: toFileUrl(c.final_doc_path),
      qrHash: c.qr_hash ?? null,
      qrGeneratedAt: c.qr_generated_at ?? null,
      sah: Object.fromEntries(PANEL_ROLES.map((role) => [role, Boolean(c[`sah_${role}`])])),
      nilaiWaliSah: Boolean(c[c.posisi_dosen_wali === 'DP1' ? 'sah_dp1' : 'sah_dp2']),
      nilaiDospemSah: Boolean(c[c.posisi_dosen_wali === 'DP1' ? 'sah_dp2' : 'sah_dp1']),
      nilaiPengujiSah: Boolean(c.sah_penguji_utama),
      slaDeadline: c.grading_sla_deadline ?? null,
      nilaiAkhirAngka: c.nilai_akhir_angka ?? null,
      nilaiAkhirHuruf: c.nilai_akhir_huruf ?? null,
      syncedSiakad: Boolean(c.synced_siakad),
      syncedSiakadAt: c.synced_siakad_at ?? null,
    },
    auditLogs: auditRows.map((a) => ({
      id: a.id,
      actorRole: a.actor_role,
      actorName: a.actor_name,
      actionType: a.action_type,
      bpmnElement: a.bpmn_element,
      bpiPrinciple: a.bpi_principle,
      message: a.message,
      createdAt: a.created_at,
    })),
  };
}

/**
 * List enriched SkripsiCaseDTO objects with optional filters.
 * @param {import('better-sqlite3').Database} db
 * @param {object} [filters]
 * @returns {object[]}
 */
export function listEnrichedCases(db, filters = {}) {
  const conditions = [];
  const params = [];

  if (filters.mahasiswaId !== undefined && filters.mahasiswaId !== null && filters.mahasiswaId !== '') {
    conditions.push('mahasiswa_id = ?');
    params.push(Number(filters.mahasiswaId));
  }
  if (filters.stage) {
    conditions.push('current_stage = ?');
    params.push(filters.stage);
  }
  if (filters.jalur) {
    conditions.push('jalur = ?');
    params.push(filters.jalur);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT id FROM skripsi_cases ${whereClause} ORDER BY id ASC`).all(...params);
  return rows.map((row) => getEnrichedCase(db, row.id));
}

/**
 * Stage 1: Initiate thesis track directly without SKS/KRS/Perpus checks.
 * Supports optional unified title/abstract submission in one step.
 */
export function initiateStage1(db, caseId, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'INITIATION', ['ACTIVE', 'WAITING_GATEWAY', 'REWORK_REQUIRED']);

  const {
    jalur,
    dospemLainId = payload?.dospem_lain_id ?? c.dospem_lain_id,
    topik,
    judul,
    abstrak,
  } = payload || {};
  const posisiWali = readAdvisorPosition(payload, c);

  if (!['Reguler', 'Skripsi Reguler', 'MBKM Riset'].includes(jalur)) {
    throw new WorkflowError(422, "Jalur harus 'Reguler', 'Skripsi Reguler', atau 'MBKM Riset'");
  }
  if (!['Dospem 1', 'Dospem 2'].includes(posisiWali)) {
    throw new WorkflowError(422, "Posisi Dosen Wali harus 'Dospem 1' atau 'Dospem 2'");
  }

  const resolvedTopik = String(topik || judul || '').trim();
  if (!resolvedTopik) {
    throw new WorkflowError(422, 'Topik atau judul skripsi wajib diisi');
  }

  const resolvedDospemId = Number(dospemLainId);
  const dospemRow = db
    .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'dospem_lain'")
    .get(resolvedDospemId);
  if (!dospemRow || resolvedDospemId === c.dosen_wali_id) {
    throw new WorkflowError(422, 'Dosen Pembimbing pasangan tidak valid');
  }

  const studentName = getCaseParticipantName(db, c, 'mahasiswa');
  const timestamp = nowIso();
  const hasUnifiedForm = Boolean(judul && String(judul).trim() && abstrak && String(abstrak).trim());

  if (jalur === 'MBKM Riset') {
    const file = extractFileMeta(payload, { required: true });
    db.prepare(
      `UPDATE skripsi_cases
       SET jalur = 'MBKM Riset',
           posisi_wali = ?,
           dospem_lain_id = ?,
           topik = ?,
           judul = COALESCE(NULLIF(?, ''), judul),
           abstrak = COALESCE(NULLIF(?, ''), abstrak),
           mbkm_file_path = ?,
           mbkm_file_name = ?,
           mbkm_rubrik_ok = 1,
           mbkm_prodi_approved = 0,
           current_stage = 'INITIATION',
           stage_status = 'WAITING_GATEWAY',
           updated_at = ?
       WHERE id = ?`
    ).run(
      posisiWali,
      resolvedDospemId,
      resolvedTopik,
      hasUnifiedForm ? String(judul).trim() : '',
      hasUnifiedForm ? String(abstrak).trim() : '',
      file.filePath,
      file.fileName,
      timestamp,
      caseId
    );

    appendAuditLog(db, {
      caseId,
      actorRole: 'mahasiswa',
      actorName: studentName,
      actionType: 'MBKM_INITIATE',
      bpmnElement: 'Pengajuan Jalur MBKM Riset',
      bpiPrinciple: 'Standardize',
      message: `Laporan konversi MBKM (${file.fileName}) diajukan; menunggu pengesahan 1-Klik Prodi.`,
      metadata: { jalur, fileName: file.fileName },
    });

    return getEnrichedCase(db, caseId);
  }

  db.prepare(
    `UPDATE skripsi_cases
     SET jalur = ?,
         posisi_wali = ?,
         dospem_lain_id = ?,
         topik = ?,
         mbkm_file_path = NULL,
         mbkm_file_name = NULL,
         mbkm_rubrik_ok = 0,
         mbkm_prodi_approved = 0,
         api_validated = 1,
         api_fail_reason = NULL,
         current_stage = 'FORM_APPROVAL',
         stage_status = 'ACTIVE',
         updated_at = ?
     WHERE id = ?`
  ).run(jalur, posisiWali, resolvedDospemId, resolvedTopik, timestamp, caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: 'REGULER_INITIATE',
    bpmnElement: 'Pengajuan Jalur Reguler',
    bpiPrinciple: 'Eliminate',
    message: `Inisiasi jalur ${jalur} berhasil bersama ${dospemRow.name}; langsung masuk tahap Persetujuan Judul.`,
    metadata: { jalur, dospemLainId: resolvedDospemId },
  });

  if (hasUnifiedForm) {
    return submitFormTerpadu(db, caseId, {
      judul,
      abstrak,
      posisi_dosen_wali: posisiWali === 'Dospem 2' ? 'DP2' : 'DP1',
      dospemLainId: resolvedDospemId,
    });
  }

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 1 (MBKM branch): Prodi 1-click equivalence approval -> FORM_APPROVAL directly.
 */
export function approveMbkmProdi(db, caseId, actorNameOrPayload) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'INITIATION', ['WAITING_GATEWAY', 'ACTIVE']);

  if (c.jalur !== 'MBKM Riset') {
    throw new WorkflowError(400, 'Pengesahan ekuivalensi MBKM hanya berlaku untuk jalur MBKM Riset');
  }
  if (!c.mbkm_rubrik_ok) {
    throw new WorkflowError(422, 'Mahasiswa belum mengunggah laporan konversi MBKM untuk pengecekan rubrik');
  }

  const actorName =
    (typeof actorNameOrPayload === 'object' ? actorNameOrPayload?.actorName : actorNameOrPayload) ||
    getActorDisplayName(db, 'prodi', 'Koordinator Skripsi Prodi IF');

  db.prepare(
    `UPDATE skripsi_cases
     SET mbkm_prodi_approved = 1,
         api_validated = 1,
         api_fail_reason = NULL,
         current_stage = 'FORM_APPROVAL',
         stage_status = 'ACTIVE',
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso(), caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'prodi',
    actorName,
    actionType: 'MBKM_PRODI_APPROVE',
    bpmnElement: 'Pengesahan Ekuivalensi MBKM (1-Klik)',
    bpiPrinciple: 'Simplify',
    message: 'Koordinator Prodi mengesahkan ekuivalensi MBKM Riset; langsung masuk Persetujuan Judul.',
  });

  if (c.judul && c.judul.trim() && c.abstrak && c.abstrak.trim() && c.dospem_lain_id) {
    return submitFormTerpadu(db, caseId, {
      judul: c.judul,
      abstrak: c.abstrak,
      posisiWali: c.posisi_wali,
      dospemLainId: c.dospem_lain_id,
    });
  }

  return getEnrichedCase(db, caseId);
}

/**
 * Legacy Stage 2 hook kept as automatic pass-through (no SKS/KRS/Perpus checks).
 */
export function validateApiStage2(db, caseId) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'API_VALIDATION', ['ACTIVE', 'GATEWAY_BLOCKED', 'WAITING_GATEWAY']);

  const systemName = getActorDisplayName(db, 'sistem', 'Admin Sistem SISRI UTM');

  db.prepare(
    `UPDATE skripsi_cases
     SET api_validated = 1,
         api_fail_reason = NULL,
         current_stage = 'FORM_APPROVAL',
         stage_status = 'ACTIVE',
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso(), caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'sistem',
    actorName: systemName,
    actionType: 'API_VALIDATION_PASSED',
    bpmnElement: 'Penerusan Otomatis Tanpa Validasi SKS',
    bpiPrinciple: 'Eliminate',
    message: 'Kasus diteruskan langsung ke tahap Persetujuan Judul tanpa hambatan validasi SKS/KRS/Perpus.',
  });

  return {
    passed: true,
    missingPrerequisites: [],
    caseData: getEnrichedCase(db, caseId),
  };
}

/**
 * Stage 3: Submit or resubmit 1 Form Terpadu, running similarity (<25%) & quota check + 72h SLA.
 */
export function submitFormTerpadu(db, caseId, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'FORM_APPROVAL', ['ACTIVE', 'REWORK_REQUIRED', 'WAITING_GATEWAY']);

  const {
    judul,
    abstrak,
    dospemLainId = payload?.dospem_lain_id ?? c.dospem_lain_id,
  } = payload || {};
  const posisiWali = readAdvisorPosition(payload, c);

  if (!judul || !String(judul).trim()) {
    throw new WorkflowError(422, 'Usulan judul skripsi wajib diisi');
  }
  if (!abstrak || !String(abstrak).trim()) {
    throw new WorkflowError(422, 'Abstrak singkat wajib diisi');
  }
  if (!['Dospem 1', 'Dospem 2'].includes(posisiWali)) {
    throw new WorkflowError(422, "Posisi Dosen Wali harus 'Dospem 1' atau 'Dospem 2'");
  }

  const resolvedDospemId = Number(dospemLainId);
  const dospemRow = db
    .prepare("SELECT * FROM users WHERE id = ? AND role = 'dospem_lain'")
    .get(resolvedDospemId);
  if (!dospemRow || resolvedDospemId === c.dosen_wali_id) {
    throw new WorkflowError(422, 'Dosen Pembimbing pasangan tidak ditemukan');
  }

  const studentName = getCaseParticipantName(db, c, 'mahasiswa');
  const trimmedJudul = String(judul).trim();
  const trimmedAbstrak = String(abstrak).trim();

  if (dospemRow.kuota_terpakai >= dospemRow.kuota_maks) {
    db.prepare('UPDATE skripsi_cases SET kuota_ok = 0, updated_at = ? WHERE id = ?').run(nowIso(), caseId);
    appendAuditLog(db, {
      caseId,
      actorRole: 'sistem',
      actorName: 'Admin Sistem SISRI UTM',
      actionType: 'FORM_QUOTA_BLOCKED',
      bpmnElement: 'Service Task (Cek Kuota Bimbingan)',
      bpiPrinciple: 'Control',
      message: `Pengajuan ditolak otomatis karena kuota ${dospemRow.name} penuh (${dospemRow.kuota_terpakai}/${dospemRow.kuota_maks}).`,
    });
    throw new WorkflowError(
      422,
      `Kuota bimbingan ${dospemRow.name} sudah penuh (${dospemRow.kuota_terpakai}/${dospemRow.kuota_maks})`,
      { kuotaOk: false }
    );
  }

  const similarityPct = computeTitleSimilarity(db, caseId, trimmedJudul);
  if (similarityPct >= 75) {
    db.prepare(
      'UPDATE skripsi_cases SET similarity_pct = ?, kuota_ok = 1, updated_at = ? WHERE id = ?'
    ).run(similarityPct, nowIso(), caseId);
    appendAuditLog(db, {
      caseId,
      actorRole: 'sistem',
      actorName: 'Admin Sistem SISRI UTM',
      actionType: 'FORM_SIMILARITY_BLOCKED',
      bpmnElement: 'Cek Kemiripan Judul (< 75%)',
      bpiPrinciple: 'Control',
      message: `Judul ditolak karena sangat mirip dengan arsip (${similarityPct}%, batas < 75%).`,
      metadata: { similarityPct },
    });
    throw new WorkflowError(
      422,
      `Kemiripan judul terdeteksi ${similarityPct}% (terlalu mirip dengan judul yang sudah ada). Harap ubah usulan judul.`,
      { similarityPct }
    );
  }

  const slaDeadline = addHoursIso(72);
  db.prepare(
    `UPDATE skripsi_cases
     SET judul = ?,
         abstrak = ?,
         posisi_wali = ?,
         dospem_lain_id = ?,
         similarity_pct = ?,
         kuota_ok = 1,
         form_submitted = 1,
         wali_form_approved = NULL,
         dospem_form_approved = NULL,
         form_catatan_tolak = '',
         form_sla_deadline = ?,
         stage_status = 'WAITING_GATEWAY',
         updated_at = ?
     WHERE id = ?`
  ).run(
    trimmedJudul,
    trimmedAbstrak,
    posisiWali,
    resolvedDospemId,
    similarityPct,
    slaDeadline,
    nowIso(),
    caseId
  );

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: 'FORM_TERPADU_SUBMIT',
    bpmnElement: 'Parallel Gateway (AND1) — 1 Form Terpadu',
    bpiPrinciple: 'Simplify',
    message: `1 Form Terpadu dikirim (kemiripan judul ${similarityPct}%, kuota tersedia). SLA Approval 72 jam aktif.`,
    metadata: { similarityPct, slaDeadline },
  });

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 3: AND1 parallel approval by dosen_wali and dospem_lain, or rework loop on reject.
 */
export function approveFormParallel(db, caseId, { role, approved, catatan = '' }) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'FORM_APPROVAL', ['WAITING_GATEWAY', 'ACTIVE']);

  if (!c.form_submitted) {
    throw new WorkflowError(422, 'Mahasiswa belum mengirimkan 1 Form Terpadu');
  }
  if (!['dosen_wali', 'dospem_lain'].includes(role)) {
    throw new WorkflowError(422, "Role approval form harus 'dosen_wali' atau 'dospem_lain'");
  }
  if (typeof approved !== 'boolean') {
    throw new WorkflowError(422, 'Nilai approved harus berupa boolean');
  }

  const actorName = getCaseParticipantName(db, c, role);
  const col = role === 'dosen_wali' ? 'wali_form_approved' : 'dospem_form_approved';

  if (!approved) {
    const rejectNote = String(catatan || 'Usulan judul atau abstrak perlu diperbaiki');
    db.prepare(
      `UPDATE skripsi_cases
       SET ${col} = 0,
           form_catatan_tolak = ?,
           stage_status = 'REWORK_REQUIRED',
           updated_at = ?
       WHERE id = ?`
    ).run(rejectNote, nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: 'FORM_REJECTED',
      bpmnElement: 'Gateway XOR (Approval Form)',
      bpiPrinciple: 'Control',
      message: `${actorName} meminta perbaikan Form Terpadu: ${rejectNote}`,
      metadata: { role, catatan: rejectNote },
    });

    return getEnrichedCase(db, caseId);
  }

  db.prepare(`UPDATE skripsi_cases SET ${col} = 1, updated_at = ? WHERE id = ?`).run(nowIso(), caseId);
  const updatedRow = getCaseRowOrThrow(db, caseId);
  const bothApproved = updatedRow.wali_form_approved === 1 && updatedRow.dospem_form_approved === 1;

  if (bothApproved) {
    db.prepare(
      `UPDATE skripsi_cases
       SET current_stage = 'BAB13_GUIDANCE',
           stage_status = 'ACTIVE',
           form_catatan_tolak = '',
           updated_at = ?
       WHERE id = ?`
    ).run(nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: 'FORM_AND1_COMPLETED',
      bpmnElement: 'Parallel Gateway Join (AND1)',
      bpiPrinciple: 'Parallelize',
      message: `Approval paralel AND1 lengkap (${actorName} menyetujui). Lanjut ke Tahap 4 Bimbingan Bab 1-3.`,
    });
  } else {
    db.prepare(
      `UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY', updated_at = ? WHERE id = ?`
    ).run(nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: 'FORM_PARTIAL_APPROVE',
      bpmnElement: 'Parallel Gateway (AND1)',
      bpiPrinciple: 'Parallelize',
      message: `${actorName} menyetujui Form Terpadu; menunggu persetujuan pasangan pembimbing.`,
    });
  }

  return getEnrichedCase(db, caseId);
}

function resolveBimbinganStageMeta(tahap, currentStage) {
  const resolvedTahap =
    tahap || (currentStage === 'BAB45_RESEARCH' ? 'BAB45' : 'BAB13');

  if (!['BAB13', 'BAB45'].includes(resolvedTahap)) {
    throw new WorkflowError(422, "Tahap bimbingan harus 'BAB13' atau 'BAB45'");
  }
  const expectedStage = resolvedTahap === 'BAB13' ? 'BAB13_GUIDANCE' : 'BAB45_RESEARCH';
  const prefix = resolvedTahap === 'BAB13' ? 'bab13' : 'bab45';
  const nextStage = resolvedTahap === 'BAB13' ? 'SEMPRO' : 'SIDANG';
  const gatewayLabel = resolvedTahap === 'BAB13' ? 'AND2' : 'AND4';
  return { resolvedTahap, expectedStage, prefix, nextStage, gatewayLabel };
}

function insertGuidanceLogRow(db, caseId, studentName, { tahap, tanggalBimbingan, tanggalInput, materi, catatanDosen = '' }) {
  if (!tanggalBimbingan || !materi || !String(materi).trim()) {
    throw new WorkflowError(422, 'Tanggal bimbingan dan materi bimbingan wajib diisi');
  }

  const effectiveInputDate = tanggalInput || nowIso().slice(0, 10);
  const startMs = Date.parse(`${String(tanggalBimbingan).slice(0, 10)}T00:00:00Z`);
  const endMs = Date.parse(`${String(effectiveInputDate).slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    throw new WorkflowError(422, 'Format tanggal bimbingan/input tidak valid (gunakan YYYY-MM-DD)');
  }

  const selisihHari = Math.max(0, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
  const tepatWaktu = selisihHari <= 3 ? 1 : 0;

  db.prepare(
    `INSERT INTO bimbingan_logs (
      case_id, tahap, tanggal_bimbingan, tanggal_input, selisih_hari, tepat_waktu, materi, catatan_dosen, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    caseId,
    tahap,
    String(tanggalBimbingan).slice(0, 10),
    String(effectiveInputDate).slice(0, 10),
    selisihHari,
    tepatWaktu,
    String(materi).trim(),
    String(catatanDosen || ''),
    studentName,
    nowIso()
  );

  return { selisihHari, tepatWaktu: Boolean(tepatWaktu) };
}

/**
 * Stage 4 / Stage 6: Upload draft PDF (Bab 1-3 or Bab 4-5) and optionally add initial log.
 */
export function uploadBimbinganDraft(db, caseId, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  const { resolvedTahap, expectedStage, prefix } = resolveBimbinganStageMeta(
    payload?.tahap,
    c.current_stage
  );
  assertCaseStage(c, expectedStage, ['ACTIVE', 'WAITING_GATEWAY', 'REWORK_REQUIRED']);

  const file = extractFileMeta(payload, { required: true });
  const studentName = getCaseParticipantName(db, c, 'mahasiswa');

  db.prepare(
    `UPDATE skripsi_cases
     SET ${prefix}_draft_path = ?,
         ${prefix}_draft_name = ?,
         ${prefix}_wali_valid = 0,
         ${prefix}_dospem_valid = 0,
         ${prefix}_revisi_catatan = '',
         stage_status = 'WAITING_GATEWAY',
         updated_at = ?
     WHERE id = ?`
  ).run(file.filePath, file.fileName, nowIso(), caseId);

  if (payload?.tanggalBimbingan && payload?.materi) {
    insertGuidanceLogRow(db, caseId, studentName, {
      tahap: resolvedTahap,
      tanggalBimbingan: payload.tanggalBimbingan,
      tanggalInput: payload.tanggalInput,
      materi: payload.materi,
      catatanDosen: payload.catatanDosen || '',
    });
  }

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: `${resolvedTahap}_DRAFT_UPLOAD`,
    bpmnElement: `Task: Unggah Draf ${resolvedTahap === 'BAB13' ? 'Bab 1-3' : 'Bab 4-5'}`,
    bpiPrinciple: 'Standardize',
    message: `Draf ${resolvedTahap} (${file.fileName}) diunggah; menunggu One-Click Validation dosen pembimbing.`,
    metadata: { tahap: resolvedTahap, fileName: file.fileName },
  });

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 4 / Stage 6: Record digital guidance log enforcing <= 3 days input SLA check.
 */
export function addBimbinganLog(db, caseId, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  const { resolvedTahap, expectedStage } = resolveBimbinganStageMeta(
    payload?.tahap,
    c.current_stage
  );
  assertCaseStage(c, expectedStage, ['ACTIVE', 'WAITING_GATEWAY', 'REWORK_REQUIRED']);

  const studentName = getCaseParticipantName(db, c, 'mahasiswa');
  const { selisihHari, tepatWaktu } = insertGuidanceLogRow(db, caseId, studentName, {
    tahap: resolvedTahap,
    tanggalBimbingan: payload?.tanggalBimbingan,
    tanggalInput: payload?.tanggalInput,
    materi: payload?.materi,
    catatanDosen: payload?.catatanDosen || '',
  });

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: 'BIMBINGAN_LOG_ADDED',
    bpmnElement: 'Task: Log Bimbingan Digital (Control <= 3 Hari)',
    bpiPrinciple: 'Control',
    message: `Log bimbingan ${resolvedTahap} dicatat (selisih ${selisihHari} hari: ${tepatWaktu ? 'Tepat Waktu' : 'Melebihi Batas > 3 Hari'}).`,
    metadata: { tahap: resolvedTahap, selisihHari, tepatWaktu },
  });

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 4 (AND2) & Stage 6 (AND4): One-Click parallel validation or rework request.
 */
export function validateBimbinganParallel(db, caseId, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  const { resolvedTahap, expectedStage, prefix, nextStage, gatewayLabel } =
    resolveBimbinganStageMeta(payload?.tahap, c.current_stage);
  assertCaseStage(c, expectedStage, ['WAITING_GATEWAY', 'ACTIVE']);

  if (!c[`${prefix}_draft_path`]) {
    throw new WorkflowError(422, `Mahasiswa belum mengunggah draf ${resolvedTahap} untuk divalidasi`);
  }

  const { role, approved, catatan = '' } = payload || {};
  if (!['dosen_wali', 'dospem_lain'].includes(role)) {
    throw new WorkflowError(422, "Role validasi bimbingan harus 'dosen_wali' atau 'dospem_lain'");
  }
  if (typeof approved !== 'boolean') {
    throw new WorkflowError(422, 'Nilai approved harus berupa boolean');
  }

  const actorName = getCaseParticipantName(db, c, role);
  const col = role === 'dosen_wali' ? `${prefix}_wali_valid` : `${prefix}_dospem_valid`;

  if (!approved) {
    const note = String(catatan || `Draf ${resolvedTahap} memerlukan revisi`);
    db.prepare(
      `UPDATE skripsi_cases
       SET ${col} = 0,
           ${prefix}_revisi_catatan = ?,
           stage_status = 'REWORK_REQUIRED',
           updated_at = ?
       WHERE id = ?`
    ).run(note, nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${resolvedTahap}_REVISION_REQUESTED`,
      bpmnElement: `Parallel Gateway (${gatewayLabel})`,
      bpiPrinciple: 'Control',
      message: `${actorName} meminta revisi draf ${resolvedTahap}: ${note}`,
      metadata: { tahap: resolvedTahap, role, catatan: note },
    });

    return getEnrichedCase(db, caseId);
  }

  db.prepare(`UPDATE skripsi_cases SET ${col} = 1, updated_at = ? WHERE id = ?`).run(nowIso(), caseId);
  const refreshed = getCaseRowOrThrow(db, caseId);
  const bothValid =
    refreshed[`${prefix}_wali_valid`] === 1 && refreshed[`${prefix}_dospem_valid`] === 1;

  if (bothValid) {
    db.prepare(
      `UPDATE skripsi_cases
       SET current_stage = ?,
           stage_status = 'ACTIVE',
           ${prefix}_revisi_catatan = '',
           updated_at = ?
       WHERE id = ?`
    ).run(nextStage, nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${resolvedTahap}_${gatewayLabel}_COMPLETED`,
      bpmnElement: `Parallel Gateway Join (${gatewayLabel})`,
      bpiPrinciple: 'Parallelize',
      message: `One-Click Validation ${gatewayLabel} (${resolvedTahap}) selesai oleh kedua dosen; lanjut ke ${nextStage}.`,
    });
  } else {
    db.prepare(
      `UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY', updated_at = ? WHERE id = ?`
    ).run(nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${resolvedTahap}_PARTIAL_VALIDATED`,
      bpmnElement: `Parallel Gateway (${gatewayLabel})`,
      bpiPrinciple: 'Parallelize',
      message: `${actorName} memvalidasi draf ${resolvedTahap}; menunggu pasangan pembimbing.`,
    });
  }

  return getEnrichedCase(db, caseId);
}

function submitExamRegistration(db, caseId, jenis, fileMeta, { requireAcc = false } = {}) {
  return db.transaction(() => insertExamApplication(db, caseId, jenis, fileMeta, { requireAcc })).immediate();
}

function insertExamApplication(db, caseId, jenis, fileMeta, { requireAcc = false } = {}) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, jenis, ['ACTIVE', 'REWORK_REQUIRED', 'GATEWAY_BLOCKED']);

  const activeSession = db
    .prepare(
      "SELECT id, status FROM ujian_sessions WHERE case_id = ? AND jenis = ? AND status IN ('PENDING_ACC', 'READY_TO_SCHEDULE', 'SCHEDULED', 'REVISI', 'LULUS', 'COMPLETED')"
    )
    .get(caseId, jenis);
  if (activeSession) {
    throw new WorkflowError(
      409,
      `Sudah ada sesi ${jenis} aktif dengan status ${activeSession.status}`
    );
  }

  const file = extractFileMeta(fileMeta, { required: true });
  const studentName = getCaseParticipantName(db, c, 'mahasiswa');
  const initialStatus = requireAcc ? 'PENDING_ACC' : 'READY_TO_SCHEDULE';
  const accVal = requireAcc ? null : 1;

  const rejectedSession = db
    .prepare(
      "SELECT * FROM ujian_sessions WHERE case_id = ? AND jenis = ? AND status = 'REJECTED_ACC' ORDER BY id DESC LIMIT 1"
    )
    .get(caseId, jenis);

  if (rejectedSession) {
    db.prepare(
      `UPDATE ujian_sessions
       SET status = ?,
           naskah_path = ?,
           naskah_name = ?,
           acc_dp1 = ?,
           acc_dp2 = ?,
           acc_prodi = ?,
           acc_catatan = '',
           ketua_penguji_id = ?,
           dp2_id = ?
       WHERE id = ?`
    ).run(
      initialStatus,
      file.filePath,
      file.fileName,
      accVal,
      accVal,
      accVal,
      c.dp1_id,
      c.dp2_id,
      rejectedSession.id
    );
  } else {
    const prevCountRow = db
      .prepare('SELECT COUNT(*) AS total FROM ujian_sessions WHERE case_id = ? AND jenis = ?')
      .get(caseId, jenis);
    const attemptNo = (prevCountRow?.total ?? 0) + 1;

    db.prepare(
      `INSERT INTO ujian_sessions (
        case_id, jenis, attempt_no, status, tanggal, jam_slot, ruang, penguji_id,
        naskah_path, naskah_name, acc_dp1, acc_dp2, acc_prodi, acc_catatan, created_at,
        ketua_penguji_id, dp2_id, penguji_utama_id, penguji_anggota_id
      ) VALUES (?, ?, ?, ?, '', '', '', NULL, ?, ?, ?, ?, ?, '', ?, ?, ?, NULL, NULL)`
    ).run(
      caseId,
      jenis,
      attemptNo,
      initialStatus,
      file.filePath,
      file.fileName,
      accVal,
      accVal,
      accVal,
      nowIso(),
      c.dp1_id,
      c.dp2_id
    );
  }

  db.prepare(
    `UPDATE skripsi_cases
     SET stage_status = 'WAITING_GATEWAY',
         updated_at = ?
     WHERE id = ?`
  ).run(nowIso(), caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: `${jenis}_SUBMITTED`,
    bpmnElement: requireAcc ? `Pengajuan ${jenis} (Menunggu ACC)` : `Pendaftaran ${jenis} (Antrean Jadwal)`,
    bpiPrinciple: 'Control',
    message: requireAcc
      ? `${studentName} mengajukan ${jenis} (${file.fileName}); menunggu ACC pembimbing sebelum penjadwalan Prodi.`
      : `${studentName} mendaftar ${jenis} (${file.fileName}); masuk antrean penjadwalan Prodi.`,
    metadata: { jenis, fileName: file.fileName, status: initialStatus },
  });

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 5: Submit Sempro proposal -> enters PENDING_ACC (requires advisor ACC before scheduling).
 */
export function registerSempro(db, caseId, fileMeta) {
  return submitExamRegistration(db, caseId, 'SEMPRO', fileMeta, { requireAcc: true });
}

/**
 * Stage 5 ACC Gate: DP1, DP2, and Koordinator Prodi approve Sempro application -> READY_TO_SCHEDULE.
 */
export function accSempro(db, caseId, { role: suppliedRole, actorId, approved, catatan = '' } = {}) {
  return db.transaction(() => {
    const c = getCaseRowOrThrow(db, caseId);
    assertCaseStage(c, 'SEMPRO', ['WAITING_GATEWAY', 'ACTIVE', 'REWORK_REQUIRED']);

    const session = db
      .prepare(
        "SELECT * FROM ujian_sessions WHERE case_id = ? AND jenis = 'SEMPRO' AND status = 'PENDING_ACC' ORDER BY id DESC LIMIT 1"
      )
      .get(caseId);
    if (!session) {
      throw new WorkflowError(422, 'Tidak ditemukan pengajuan Sempro yang sedang menunggu ACC pembimbing atau Koorprodi');
    }

    const isProdiRole = suppliedRole === 'prodi' || suppliedRole === 'koorprodi';
    const role = isProdiRole ? 'prodi' : normalizePanelRole(c, suppliedRole);
    if (!['dp1', 'dp2', 'prodi'].includes(role)) {
      throw new WorkflowError(
        403,
        'ACC Sempro hanya dapat dilakukan oleh Dosen Pembimbing (DP 1 / DP 2) atau Koordinator Prodi'
      );
    }

    let actorName;
    if (role === 'prodi') {
      if (actorId !== undefined) {
        const prodiUser = db
          .prepare("SELECT id, name FROM users WHERE id = ? AND role = 'prodi'")
          .get(actorId);
        if (!prodiUser) {
          throw new WorkflowError(403, 'Akun Anda tidak memiliki akses Koordinator Prodi untuk ACC Sempro');
        }
        actorName = prodiUser.name;
      } else {
        actorName = getActorDisplayName(db, 'prodi', 'Koordinator Skripsi Prodi IF');
      }
    } else {
      requirePanelRole(session, role, actorId);
      actorName = examPanel(db, session)[role]?.name ?? role;
    }

    if (typeof approved !== 'boolean') {
      throw new WorkflowError(422, 'Nilai approved harus berupa boolean');
    }

    const col = role === 'prodi' ? 'acc_prodi' : role === 'dp1' ? 'acc_dp1' : 'acc_dp2';

    if (!approved) {
      const note = String(catatan || 'Pengajuan Sempro perlu diperbaiki sebelum dijadwalkan').trim();
      db.prepare(
        `UPDATE ujian_sessions
         SET ${col} = 0,
             acc_catatan = ?,
             status = 'REJECTED_ACC'
         WHERE id = ?`
      ).run(note, session.id);

      db.prepare(
        `UPDATE skripsi_cases
         SET stage_status = 'REWORK_REQUIRED',
             updated_at = ?
         WHERE id = ?`
      ).run(nowIso(), caseId);

      appendAuditLog(db, {
        caseId,
        actorRole: role,
        actorName,
        actionType: 'SEMPRO_ACC_REJECTED',
        bpmnElement: 'ACC Pengajuan Sempro',
        bpiPrinciple: 'Control',
        message: `${actorName} mengembalikan pengajuan Sempro: ${note}`,
        metadata: { role, catatan: note },
      });

      return getEnrichedCase(db, caseId);
    }

    db.prepare(`UPDATE ujian_sessions SET ${col} = 1 WHERE id = ?`).run(session.id);
    const refreshed = db.prepare('SELECT * FROM ujian_sessions WHERE id = ?').get(session.id);
    const allApproved =
      refreshed.acc_dp1 === 1 && refreshed.acc_dp2 === 1 && refreshed.acc_prodi === 1;

    if (allApproved) {
      db.prepare(
        `UPDATE ujian_sessions
         SET status = 'READY_TO_SCHEDULE',
             acc_catatan = ''
         WHERE id = ?`
      ).run(session.id);

      db.prepare(
        `UPDATE skripsi_cases
         SET stage_status = 'WAITING_GATEWAY',
             updated_at = ?
         WHERE id = ?`
      ).run(nowIso(), caseId);

      appendAuditLog(db, {
        caseId,
        actorRole: role,
        actorName,
        actionType: 'SEMPRO_ACC_COMPLETE',
        bpmnElement: 'ACC Sempro Lengkap',
        bpiPrinciple: 'Parallelize',
        message: `Dospem 1, Dospem 2, dan Koordinator Prodi menyetujui pengajuan Sempro (${actorName}); siap dijadwalkan Prodi.`,
      });
    } else {
      db.prepare(
        `UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY', updated_at = ? WHERE id = ?`
      ).run(nowIso(), caseId);

      appendAuditLog(db, {
        caseId,
        actorRole: role,
        actorName,
        actionType: 'SEMPRO_ACC_PARTIAL',
        bpmnElement: 'ACC Sempro',
        bpiPrinciple: 'Parallelize',
        message: `${actorName} menyetujui pengajuan Sempro; menunggu ACC pihak lainnya.`,
      });
    }

    return getEnrichedCase(db, caseId);
  }).immediate();
}

function buildOccupiedScheduleIndex(db) {
  const occupiedRooms = new Set();
  const occupiedLecturers = new Set();
  const scheduled = db
    .prepare(
      `SELECT s.tanggal, s.jam_slot, s.ruang,
              COALESCE(s.penguji_utama_id, s.penguji_id) AS penguji_utama_id,
              s.penguji_anggota_id,
              COALESCE(s.ketua_penguji_id, c.dp1_id) AS ketua_penguji_id,
              COALESCE(s.dp2_id, c.dp2_id) AS dp2_id
       FROM ujian_sessions s
       JOIN skripsi_cases c ON c.id = s.case_id
       WHERE s.status = 'SCHEDULED'`
    )
    .all();

  for (const s of scheduled) {
    if (!s.tanggal || !s.jam_slot) continue;
    const slotKey = `${s.tanggal}|${String(s.jam_slot).trim().toLowerCase()}`;
    if (s.ruang) {
      occupiedRooms.add(`${slotKey}|${String(s.ruang).trim().toLowerCase()}`);
    }
    for (const lecturerId of [s.ketua_penguji_id, s.dp2_id, s.penguji_utama_id, s.penguji_anggota_id]) {
      if (lecturerId != null) {
        occupiedLecturers.add(`${slotKey}|${lecturerId}`);
      }
    }
  }
  return { occupiedRooms, occupiedLecturers };
}

function parseAndValidateManualAssignment(db, item, seenSessions, scheduleIndex) {
  const sessionId = Number(item?.sessionId);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    throw new WorkflowError(422, 'ID sesi ujian tidak valid untuk penjadwalan');
  }
  if (seenSessions.has(sessionId)) {
    throw new WorkflowError(422, `Sesi ujian #${sessionId} dikirim lebih dari satu kali dalam batch`);
  }
  seenSessions.add(sessionId);

  const row = db
    .prepare(
      `SELECT u.*, c.dp1_id, c.dp2_id, c.dosen_wali_id, c.dospem_lain_id
       FROM ujian_sessions u
       JOIN skripsi_cases c ON c.id = u.case_id
       WHERE u.id = ?`
    )
    .get(sessionId);
  if (!row || row.status !== 'READY_TO_SCHEDULE') {
    throw new WorkflowError(422, `Sesi ujian #${sessionId} tidak berada dalam antrean Siap Dijadwalkan`);
  }

  const tanggal = String(item?.tanggal || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    throw new WorkflowError(422, 'Tanggal ujian wajib dipilih dengan format YYYY-MM-DD');
  }
  const jamSlot = String(item?.jamSlot || '').trim();
  if (!jamSlot || jamSlot.length > 50) {
    throw new WorkflowError(422, 'Jam / slot waktu ujian wajib diisi (maksimal 50 karakter)');
  }
  const ruang = String(item?.ruang || '').trim();
  if (!ruang || ruang.length > 120) {
    throw new WorkflowError(422, 'Ruangan ujian wajib dipilih atau diisi (maksimal 120 karakter)');
  }

  const leadId = Number(item?.pengujiUtamaId ?? item?.pengujiId);
  const memberId = Number(item?.pengujiAnggotaId);
  if (!Number.isInteger(leadId) || leadId <= 0 || !Number.isInteger(memberId) || memberId <= 0) {
    throw new WorkflowError(422, 'Penguji Utama dan Penguji Anggota wajib dipilih untuk setiap pendaftar');
  }
  if (leadId === memberId) {
    throw new WorkflowError(422, 'Penguji Utama dan Penguji Anggota harus dua dosen yang berbeda');
  }

  const chairId = row.dp1_id ?? row.dosen_wali_id;
  const advisorId = row.dp2_id ?? row.dospem_lain_id;
  if ([chairId, advisorId].includes(leadId) || [chairId, advisorId].includes(memberId)) {
    throw new WorkflowError(422, 'Pembimbing mahasiswa tidak boleh merangkap sebagai dosen penguji');
  }

  const getUser = db.prepare('SELECT id, name, role FROM users WHERE id = ?');
  const lead = getUser.get(leadId);
  const member = getUser.get(memberId);
  if (!lead || lead.role !== 'penguji' || !member || member.role !== 'penguji') {
    throw new WorkflowError(422, 'Penguji Utama dan Penguji Anggota harus dipilih dari daftar dosen penguji');
  }

  const slotKey = `${tanggal}|${jamSlot.toLowerCase()}`;
  const roomKey = `${slotKey}|${ruang.toLowerCase()}`;
  if (scheduleIndex.occupiedRooms.has(roomKey)) {
    throw new WorkflowError(409, `Bentrok ruangan: ${ruang} sudah digunakan pada ${tanggal} pukul ${jamSlot}`);
  }

  const involvedLecturers = [chairId, advisorId, lead.id, member.id].filter(Boolean);
  for (const lecturerId of involvedLecturers) {
    if (scheduleIndex.occupiedLecturers.has(`${slotKey}|${lecturerId}`)) {
      const conflictUser = getUser.get(lecturerId);
      throw new WorkflowError(
        409,
        `Bentrok jadwal dosen: ${conflictUser?.name || `Dosen #${lecturerId}`} sudah terjadwal pada ${tanggal} ${jamSlot}`
      );
    }
  }

  scheduleIndex.occupiedRooms.add(roomKey);
  involvedLecturers.forEach((id) => scheduleIndex.occupiedLecturers.add(`${slotKey}|${id}`));

  return { row, tanggal, jamSlot, ruang, chairId, advisorId, lead, member };
}

/**
 * Prodi Manual Scheduler: Save Prodi's manual selections for rooms, dates, slots, and examiners
 * after checking all READY_TO_SCHEDULE registrants for conflicts.
 */
export function scheduleBatchExams(db, { assignments } = {}) {
  return db.transaction(() => {
    if (!Array.isArray(assignments) || assignments.length === 0) {
      throw new WorkflowError(
        422,
        'Pilih tanggal, jam, ruangan, serta Penguji Utama dan Penguji Anggota secara manual terlebih dahulu'
      );
    }

    const scheduleIndex = buildOccupiedScheduleIndex(db);
    const seenSessions = new Set();
    const validated = assignments.map((item) =>
      parseAndValidateManualAssignment(db, item, seenSessions, scheduleIndex)
    );

    const prodiName = getActorDisplayName(db, 'prodi', 'Koordinator Skripsi Prodi IF');
    const scheduledSessions = [];

    for (const { row, tanggal, jamSlot, ruang, chairId, advisorId, lead, member } of validated) {
      db.prepare(
        `UPDATE ujian_sessions
         SET status = 'SCHEDULED',
             tanggal = ?,
             jam_slot = ?,
             ruang = ?,
             penguji_id = ?,
             ketua_penguji_id = ?,
             dp2_id = ?,
             penguji_utama_id = ?,
             penguji_anggota_id = ?
         WHERE id = ?`
      ).run(tanggal, jamSlot, ruang, lead.id, chairId, advisorId, lead.id, member.id, row.id);

      db.prepare(
        `UPDATE skripsi_cases
         SET penguji_id = ?,
             penguji_anggota_id = ?,
             stage_status = 'WAITING_GATEWAY',
             updated_at = ?
         WHERE id = ?`
      ).run(lead.id, member.id, nowIso(), row.case_id);

      appendAuditLog(db, {
        caseId: row.case_id,
        actorRole: 'prodi',
        actorName: prodiName,
        actionType: `${row.jenis}_MANUAL_SCHEDULED`,
        bpmnElement: `Penjadwalan ${row.jenis} (Prodi)`,
        bpiPrinciple: 'Control',
        message: `${row.jenis} (Percobaan #${row.attempt_no}) dijadwalkan Prodi: ${tanggal} ${jamSlot} di ${ruang} (Penguji: ${lead.name}, ${member.name}).`,
        metadata: {
          sessionId: row.id,
          tanggal,
          jamSlot,
          ruang,
          pengujiUtamaId: lead.id,
          pengujiAnggotaId: member.id,
        },
      });

      scheduledSessions.push({
        sessionId: row.id,
        caseId: row.case_id,
        jenis: row.jenis,
        tanggal,
        jamSlot,
        ruang,
        pengujiId: lead.id,
        pengujiName: lead.name,
        pengujiAnggotaId: member.id,
        pengujiAnggotaName: member.name,
      });
    }

    return {
      scheduledCount: scheduledSessions.length,
      scheduledSessions,
      cases: listEnrichedCases(db),
    };
  }).immediate();
}

function scheduledExam(db, caseId, jenis) {
  const session = db.prepare(`SELECT * FROM ujian_sessions
    WHERE case_id = ? AND jenis = ? AND status = 'SCHEDULED' ORDER BY id DESC LIMIT 1`).get(caseId, jenis);
  if (!session) throw new WorkflowError(422, `Tidak ditemukan sesi ${jenis} berstatus SCHEDULED`);
  return session;
}

export function submitExamEvaluation(db, caseId, jenis, { role, actorId, nilai, catatan = '' } = {}) {
  return db.transaction(() => {
    const c = getCaseRowOrThrow(db, caseId);
    assertCaseStage(c, jenis, ['WAITING_GATEWAY', 'ACTIVE']);
    const session = scheduledExam(db, caseId, jenis);
    if (!['penguji_utama', 'penguji_anggota'].includes(role)) {
      throw new WorkflowError(422, 'Evaluasi tersedia bagi Penguji Utama dan Penguji Anggota');
    }
    requirePanelRole(session, role, actorId);
    db.prepare(`UPDATE ujian_sessions SET nilai_${role} = ?, catatan_${role} = ? WHERE id = ?`)
      .run(parseScore(nilai, 'Nilai evaluasi'), String(catatan).trim(), session.id);
    return getEnrichedCase(db, caseId);
  }).immediate();
}

function submitExamResult(db, caseId, jenis, payload = {}) {
  return db.transaction(() => {
    const c = getCaseRowOrThrow(db, caseId);
    assertCaseStage(c, jenis, ['WAITING_GATEWAY', 'ACTIVE']);
    const session = scheduledExam(db, caseId, jenis);
    requirePanelRole(session, 'dp1', payload.actorId);
    const { keputusan, catatanRevisi = '' } = payload;
    if (!['lulus', 'revisi', 'mengulang'].includes(keputusan)) {
      throw new WorkflowError(422, 'Keputusan ujian harus lulus, revisi, atau mengulang');
    }

    if (jenis === 'SIDANG') {
      const waliFirst = c.posisi_dosen_wali === 'DP1';
      const scores = [
        payload.nilaiDp1 ?? (waliFirst ? payload.draftNilaiWali : payload.draftNilaiDospem),
        payload.nilaiDp2 ?? (waliFirst ? payload.draftNilaiDospem : payload.draftNilaiWali),
        payload.nilaiPengujiUtama ?? payload.draftNilaiPenguji ?? session.nilai_penguji_utama,
        payload.nilaiPengujiAnggota ?? session.nilai_penguji_anggota,
      ].map((score, index) => parseScore(score, `Draft Nilai PP7 (${PANEL_ROLES[index]})`));
      db.prepare(`UPDATE ujian_sessions SET nilai_dp1 = ?, nilai_dp2 = ?, nilai_penguji_utama = ?,
        nilai_penguji_anggota = ?, draft_nilai_wali = ?, draft_nilai_dospem = ?, draft_nilai_penguji = ?
        WHERE id = ?`).run(...scores, scores[waliFirst ? 0 : 1], scores[waliFirst ? 1 : 0], scores[2], session.id);
    } else {
      const score = parseScore(payload.nilaiSempro, 'Nilai Sempro');
      db.prepare('UPDATE ujian_sessions SET nilai_sempro = ? WHERE id = ?').run(score, session.id);
    }

    const status = { lulus: 'LULUS', revisi: 'REVISI', mengulang: 'MENGULANG' }[keputusan];
    db.prepare('UPDATE ujian_sessions SET status = ?, hasil_keputusan = ?, catatan_revisi = ? WHERE id = ?')
      .run(status, keputusan, String(catatanRevisi), session.id);
    const nextStage = jenis === 'SEMPRO' ? 'BAB45_RESEARCH' : 'FINAL_GRADING';
    db.prepare('UPDATE skripsi_cases SET current_stage = ?, stage_status = ?, updated_at = ? WHERE id = ?')
      .run(keputusan === 'lulus' ? nextStage : jenis, keputusan === 'lulus' ? 'ACTIVE' : 'REWORK_REQUIRED', nowIso(), caseId);
    appendAuditLog(db, {
      caseId, actorRole: 'dp1', actorName: examPanel(db, session).dp1?.name ?? 'Ketua Penguji',
      actionType: `${jenis}_${keputusan === 'revisi' ? 'REVISI_REQUIRED' : status}`,
      bpmnElement: `Gateway XOR (Hasil ${jenis})`, bpiPrinciple: 'Control',
      message: `Ketua Penguji mengesahkan berita acara ${jenis} dengan keputusan ${keputusan}.`,
    });
    return getEnrichedCase(db, caseId);
  }).immediate();
}

export function submitSemproResult(db, caseId, payload) {
  return submitExamResult(db, caseId, 'SEMPRO', payload);
}

function uploadExamRevision(db, caseId, jenis, fileMeta) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, jenis, ['REWORK_REQUIRED', 'WAITING_GATEWAY']);

  const session = db
    .prepare(
      "SELECT * FROM ujian_sessions WHERE case_id = ? AND jenis = ? AND status = 'REVISI' ORDER BY id DESC LIMIT 1"
    )
    .get(caseId, jenis);
  if (!session) {
    throw new WorkflowError(422, `Tidak ada sesi ${jenis} yang sedang menunggu unggah revisi`);
  }

  const file = extractFileMeta(fileMeta, { required: true });
  const studentName = getCaseParticipantName(db, c, 'mahasiswa');

  db.prepare(
    `UPDATE ujian_sessions
     SET revisi_file_path = ?,
         revisi_file_name = ?,
         penguji_rev_ok = 0,
         wali_rev_ok = 0,
         dospem_rev_ok = 0,
         rev_dp1_ok = 0, rev_dp2_ok = 0, rev_penguji_utama_ok = 0, rev_penguji_anggota_ok = 0,
         revisi_catatan_tolak = ''
     WHERE id = ?`
  ).run(file.filePath, file.fileName, session.id);

  db.prepare(
    `UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY', updated_at = ? WHERE id = ?`
  ).run(nowIso(), caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'mahasiswa',
    actorName: studentName,
    actionType: `${jenis}_REVISI_UPLOAD`,
    bpmnElement: `Task: Unggah Revisi Paperless ${jenis}`,
    bpiPrinciple: 'Eliminate',
    message: `Revisi paperless ${jenis} (${file.fileName}) diunggah tanpa cetak fisik.`,
    metadata: { fileName: file.fileName },
  });

  return getEnrichedCase(db, caseId);
}

function validateExamRevision(db, caseId, jenis, payload) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, jenis, ['WAITING_GATEWAY', 'ACTIVE']);

  const session = db
    .prepare(
      "SELECT * FROM ujian_sessions WHERE case_id = ? AND jenis = ? AND status = 'REVISI' ORDER BY id DESC LIMIT 1"
    )
    .get(caseId, jenis);
  if (!session) {
    throw new WorkflowError(422, `Tidak ditemukan sesi ${jenis} berstatus REVISI`);
  }
  if (!session.revisi_file_path) {
    throw new WorkflowError(422, `Mahasiswa belum mengunggah berkas revisi paperless ${jenis}`);
  }

  const { role: suppliedRole, actorId, approved, catatan = '' } = payload || {};
  const role = normalizePanelRole(c, suppliedRole);
  requirePanelRole(session, role, actorId);
  if (typeof approved !== 'boolean') {
    throw new WorkflowError(422, 'Nilai approved harus berupa boolean');
  }
  const col = `rev_${role}_ok`;
  const actorName = examPanel(db, session)[role]?.name ?? role;
  const gatewayName = jenis === 'SEMPRO' ? 'AND3' : 'AND5';
  const nextStage = jenis === 'SEMPRO' ? 'BAB45_RESEARCH' : 'FINAL_GRADING';

  if (!approved) {
    const note = String(catatan || `Revisi ${jenis} belum sesuai catatan perbaikan`);
    db.prepare(
      `UPDATE ujian_sessions
       SET ${col} = 0,
           revisi_catatan_tolak = ?
       WHERE id = ?`
    ).run(note, session.id);

    db.prepare(
      `UPDATE skripsi_cases SET stage_status = 'REWORK_REQUIRED', updated_at = ? WHERE id = ?`
    ).run(nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${jenis}_REVISI_REJECTED`,
      bpmnElement: `Parallel Gateway (${gatewayName})`,
      bpiPrinciple: 'Control',
      message: `${actorName} menolak revisi ${jenis}: ${note}`,
      metadata: { role, catatan: note },
    });

    return getEnrichedCase(db, caseId);
  }

  db.prepare(`UPDATE ujian_sessions SET ${col} = 1 WHERE id = ?`).run(session.id);
  const refreshedSession = db.prepare('SELECT * FROM ujian_sessions WHERE id = ?').get(session.id);

  const allApproved = PANEL_ROLES.every((member) => refreshedSession[`rev_${member}_ok`] === 1);
  if (allApproved) {
    db.prepare("UPDATE ujian_sessions SET status = 'COMPLETED', revisi_catatan_tolak = '' WHERE id = ?").run(
      session.id
    );
    db.prepare(
      `UPDATE skripsi_cases
       SET current_stage = ?,
           stage_status = 'ACTIVE',
           updated_at = ?
       WHERE id = ?`
    ).run(nextStage, nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${jenis}_${gatewayName}_COMPLETED`,
      bpmnElement: `Parallel Gateway Join (${gatewayName})`,
      bpiPrinciple: 'Parallelize',
      message: `Validasi revisi paperless ${gatewayName} (${jenis}) selesai; lanjut ke ${nextStage}.`,
    });
  } else {
    db.prepare(
      `UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY', updated_at = ? WHERE id = ?`
    ).run(nowIso(), caseId);

    appendAuditLog(db, {
      caseId,
      actorRole: role,
      actorName,
      actionType: `${jenis}_REVISI_PARTIAL_APPROVE`,
      bpmnElement: `Parallel Gateway (${gatewayName})`,
      bpiPrinciple: 'Parallelize',
      message: `${actorName} menyetujui revisi ${jenis}; menunggu validator lainnya (${gatewayName}).`,
    });
  }

  return getEnrichedCase(db, caseId);
}

/**
 * Stage 5: Upload paperless Sempro revision.
 */
export function uploadSemproRevisi(db, caseId, fileMeta) {
  return db.transaction(() => uploadExamRevision(db, caseId, 'SEMPRO', fileMeta)).immediate();
}

/**
 * Stage 5: AND3 validation by all four Sempro panel members.
 */
export function validateSemproRevisi(db, caseId, payload) {
  return db.transaction(() => validateExamRevision(db, caseId, 'SEMPRO', payload)).immediate();
}

/**
 * Stage 7: Register Sidang directly without Perpus/Plagiasi blocking -> enters Prodi scheduling queue.
 */
export function registerSidang(db, caseId, fileMeta) {
  return submitExamRegistration(db, caseId, 'SIDANG', fileMeta, { requireAcc: false });
}

export function submitSidangResult(db, caseId, payload) {
  return submitExamResult(db, caseId, 'SIDANG', payload);
}

/**
 * Stage 7: Upload paperless Sidang revision.
 */
export function uploadSidangRevisi(db, caseId, fileMeta) {
  return db.transaction(() => uploadExamRevision(db, caseId, 'SIDANG', fileMeta)).immediate();
}

/**
 * Stage 7: AND5 validation by all four Sidang panel members.
 */
export function validateSidangRevisi(db, caseId, payload) {
  return db.transaction(() => validateExamRevision(db, caseId, 'SIDANG', payload)).immediate();
}

/**
 * Stage 8: Upload final thesis PDF, generate unique QR hash, and open 72h AND6 grading SLA.
 */
export function uploadFinalDoc(db, caseId, fileMeta) {
  const c = getCaseRowOrThrow(db, caseId);
  assertCaseStage(c, 'FINAL_GRADING', ['ACTIVE', 'WAITING_GATEWAY']);

  const file = extractFileMeta(fileMeta, { required: true });
  const student = db.prepare('SELECT name, nidn_or_nim FROM users WHERE id = ?').get(c.mahasiswa_id);
  const last4Nim = String(student.nidn_or_nim).slice(-4);
  const qrHash = `UTM-IF-SISRI-2026-${last4Nim}-QR9X`;
  const generatedAt = nowIso();
  const slaDeadline = addHoursIso(72);

  db.prepare(
    `UPDATE skripsi_cases
     SET final_doc_path = ?,
         final_doc_name = ?,
         qr_hash = ?,
         qr_generated_at = ?,
         grading_sla_deadline = ?,
         nilai_wali_sah = 0,
         nilai_dospem_sah = 0,
         nilai_penguji_sah = 0,
         sah_dp1 = 0,
         sah_dp2 = 0,
         sah_penguji_utama = 0,
         sah_penguji_anggota = 0,
         stage_status = 'WAITING_GATEWAY',
         updated_at = ?
     WHERE id = ?`
  ).run(file.filePath, file.fileName, qrHash, generatedAt, slaDeadline, generatedAt, caseId);

  appendAuditLog(db, {
    caseId,
    actorRole: 'sistem',
    actorName: getActorDisplayName(db, 'sistem', 'Admin Sistem SISRI UTM'),
    actionType: 'FINAL_DOC_QR_GENERATED',
    bpmnElement: 'Service Task: QR Code Pengesahan Digital',
    bpiPrinciple: 'Standardize',
    message: `Dokumen akhir (${file.fileName}) tervalidasi dengan QR Hash ${qrHash}. SLA Finalisasi Nilai 72 jam dibuka.`,
    metadata: { qrHash, fileName: file.fileName, slaDeadline },
  });

  return getEnrichedCase(db, caseId);
}

/**
 * The final grade is released once all four Sidang panel members have ratified it.
 */
export function ratifyFinalGrade(db, caseId, { role: suppliedRole, actorId, forceSlaFallback, nilai } = {}) {
  return db.transaction(() => {
    const c = getCaseRowOrThrow(db, caseId);
    assertCaseStage(c, 'FINAL_GRADING', ['WAITING_GATEWAY', 'ACTIVE']);
    if (!c.qr_hash) throw new WorkflowError(422, 'Unggah dokumen akhir untuk membuat QR Pengesahan');
    if (forceSlaFallback) throw new WorkflowError(422, 'AND6 membutuhkan pengesahan keempat penilai');

    const session = db.prepare(`SELECT * FROM ujian_sessions WHERE case_id = ? AND jenis = 'SIDANG'
      AND status IN ('LULUS', 'COMPLETED') ORDER BY id DESC LIMIT 1`).get(caseId);
    if (!session) throw new WorkflowError(422, 'Berita Acara Sidang belum tersedia');
    const role = normalizePanelRole(c, suppliedRole);
    requirePanelRole(session, role, actorId);

    const lockedScore = session[`nilai_${role}`];
    const grade = parseScore(nilai ?? lockedScore, `Nilai ${role}`);
    if (lockedScore != null && grade !== lockedScore) {
      throw new WorkflowError(422, 'Draft nilai telah dikunci oleh Ketua Penguji');
    }
    db.prepare(`UPDATE ujian_sessions SET nilai_${role} = ? WHERE id = ?`).run(grade, session.id);
    const timestamp = nowIso();
    db.prepare(`UPDATE skripsi_cases SET sah_${role} = 1, updated_at = ? WHERE id = ?`).run(timestamp, caseId);
    const current = getCaseRowOrThrow(db, caseId);
    const scores = PANEL_ROLES.map((member) => member === role ? grade : session[`nilai_${member}`]);
    const complete = PANEL_ROLES.every((member, index) => current[`sah_${member}`] === 1 && scores[index] != null);
    if (complete) {
      const average = Number((scores.reduce((sum, value) => sum + value, 0) / scores.length).toFixed(2));
      db.prepare(`UPDATE skripsi_cases SET nilai_akhir_angka = ?, nilai_akhir_huruf = ?,
        synced_siakad = 1, synced_siakad_at = ?, current_stage = 'COMPLETED',
        stage_status = 'COMPLETED', updated_at = ? WHERE id = ?`)
        .run(average, mapLetterGrade(average), timestamp, timestamp, caseId);
      db.prepare('UPDATE external_student_records SET nilai_akhir_angka = ?, nilai_akhir_huruf = ?, updated_at = ? WHERE mahasiswa_id = ?')
        .run(average, mapLetterGrade(average), timestamp, c.mahasiswa_id);
    } else {
      db.prepare("UPDATE skripsi_cases SET stage_status = 'WAITING_GATEWAY' WHERE id = ?").run(caseId);
    }
    appendAuditLog(db, {
      caseId, actorRole: role, actorName: examPanel(db, session)[role]?.name ?? role,
      actionType: complete ? 'GRADE_AND6_SYNCED' : 'GRADE_PARTIAL_RATIFY',
      bpmnElement: 'Parallel Gateway (AND6)', bpiPrinciple: 'Integrate',
      message: complete ? 'Empat penilai telah mengesahkan nilai. Nilai tersinkron ke Mock SIAKAD.' : 'Pengesahan dicatat. Menunggu penilai lainnya.',
    });
    return getEnrichedCase(db, caseId);
  }).immediate();
}
