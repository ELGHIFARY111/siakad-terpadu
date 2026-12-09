import path from 'node:path';
import { Router } from 'express';
import { seedDatabase } from '../db/seed.js';
import { CANDIDATE_ROOMS, CANDIDATE_SLOTS } from '../services/autoScheduler.js';
import {
  WorkflowError,
  examPanel,
  appendAuditLog,
  listEnrichedCases,
} from '../services/workflowEngine.js';
import {
  parsePositiveInt,
  serializeExternalRecord,
  serializeUser,
} from '../utils/httpHelpers.js';

function parseStrictBool(value, fieldName) {
  if (typeof value === 'boolean') return value;
  if (value === 1 || value === 0) return Boolean(value);
  throw new WorkflowError(422, `${fieldName} harus berupa boolean (true/false)`);
}

function parseAuditMetadata(rawJson) {
  if (!rawJson) return {};
  try {
    return JSON.parse(rawJson);
  } catch {
    return {};
  }
}

/**
 * Create Express router for simulated external APIs (SIAKAD/Perpus/Plagiasi), schedules, audit logs, and demo reset.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
export function createExternalRouter(db) {
  const router = Router();

  router.get('/status/:mahasiswaId', (req, res) => {
    const mahasiswaId = parsePositiveInt(req.params.mahasiswaId, 'mahasiswaId');
    const studentRow = db.prepare('SELECT * FROM users WHERE id = ?').get(mahasiswaId);
    const extRow = db
      .prepare('SELECT * FROM external_student_records WHERE mahasiswa_id = ?')
      .get(mahasiswaId);

    if (!studentRow || !extRow) {
      return res.status(404).json({ error: 'Rekam data eksternal mahasiswa tidak ditemukan' });
    }

    return res.json({
      student: serializeUser(studentRow),
      external: serializeExternalRecord(extRow),
    });
  });

  router.patch('/simulator/:mahasiswaId', (req, res) => {
    const mahasiswaId = parsePositiveInt(req.params.mahasiswaId, 'mahasiswaId');
    const studentRow = db.prepare('SELECT * FROM users WHERE id = ?').get(mahasiswaId);
    const existing = db
      .prepare('SELECT * FROM external_student_records WHERE mahasiswa_id = ?')
      .get(mahasiswaId);

    if (!studentRow || !existing) {
      return res.status(404).json({ error: 'Rekam data eksternal mahasiswa tidak ditemukan' });
    }

    const { sksTotal, krsSkripsiAktif, bebasPerpus, plagiasiPct } = req.body || {};
    const hasUpdate =
      sksTotal !== undefined ||
      krsSkripsiAktif !== undefined ||
      bebasPerpus !== undefined ||
      plagiasiPct !== undefined;

    if (!hasUpdate) {
      throw new WorkflowError(
        422,
        'Minimal satu parameter simulator (sksTotal, krsSkripsiAktif, bebasPerpus, plagiasiPct) wajib diisi'
      );
    }

    let nextSks = existing.sks_total;
    if (sksTotal !== undefined) {
      const parsedSks = Number(sksTotal);
      if (!Number.isFinite(parsedSks) || parsedSks < 0 || parsedSks > 300) {
        throw new WorkflowError(422, 'sksTotal harus berupa angka antara 0 hingga 300');
      }
      nextSks = Math.round(parsedSks);
    }

    const nextKrs =
      krsSkripsiAktif !== undefined
        ? parseStrictBool(krsSkripsiAktif, 'krsSkripsiAktif')
          ? 1
          : 0
        : existing.krs_skripsi_aktif;

    const nextPerpus =
      bebasPerpus !== undefined
        ? parseStrictBool(bebasPerpus, 'bebasPerpus')
          ? 1
          : 0
        : existing.bebas_perpus;

    let nextPlagiasi = existing.plagiasi_pct;
    if (plagiasiPct !== undefined) {
      const parsedPlagiasi = Number(plagiasiPct);
      if (!Number.isFinite(parsedPlagiasi) || parsedPlagiasi < 0 || parsedPlagiasi > 100) {
        throw new WorkflowError(422, 'plagiasiPct harus berupa angka antara 0 hingga 100');
      }
      nextPlagiasi = Number(parsedPlagiasi.toFixed(2));
    }

    const updatedAt = new Date().toISOString();
    db.prepare(
      `UPDATE external_student_records
       SET sks_total = ?,
           krs_skripsi_aktif = ?,
           bebas_perpus = ?,
           plagiasi_pct = ?,
           updated_at = ?
       WHERE mahasiswa_id = ?`
    ).run(nextSks, nextKrs, nextPerpus, nextPlagiasi, updatedAt, mahasiswaId);

    const affectedCases = db
      .prepare('SELECT id FROM skripsi_cases WHERE mahasiswa_id = ? ORDER BY id ASC')
      .all(mahasiswaId);

    const logPayload = {
      actorRole: 'sistem',
      actorName: 'Simulator API Eksternal (SIAKAD/Perpus/Plagiasi)',
      actionType: 'EXTERNAL_SIMULATOR_UPDATED',
      bpmnElement: 'Service Task (Simulator SIAKAD, Perpustakaan & Plagiasi)',
      bpiPrinciple: 'Integrate',
      message: `Data simulator eksternal ${existing.nama} (${existing.nim}) diperbarui: SKS=${nextSks}, KRS=${nextKrs ? 'Aktif' : 'Nonaktif'}, Perpus=${nextPerpus ? 'Bebas' : 'Belum Bebas'}, Plagiasi=${nextPlagiasi}%.`,
      metadata: {
        sksTotal: nextSks,
        krsSkripsiAktif: Boolean(nextKrs),
        bebasPerpus: Boolean(nextPerpus),
        plagiasiPct: nextPlagiasi,
      },
    };

    if (affectedCases.length > 0) {
      for (const c of affectedCases) {
        appendAuditLog(db, { caseId: c.id, ...logPayload });
      }
    } else {
      appendAuditLog(db, { caseId: null, ...logPayload });
    }

    const updatedExt = db
      .prepare('SELECT * FROM external_student_records WHERE mahasiswa_id = ?')
      .get(mahasiswaId);

    return res.json({
      message: 'Data simulator SIAKAD/Perpustakaan/Plagiasi berhasil diperbarui.',
      student: serializeUser(studentRow),
      external: serializeExternalRecord(updatedExt),
    });
  });

  router.post('/reset-demo', (_req, res) => {
    seedDatabase(db);
    const cases = listEnrichedCases(db);
    return res.json({
      message: 'Data demo SISRI To-Be berhasil diatur ulang ke kondisi awal.',
      cases,
    });
  });

  router.get('/audit-logs', (req, res) => {
    let rows;
    if (req.query.caseId !== undefined && req.query.caseId !== '') {
      const caseId = parsePositiveInt(req.query.caseId, 'caseId');
      rows = db
        .prepare('SELECT * FROM audit_logs WHERE case_id = ? ORDER BY id DESC')
        .all(caseId);
    } else {
      rows = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC').all();
    }

    const logs = rows.map((row) => ({
      id: row.id,
      caseId: row.case_id,
      actorRole: row.actor_role,
      actorName: row.actor_name,
      actionType: row.action_type,
      bpmnElement: row.bpmn_element,
      bpiPrinciple: row.bpi_principle,
      message: row.message,
      metadata: parseAuditMetadata(row.metadata_json),
      createdAt: row.created_at,
    }));

    return res.json({ logs });
  });

  router.get('/schedules', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT u.*,
                c.mahasiswa_id,
                c.judul,
                c.jalur,
                c.dosen_wali_id,
                c.dospem_lain_id,
                c.posisi_wali,
                c.dp1_id,
                c.dp2_id,
                m.name AS mahasiswa_name,
                m.nidn_or_nim AS mahasiswa_nim,
                p.name AS penguji_name,
                w.name AS dosen_wali_name,
                d.name AS dospem_lain_name
         FROM ujian_sessions u
         JOIN skripsi_cases c ON c.id = u.case_id
         JOIN users m ON m.id = c.mahasiswa_id
         LEFT JOIN users p ON p.id = u.penguji_id
         LEFT JOIN users w ON w.id = c.dosen_wali_id
         LEFT JOIN users d ON d.id = c.dospem_lain_id
         ORDER BY CASE WHEN u.tanggal = '' THEN 1 ELSE 0 END ASC, u.tanggal ASC, u.jam_slot ASC, u.id ASC`
      )
      .all();

    const schedules = rows.map((s) => ({
      id: s.id,
      caseId: s.case_id,
      majelis: examPanel(db, s),
      jenis: s.jenis,
      attemptNo: s.attempt_no,
      status: s.status,
      tanggal: s.tanggal || null,
      jamSlot: s.jam_slot || null,
      ruang: s.ruang || null,
      judul: s.judul ?? '',
      jalur: s.jalur,
      mahasiswaId: s.mahasiswa_id,
      mahasiswaName: s.mahasiswa_name,
      mahasiswaNim: s.mahasiswa_nim,
      pengujiId: s.penguji_id,
      pengujiName: s.penguji_name ?? null,
      dosenWaliId: s.dosen_wali_id,
      dosenWaliName: s.dosen_wali_name ?? null,
      dospemLainId: s.dospem_lain_id,
      dospemLainName: s.dospem_lain_name ?? null,
      accDp1: s.acc_dp1 === null || s.acc_dp1 === undefined ? null : Boolean(s.acc_dp1),
      accDp2: s.acc_dp2 === null || s.acc_dp2 === undefined ? null : Boolean(s.acc_dp2),
      accProdi: s.acc_prodi === null || s.acc_prodi === undefined ? null : Boolean(s.acc_prodi),
      dp1Id: s.ketua_penguji_id ?? s.dp1_id,
      dp2Id: s.dp2_id,
      accWali: (() => {
        const val = s.posisi_wali === 'Dospem 2' ? s.acc_dp2 : s.acc_dp1;
        return val === null || val === undefined ? null : Boolean(val);
      })(),
      accDospem: (() => {
        const val = s.posisi_wali === 'Dospem 2' ? s.acc_dp1 : s.acc_dp2;
        return val === null || val === undefined ? null : Boolean(val);
      })(),
      accCatatan: s.acc_catatan ?? '',
      hasilKeputusan: s.hasil_keputusan ?? null,
      nilaiSempro: s.nilai_sempro ?? null,
      naskahName: s.naskah_name ?? null,
      naskahUrl: s.naskah_path ? `/uploads/${path.basename(s.naskah_path)}` : null,
      createdAt: s.created_at,
    }));

    const examiners = db
      .prepare("SELECT id, name, nidn_or_nim FROM users WHERE role = 'penguji' ORDER BY id ASC")
      .all()
      .map((u) => ({ id: u.id, name: u.name, nip: u.nidn_or_nim }));

    return res.json({
      schedules,
      examiners,
      rooms: CANDIDATE_ROOMS,
      slots: CANDIDATE_SLOTS,
    });
  });

  return router;
}
