import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
export const MAX_PDF_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

function ensureUploadsDir() {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

ensureUploadsDir();

function buildSafePdfFilename(originalName) {
  const rawBase = path.basename(originalName || 'dokumen.pdf', path.extname(originalName || ''));
  const sanitizedBase = rawBase.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 48) || 'dokumen';
  const uniqueSuffix = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  return `${uniqueSuffix}-${sanitizedBase}.pdf`;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    ensureUploadsDir();
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, buildSafePdfFilename(file.originalname));
  },
});

function pdfFileFilter(_req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isPdfMime = file.mimetype === 'application/pdf';
  const isPdfExt = ext === '.pdf';

  if (!isPdfMime || !isPdfExt) {
    const err = new Error('Hanya file berformat PDF (.pdf) yang diperbolehkan');
    err.statusCode = 400;
    return cb(err, false);
  }
  return cb(null, true);
}

export const pdfMulter = multer({
  storage,
  limits: { fileSize: MAX_PDF_FILE_SIZE },
  fileFilter: pdfFileFilter,
});

/**
 * Format Multer or file filter errors into human-readable Indonesian error messages.
 * @param {Error} err
 * @returns {string}
 */
export function formatUploadError(err) {
  if (err instanceof multer.MulterError || err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return 'Ukuran file melebihi batas maksimal 10 MB';
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return 'Field unggahan file tidak sesuai';
    }
    return `Gagal mengunggah file: ${err.message}`;
  }
  return err?.message || 'File PDF tidak valid';
}

function createUploadMiddleware(fieldName, { required }) {
  const singleUpload = pdfMulter.single(fieldName);

  return (req, res, next) => {
    if (!required && !req.is('multipart/form-data')) {
      return next();
    }

    return singleUpload(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: formatUploadError(err) });
      }
      if (required && !req.file) {
        return res.status(400).json({ error: 'Dokumen PDF wajib diunggah' });
      }
      return next();
    });
  };
}

/**
 * Middleware allowing optional multipart PDF upload while still accepting JSON payloads.
 * @param {string} [fieldName]
 */
export function optionalPdfUpload(fieldName = 'file') {
  return createUploadMiddleware(fieldName, { required: false });
}

/**
 * Middleware requiring a valid multipart PDF file upload.
 * @param {string} [fieldName]
 */
export function requiredPdfUpload(fieldName = 'file') {
  return createUploadMiddleware(fieldName, { required: true });
}

/**
 * Convert a Multer req.file object into the fileMeta shape expected by workflowEngine.js.
 * @param {Express.Multer.File|undefined|null} file
 * @returns {{ fileName: string, filePath: string, mimetype: string }|null}
 */
export function toFileMeta(file) {
  if (!file) return null;
  return {
    fileName: file.originalname || file.filename,
    filePath: `uploads/${file.filename}`,
    mimetype: file.mimetype,
  };
}

/**
 * Remove an uploaded file from disk if a downstream handler fails.
 * @param {Express.Multer.File|undefined|null} file
 */
export function cleanupUploadedFile(file) {
  if (!file?.path) return;
  try {
    if (fs.existsSync(file.path)) {
      fs.unlinkSync(file.path);
    }
  } catch {
    // Ignore cleanup errors
  }
}
