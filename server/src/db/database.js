import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import Database from 'better-sqlite3';
import { migrateExamPanel } from './examPanel.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DEFAULT_DB_PATH = path.resolve(__dirname, '../../data/sisri.db');

let activeDb = null;
const scrypt = promisify(crypto.scrypt);
const SCRYPT_OPTIONS = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };

/**
 * Hash the shared seed password in the format used by existing demo databases.
 * @param {string} password
 * @returns {string}
 */
export function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

export async function hashRegisteredPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

/**
 * Verify a plaintext password against a stored password hash.
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, storedHash) {
  if (!password || !storedHash) return false;
  if (storedHash.startsWith('scrypt$')) {
    const [, salt, hash] = storedHash.split('$');
    const expected = Buffer.from(hash, 'hex');
    const candidate = await scrypt(password, Buffer.from(salt, 'hex'), 64, SCRYPT_OPTIONS);
    return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
  }
  const candidate = Buffer.from(hashPassword(password), 'utf8');
  const expected = Buffer.from(String(storedHash), 'utf8');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('mahasiswa', 'dosen_wali', 'dospem_lain', 'prodi', 'penguji', 'sistem')),
  is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1)),
  nidn_or_nim TEXT NOT NULL,
  prodi TEXT NOT NULL DEFAULT 'Teknik Informatika',
  kuota_maks INTEGER NOT NULL DEFAULT 10,
  kuota_terpakai INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS skripsi_cases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mahasiswa_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  jalur TEXT NOT NULL DEFAULT 'Skripsi Reguler' CHECK (jalur IN ('Reguler', 'Skripsi Reguler', 'MBKM Riset')),
  current_stage TEXT NOT NULL DEFAULT 'INITIATION' CHECK (
    current_stage IN (
      'INITIATION',
      'API_VALIDATION',
      'FORM_APPROVAL',
      'BAB13_GUIDANCE',
      'SEMPRO',
      'BAB45_RESEARCH',
      'SIDANG',
      'FINAL_GRADING',
      'COMPLETED'
    )
  ),
  stage_status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    stage_status IN ('ACTIVE', 'WAITING_GATEWAY', 'REWORK_REQUIRED', 'GATEWAY_BLOCKED', 'COMPLETED')
  ),
  dosen_wali_id INTEGER REFERENCES users(id),
  posisi_wali TEXT NOT NULL DEFAULT 'Dospem 1' CHECK (posisi_wali IN ('Dospem 1', 'Dospem 2')),
  dospem_lain_id INTEGER REFERENCES users(id),
  penguji_id INTEGER REFERENCES users(id),
  topik TEXT NOT NULL DEFAULT '',
  judul TEXT NOT NULL DEFAULT '',
  abstrak TEXT NOT NULL DEFAULT '',
  similarity_pct REAL NOT NULL DEFAULT 0,
  kuota_ok INTEGER NOT NULL DEFAULT 1,
  mbkm_file_path TEXT,
  mbkm_file_name TEXT,
  mbkm_rubrik_ok INTEGER NOT NULL DEFAULT 0,
  mbkm_prodi_approved INTEGER NOT NULL DEFAULT 0,
  api_validated INTEGER NOT NULL DEFAULT 0,
  api_fail_reason TEXT,
  form_submitted INTEGER NOT NULL DEFAULT 0,
  wali_form_approved INTEGER,
  dospem_form_approved INTEGER,
  form_catatan_tolak TEXT NOT NULL DEFAULT '',
  form_sla_deadline TEXT,
  bab13_draft_path TEXT,
  bab13_draft_name TEXT,
  bab13_wali_valid INTEGER NOT NULL DEFAULT 0,
  bab13_dospem_valid INTEGER NOT NULL DEFAULT 0,
  bab13_revisi_catatan TEXT NOT NULL DEFAULT '',
  bab45_draft_path TEXT,
  bab45_draft_name TEXT,
  bab45_wali_valid INTEGER NOT NULL DEFAULT 0,
  bab45_dospem_valid INTEGER NOT NULL DEFAULT 0,
  bab45_revisi_catatan TEXT NOT NULL DEFAULT '',
  final_doc_path TEXT,
  final_doc_name TEXT,
  qr_hash TEXT,
  qr_generated_at TEXT,
  nilai_wali_sah INTEGER NOT NULL DEFAULT 0,
  nilai_dospem_sah INTEGER NOT NULL DEFAULT 0,
  nilai_penguji_sah INTEGER NOT NULL DEFAULT 0,
  grading_sla_deadline TEXT,
  nilai_akhir_angka REAL,
  nilai_akhir_huruf TEXT,
  synced_siakad INTEGER NOT NULL DEFAULT 0,
  synced_siakad_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS external_student_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mahasiswa_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  nim TEXT NOT NULL UNIQUE,
  nama TEXT NOT NULL,
  sks_total INTEGER NOT NULL DEFAULT 0,
  krs_skripsi_aktif INTEGER NOT NULL DEFAULT 0,
  bebas_perpus INTEGER NOT NULL DEFAULT 0,
  plagiasi_pct REAL NOT NULL DEFAULT 0,
  dosen_wali_id INTEGER REFERENCES users(id),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bimbingan_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES skripsi_cases(id) ON DELETE CASCADE,
  tahap TEXT NOT NULL CHECK (tahap IN ('BAB13', 'BAB45')),
  tanggal_bimbingan TEXT NOT NULL,
  tanggal_input TEXT NOT NULL,
  selisih_hari INTEGER NOT NULL,
  tepat_waktu INTEGER NOT NULL CHECK (tepat_waktu IN (0, 1)),
  materi TEXT NOT NULL,
  catatan_dosen TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS ujian_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER NOT NULL REFERENCES skripsi_cases(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL CHECK (jenis IN ('SEMPRO', 'SIDANG')),
  attempt_no INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'PENDING_ACC' CHECK (
    status IN ('PENDING_ACC', 'REJECTED_ACC', 'READY_TO_SCHEDULE', 'SCHEDULED', 'LULUS', 'REVISI', 'MENGULANG', 'COMPLETED')
  ),
  tanggal TEXT DEFAULT '',
  jam_slot TEXT DEFAULT '',
  ruang TEXT DEFAULT '',
  penguji_id INTEGER REFERENCES users(id),
  naskah_path TEXT,
  naskah_name TEXT,
  acc_dp1 INTEGER,
  acc_dp2 INTEGER,
  acc_prodi INTEGER,
  acc_catatan TEXT NOT NULL DEFAULT '',
  hasil_keputusan TEXT CHECK (hasil_keputusan IN ('lulus', 'revisi', 'mengulang')),
  nilai_sempro REAL,
  draft_nilai_wali REAL,
  draft_nilai_dospem REAL,
  draft_nilai_penguji REAL,
  catatan_revisi TEXT NOT NULL DEFAULT '',
  revisi_file_path TEXT,
  revisi_file_name TEXT,
  penguji_rev_ok INTEGER NOT NULL DEFAULT 0,
  wali_rev_ok INTEGER NOT NULL DEFAULT 0,
  dospem_rev_ok INTEGER NOT NULL DEFAULT 0,
  revisi_catatan_tolak TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  case_id INTEGER REFERENCES skripsi_cases(id) ON DELETE CASCADE,
  actor_role TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  action_type TEXT NOT NULL,
  bpmn_element TEXT NOT NULL,
  bpi_principle TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_cases_mahasiswa ON skripsi_cases(mahasiswa_id);
CREATE INDEX IF NOT EXISTS idx_bimbingan_case ON bimbingan_logs(case_id);
CREATE INDEX IF NOT EXISTS idx_ujian_case_status ON ujian_sessions(case_id, jenis, status);
CREATE INDEX IF NOT EXISTS idx_audit_case ON audit_logs(case_id);
`;

/**
 * Initialize SQLite database, pragmas, and schema tables.
 * @param {string} [dbPath]
 * @returns {import('better-sqlite3').Database}
 */
export function initDb(dbPath) {
  const targetPath = dbPath || process.env.DB_PATH || DEFAULT_DB_PATH;
  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new Database(targetPath);
  db.pragma('foreign_keys = ON');
  if (targetPath !== ':memory:') {
    db.pragma('journal_mode = WAL');
  }
  db.exec(SCHEMA_SQL);
  migrateUjianSessionsTable(db);
  db.transaction(() => {
    const columns = db.prepare('PRAGMA table_info(users)').all();
    if (!columns.some((column) => column.name === 'is_demo')) {
      db.exec('ALTER TABLE users ADD COLUMN is_demo INTEGER NOT NULL DEFAULT 1 CHECK (is_demo IN (0, 1))');
    }
    migrateExamPanel(db);
  }).immediate();

  activeDb = db;
  return db;
}

function migrateUjianSessionsTable(db) {
  const tableRow = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ujian_sessions'")
    .get();
  if (!tableRow?.sql) return;

  if (!tableRow.sql.includes("'PENDING_ACC'")) {
    const existingCols = db
      .prepare('PRAGMA table_info(ujian_sessions)')
      .all()
      .map((c) => c.name);

    const targetBaseCols = [
      'id',
      'case_id',
      'jenis',
      'attempt_no',
      'status',
      'tanggal',
      'jam_slot',
      'ruang',
      'penguji_id',
      'naskah_path',
      'naskah_name',
      'acc_dp1',
      'acc_dp2',
      'acc_prodi',
      'acc_catatan',
      'hasil_keputusan',
      'nilai_sempro',
      'draft_nilai_wali',
      'draft_nilai_dospem',
      'draft_nilai_penguji',
      'catatan_revisi',
      'revisi_file_path',
      'revisi_file_name',
      'penguji_rev_ok',
      'wali_rev_ok',
      'dospem_rev_ok',
      'revisi_catatan_tolak',
      'created_at',
    ];

    const extraCols = existingCols.filter((c) => !targetBaseCols.includes(c));
    const extraColDefs = extraCols.map((c) => {
      if (c.endsWith('_id')) return `${c} INTEGER REFERENCES users(id)`;
      if (c.endsWith('_ok')) return `${c} INTEGER NOT NULL DEFAULT 0`;
      if (c.startsWith('nilai_')) return `${c} REAL`;
      return `${c} TEXT NOT NULL DEFAULT ''`;
    });

    const copyCols = existingCols.filter((c) => targetBaseCols.includes(c) || extraCols.includes(c));
    const colList = copyCols.join(', ');

    db.pragma('foreign_keys = OFF');
    try {
      db.transaction(() => {
        db.exec(`
          CREATE TABLE ujian_sessions_migrated (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            case_id INTEGER NOT NULL REFERENCES skripsi_cases(id) ON DELETE CASCADE,
            jenis TEXT NOT NULL CHECK (jenis IN ('SEMPRO', 'SIDANG')),
            attempt_no INTEGER NOT NULL DEFAULT 1,
            status TEXT NOT NULL DEFAULT 'PENDING_ACC' CHECK (
              status IN ('PENDING_ACC', 'REJECTED_ACC', 'READY_TO_SCHEDULE', 'SCHEDULED', 'LULUS', 'REVISI', 'MENGULANG', 'COMPLETED')
            ),
            tanggal TEXT DEFAULT '',
            jam_slot TEXT DEFAULT '',
            ruang TEXT DEFAULT '',
            penguji_id INTEGER REFERENCES users(id),
            naskah_path TEXT,
            naskah_name TEXT,
            acc_dp1 INTEGER,
            acc_dp2 INTEGER,
            acc_prodi INTEGER,
            acc_catatan TEXT NOT NULL DEFAULT '',
            hasil_keputusan TEXT CHECK (hasil_keputusan IN ('lulus', 'revisi', 'mengulang')),
            nilai_sempro REAL,
            draft_nilai_wali REAL,
            draft_nilai_dospem REAL,
            draft_nilai_penguji REAL,
            catatan_revisi TEXT NOT NULL DEFAULT '',
            revisi_file_path TEXT,
            revisi_file_name TEXT,
            penguji_rev_ok INTEGER NOT NULL DEFAULT 0,
            wali_rev_ok INTEGER NOT NULL DEFAULT 0,
            dospem_rev_ok INTEGER NOT NULL DEFAULT 0,
            revisi_catatan_tolak TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL DEFAULT (datetime('now'))${extraColDefs.length ? `, ${extraColDefs.join(', ')}` : ''}
          );
          INSERT INTO ujian_sessions_migrated (${colList}) SELECT ${colList} FROM ujian_sessions;
          DROP TABLE ujian_sessions;
          ALTER TABLE ujian_sessions_migrated RENAME TO ujian_sessions;
          CREATE INDEX IF NOT EXISTS idx_ujian_case_status ON ujian_sessions(case_id, jenis, status);
        `);
      }).immediate();
    } finally {
      db.pragma('foreign_keys = ON');
    }
    return;
  }

  const cols = new Set(db.prepare('PRAGMA table_info(ujian_sessions)').all().map((c) => c.name));
  if (!cols.has('acc_dp1')) db.exec('ALTER TABLE ujian_sessions ADD COLUMN acc_dp1 INTEGER');
  if (!cols.has('acc_dp2')) db.exec('ALTER TABLE ujian_sessions ADD COLUMN acc_dp2 INTEGER');
  if (!cols.has('acc_prodi')) {
    db.exec('ALTER TABLE ujian_sessions ADD COLUMN acc_prodi INTEGER');
    db.exec("UPDATE ujian_sessions SET acc_prodi = 1 WHERE status NOT IN ('PENDING_ACC', 'REJECTED_ACC')");
  }
  if (!cols.has('acc_catatan')) db.exec("ALTER TABLE ujian_sessions ADD COLUMN acc_catatan TEXT NOT NULL DEFAULT ''");
}

/**
 * Return the active SQLite database instance, initializing default path if needed.
 * @returns {import('better-sqlite3').Database}
 */
export function getDb() {
  if (!activeDb) {
    return initDb();
  }
  return activeDb;
}

/**
 * Close the active SQLite database handle if open.
 */
export function closeDb() {
  if (activeDb) {
    activeDb.close();
    activeDb = null;
  }
}
