import { Router } from 'express';
import {
  addBimbinganLog,
  uploadBimbinganDraft,
  validateBimbinganParallel,
} from '../services/workflowEngine.js';
import { requiredPdfUpload, toFileMeta } from '../middleware/upload.js';
import { parsePositiveInt } from '../utils/httpHelpers.js';

/**
 * Create Express router for digital guidance drafts, logs, and AND2/AND4 validation.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
export function createBimbinganRouter(db) {
  const router = Router();

  router.post('/:caseId/draft', requiredPdfUpload('file'), (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const payload = {
      ...(req.body || {}),
      fileMeta: toFileMeta(req.file),
    };
    const data = uploadBimbinganDraft(db, caseId, payload);
    return res.json({
      message: 'Draf bimbingan PDF berhasil diunggah; menunggu One-Click Validation.',
      data,
    });
  });

  router.post('/:caseId/log', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = addBimbinganLog(db, caseId, req.body || {});
    return res.json({
      message: 'Log bimbingan digital berhasil dicatat dengan kontrol SLA <= 3 hari.',
      data,
    });
  });

  router.post('/:caseId/validate', (req, res) => {
    const caseId = parsePositiveInt(req.params.caseId, 'Case ID');
    const data = validateBimbinganParallel(db, caseId, req.body || {});
    let message = 'Validasi bimbingan dicatat; menunggu pasangan pembimbing.';
    if (data.stageStatus === 'REWORK_REQUIRED') {
      message = 'Permintaan revisi draf bimbingan telah dikirim.';
    } else if (data.currentStage === 'SEMPRO' || data.currentStage === 'SIDANG') {
      message = `One-Click Validation paralel selesai; lanjut ke tahap ${data.currentStage}.`;
    }
    return res.json({ message, data });
  });

  return router;
}
