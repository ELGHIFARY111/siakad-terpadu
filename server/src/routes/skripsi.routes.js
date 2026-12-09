import { Router } from 'express';
import {
  approveFormParallel,
  approveMbkmProdi,
  getEnrichedCase,
  initiateStage1,
  listEnrichedCases,
  ratifyFinalGrade,
  submitFormTerpadu,
  uploadFinalDoc,
  validateApiStage2,
} from '../services/workflowEngine.js';
import { optionalPdfUpload, requiredPdfUpload, toFileMeta } from '../middleware/upload.js';
import { sessionActorId } from '../utils/demoSession.js';
import { parsePositiveInt } from '../utils/httpHelpers.js';

/**
 * Create Express router for Skripsi cases and BPMN Stages 1, 2, 3, and 8.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
export function createSkripsiRouter(db) {
  const router = Router();

  router.get('/', (req, res) => {
    const filters = {};
    if (req.query.mahasiswaId !== undefined && req.query.mahasiswaId !== '') {
      filters.mahasiswaId = parsePositiveInt(req.query.mahasiswaId, 'mahasiswaId');
    }
    if (req.query.stage) {
      filters.stage = String(req.query.stage);
    }
    if (req.query.jalur) {
      filters.jalur = String(req.query.jalur);
    }
    const cases = listEnrichedCases(db, filters);
    return res.json({ cases });
  });

  router.get('/:id', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = getEnrichedCase(db, caseId);
    if (!data) {
      return res.status(404).json({ error: `Kasus skripsi dengan id ${caseId} tidak ditemukan` });
    }
    return res.json({ data });
  });

  router.post('/:id/initiate', optionalPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const payload = {
      ...(req.body || {}),
      ...(req.file ? { fileMeta: toFileMeta(req.file) } : {}),
    };
    const data = initiateStage1(db, caseId, payload);
    const message =
      data.jalur === 'MBKM Riset'
        ? 'Laporan konversi MBKM diajukan; menunggu pengesahan 1-Klik Prodi.'
        : data.formApproval?.submitted
          ? 'Pengajuan skripsi berhasil dikirim untuk persetujuan pembimbing.'
          : 'Inisiasi jalur Reguler berhasil; silakan lengkapi pengajuan judul.';
    return res.json({ message, data });
  });

  router.post('/:id/mbkm-approve', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = approveMbkmProdi(db, caseId, req.body);
    return res.json({
      message: 'Ekuivalensi MBKM Riset disahkan oleh Prodi; langsung lanjut ke Persetujuan Judul.',
      data,
    });
  });

  router.post('/:id/validate-api', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const result = validateApiStage2(db, caseId);
    if (!result.passed) {
      return res.status(422).json({
        error: `Validasi prasyarat SIAKAD/Perpustakaan gagal: ${result.missingPrerequisites.join('; ')}`,
        missingPrerequisites: result.missingPrerequisites,
        data: result.caseData,
      });
    }
    return res.json({
      message: 'Validasi API SIAKAD & Perpustakaan lulus otomatis.',
      data: result.caseData,
    });
  });

  router.post('/:id/form-terpadu', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = submitFormTerpadu(db, caseId, req.body);
    return res.json({
      message: '1 Form Terpadu dikirim untuk persetujuan paralel AND1 (SLA 72 jam aktif).',
      data,
    });
  });

  router.post('/:id/form-approve', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = approveFormParallel(db, caseId, req.body || {});
    let message = 'Persetujuan Form Terpadu dicatat; menunggu pembimbing lainnya.';
    if (data.currentStage === 'BAB13_GUIDANCE') {
      message = 'Approval paralel AND1 lengkap; lanjut ke Bimbingan Bab 1-3.';
    } else if (data.stageStatus === 'REWORK_REQUIRED') {
      message = 'Form Terpadu dikembalikan ke mahasiswa untuk perbaikan.';
    }
    return res.json({ message, data });
  });

  router.post('/:id/final-doc', requiredPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = uploadFinalDoc(db, caseId, toFileMeta(req.file));
    return res.json({
      message: 'Dokumen akhir tervalidasi dengan QR Code Pengesahan Digital.',
      data,
    });
  });

  router.post('/:id/grade-ratify', (req, res) => {
    const caseId = parsePositiveInt(req.params.id, 'Case ID');
    const data = ratifyFinalGrade(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    const message =
      data.currentStage === 'COMPLETED'
        ? 'Nilai akhir disahkan dan tersinkronisasi otomatis ke SIAKAD UTM.'
        : 'Pengesahan nilai dicatat; menunggu penilai lainnya.';
    return res.json({ message, data });
  });

  return router;
}
