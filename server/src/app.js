import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { getDb } from './db/database.js';
import { WorkflowError } from './services/workflowEngine.js';
import { UPLOADS_DIR, cleanupUploadedFile, formatUploadError } from './middleware/upload.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createSkripsiRouter } from './routes/skripsi.routes.js';
import { createBimbinganRouter } from './routes/bimbingan.routes.js';
import { createUjianRouter } from './routes/ujian.routes.js';
import { createExternalRouter } from './routes/externalApi.routes.js';

/**
 * Create and configure the Express application wired to the supplied SQLite instance.
 * @param {import('better-sqlite3').Database} [db]
 * @returns {import('express').Express}
 */
export function createApp(db = getDb()) {
  const app = express();

  app.use(cors());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'sisri-tobe-utm-server',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(db));
  app.use('/api/skripsi', createSkripsiRouter(db));
  app.use('/api/bimbingan', createBimbinganRouter(db));
  app.use('/api/ujian', createUjianRouter(db));
  app.use('/api/external', createExternalRouter(db));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Endpoint API tidak ditemukan' });
  });

  app.use((err, req, res, _next) => {
    cleanupUploadedFile(req?.file);

    if (err instanceof WorkflowError) {
      return res.status(err.statusCode).json({
        error: err.message,
        ...(err.details || {}),
      });
    }

    if (err instanceof multer.MulterError || err?.name === 'MulterError') {
      return res.status(400).json({ error: formatUploadError(err) });
    }

    if (err?.type === 'entity.parse.failed' || err?.statusCode === 400 || err?.status === 400) {
      return res.status(400).json({ error: err.message || 'Format permintaan tidak valid' });
    }

    if (process.env.NODE_ENV !== 'test') {
      console.error('Unhandled server error:', err);
    }

    const status = err?.statusCode || err?.status || 500;
    return res.status(status).json({
      error: err?.message || 'Terjadi kesalahan internal pada server SISRI',
    });
  });

  return app;
}
