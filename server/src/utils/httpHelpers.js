import { WorkflowError } from '../services/workflowEngine.js';

export const VALID_ROLES = ['mahasiswa', 'dosen_wali', 'dospem_lain', 'prodi', 'penguji', 'sistem'];
export const LECTURER_ROLES = ['dosen_wali', 'dospem_lain', 'penguji'];

/**
 * Parse and validate a positive integer identifier from route params or query strings.
 * @param {string|number} rawValue
 * @param {string} [label]
 * @returns {number}
 */
export function parsePositiveInt(rawValue, label = 'ID') {
  const num = Number(rawValue);
  if (!Number.isInteger(num) || num <= 0) {
    throw new WorkflowError(400, `${label} tidak valid`);
  }
  return num;
}

/**
 * Serialize a users table row into a safe API actor object without password_hash.
 * @param {object|null|undefined} row
 * @returns {object|null}
 */
export function serializeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    name: row.name,
    role: row.role,
    isDemo: Boolean(row.is_demo),
    nim: row.role === 'mahasiswa' ? row.nidn_or_nim : null,
    nip: row.role !== 'mahasiswa' ? row.nidn_or_nim : null,
    prodi: row.prodi,
    kuotaTerpakai: row.kuota_terpakai,
    kuotaMaks: row.kuota_maks,
  };
}

/**
 * Serialize an external_student_records row into camelCase API shape.
 * @param {object|null|undefined} row
 * @returns {object|null}
 */
export function serializeExternalRecord(row) {
  if (!row) return null;
  return {
    id: row.id,
    mahasiswaId: row.mahasiswa_id,
    nim: row.nim,
    nama: row.nama,
    sksTotal: row.sks_total,
    krsSkripsiAktif: Boolean(row.krs_skripsi_aktif),
    bebasPerpus: Boolean(row.bebas_perpus),
    plagiasiPct: row.plagiasi_pct,
    dosenWaliId: row.dosen_wali_id,
    updatedAt: row.updated_at,
    nilaiAkhirAngka: row.nilai_akhir_angka ?? null,
    nilaiAkhirHuruf: row.nilai_akhir_huruf ?? null,
  };
}
