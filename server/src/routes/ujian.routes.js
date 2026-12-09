import { Router } from 'express';
import {
  accSempro,
  registerSempro,
  registerSidang,
  scheduleBatchExams,
  submitSemproResult,
  submitExamEvaluation,
  submitSidangResult,
  uploadSemproRevisi,
  uploadSidangRevisi,
  validateSemproRevisi,
  validateSidangRevisi,
} from '../services/workflowEngine.js';
import { optionalPdfUpload, requiredPdfUpload, toFileMeta } from '../middleware/upload.js';
import { sessionActorId } from '../utils/demoSession.js';
import { parsePositiveInt } from '../utils/httpHelpers.js';

/**
 * Create Express router for Stage 5 (Sempro) and Stage 7 (Sidang) exam workflows.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
export function createUjianRouter(db) {
  const router = Router();

  router.post('/schedule-batch', (req, res) => {
    const result = scheduleBatchExams(db, req.body || {});
    return res.json({
      message: `${result.scheduledCount} sesi ujian berhasil dijadwalkan oleh Prodi.`,
      ...result,
    });
  });

  router.post('/:caseId/sempro/register', requiredPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = registerSempro(db, caseId, toFileMeta(req.file));
    return res.json({
      message: 'Pengajuan Seminar Proposal dikirim dan menunggu ACC DP 1, DP 2, dan Koorprodi sebelum dijadwalkan.',
      data,
    });
  });

  router.post('/:caseId/sempro/acc', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = accSempro(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    const latest = [...(data.ujianSessions || [])]
      .reverse()
      .find((s) => s.jenis === 'SEMPRO');
    let message = 'Persetujuan ACC Sempro dicatat; menunggu ACC pihak lainnya.';
    if (latest?.status === 'READY_TO_SCHEDULE') {
      message = 'Pengajuan Sempro telah di-ACC penuh (DP 1, DP 2, dan Koorprodi) dan masuk antrean penjadwalan Prodi.';
    } else if (latest?.status === 'REJECTED_ACC') {
      message = 'Pengajuan Sempro dikembalikan kepada mahasiswa untuk perbaikan.';
    }
    return res.json({ message, data });
  });

  router.post('/:caseId/sempro/result', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = submitSemproResult(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    return res.json({
      message: 'Hasil Seminar Proposal berhasil disimpan.',
      data,
    });
  });

  router.post('/:caseId/sempro/revisi', requiredPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = uploadSemproRevisi(db, caseId, toFileMeta(req.file));
    return res.json({
      message: 'Revisi paperless Seminar Proposal berhasil diunggah.',
      data,
    });
  });

  router.post('/:caseId/sempro/validate-revisi', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = validateSemproRevisi(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    return res.json({
      message:
        data.currentStage === 'BAB45_RESEARCH'
          ? 'Validasi revisi AND3 selesai; lanjut ke Penelitian Bab 4-5.'
          : 'Validasi revisi Sempro berhasil dicatat.',
      data,
    });
  });

  router.post('/:caseId/sidang/register', optionalPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = registerSidang(db, caseId, toFileMeta(req.file));
    return res.json({
      message: 'Pendaftaran Sidang Skripsi diterima dan masuk antrean penjadwalan Prodi.',
      data,
    });
  });

  router.post('/:caseId/sidang/result', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = submitSidangResult(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    return res.json({
      message: 'Berita Acara Sidang dan 4 Draft Nilai sementara PP7 berhasil disimpan.',
      data,
    });
  });

  router.post('/:caseId/sidang/revisi', requiredPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = uploadSidangRevisi(db, caseId, toFileMeta(req.file));
    return res.json({
      message: 'Revisi paperless Sidang Skripsi berhasil diunggah.',
      data,
    });
  });

  router.post('/:caseId/sidang/validate-revisi', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = validateSidangRevisi(db, caseId, { ...req.body, actorId: sessionActorId(req) });
    return res.json({
      message:
        data.currentStage === 'FINAL_GRADING'
          ? 'Validasi empat pihak AND5 selesai; lanjut ke Pengesahan QR & Nilai Akhir.'
          : 'Validasi revisi Sidang berhasil dicatat.',
      data,
    });
  });

  for (const jenis of ['SEMPRO', 'SIDANG']) {
    router.post(`/:caseId/${jenis.toLowerCase()}/evaluation`, (req, res) => {
      const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
      const data = submitExamEvaluation(db, caseId, jenis, { ...req.body, actorId: sessionActorId(req) });
      return res.json({ message: 'Evaluasi ujian disimpan.', data });
    });
  }

  return router;
}
