import { Router } from 'express';
import { hashRegisteredPassword, verifyPassword } from '../db/database.js';
import { assignCaseExaminers } from '../db/examPanel.js';
import { LECTURER_ROLES, VALID_ROLES, serializeUser } from '../utils/httpHelpers.js';

import { createDemoToken } from '../utils/demoSession.js';

/**
 * Create Express router for authentication and BPMN actor switching endpoints.
 * @param {import('better-sqlite3').Database} db
 * @returns {import('express').Router}
 */
export function createAuthRouter(db) {
  const router = Router();

  const registerStudent = db.transaction((name, nim, passwordHash) => {
    const insert = db.prepare(`
      INSERT INTO users (username, password_hash, name, role, is_demo, nidn_or_nim, kuota_maks)
      VALUES (?, ?, ?, 'mahasiswa', 0, ?, 0)
      ON CONFLICT(username) DO NOTHING
    `).run(nim, passwordHash, name, nim);
    if (!insert.changes) return null;

    const studentId = insert.lastInsertRowid;
    const advisor = db.prepare("SELECT id FROM users WHERE role = 'dosen_wali' ORDER BY id LIMIT 1").get();
    const advisorId = advisor?.id ?? null;
    db.prepare(`
      INSERT INTO external_student_records (mahasiswa_id, nim, nama, dosen_wali_id)
      VALUES (?, ?, ?, ?)
    `).run(studentId, nim, name, advisorId);
    const skripsi = db.prepare('INSERT INTO skripsi_cases (mahasiswa_id, dosen_wali_id) VALUES (?, ?)')
      .run(studentId, advisorId);
    assignCaseExaminers(db, skripsi.lastInsertRowid);

    return db.prepare('SELECT * FROM users WHERE id = ?').get(studentId);
  });

  router.get('/actors', (_req, res) => {
    const rows = db.prepare('SELECT * FROM users WHERE is_demo = 1 ORDER BY id ASC').all();
    const actors = rows.map(serializeUser);
    const lecturers = actors.filter((actor) => LECTURER_ROLES.includes(actor.role));
    return res.json({ actors, lecturers });
  });

  router.post('/register', async (req, res, next) => {
    const { name, nim, password, role } = req.body || {};
    const cleanName = typeof name === 'string' ? name.trim() : '';
    const cleanNim = typeof nim === 'string' ? nim.trim() : '';

    if (role !== undefined && role !== 'mahasiswa') {
      return res.status(400).json({ error: 'Pendaftaran mandiri hanya untuk akun mahasiswa.' });
    }
    if (cleanName.length < 2 || cleanName.length > 120) {
      return res.status(400).json({ error: 'Masukkan nama lengkap dengan 2–120 karakter.' });
    }
    if (!/^\d{12}$/.test(cleanNim)) {
      return res.status(400).json({ error: 'NIM harus terdiri dari 12 angka.' });
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Kata sandi harus terdiri dari 8–128 karakter.' });
    }

    try {
      const passwordHash = await hashRegisteredPassword(password);
      const student = registerStudent(cleanName, cleanNim, passwordHash);
      if (!student) {
        return res.status(409).json({ error: 'NIM sudah terdaftar. Silakan masuk dengan akun Anda.' });
      }
      return res.status(201).json({ user: serializeUser(student) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/login', async (req, res, next) => {
    const { username, password, role } = req.body || {};
    const cleanUsername = String(username || '').trim();

    if (!cleanUsername || typeof password !== 'string' || !password || password.length > 128) {
      return res.status(401).json({ error: 'Username dan password wajib diisi' });
    }

    try {
      const userRow = db
        .prepare('SELECT * FROM users WHERE username = ?')
        .get(cleanUsername);

      if (!userRow || !(await verifyPassword(password, userRow.password_hash))) {
        return res.status(401).json({ error: 'Username atau password tidak valid' });
      }

      if (role !== undefined && role !== userRow.role) {
        return res.status(401).json({ error: 'Akun ini tidak cocok dengan peran yang dipilih.' });
      }

      const user = serializeUser(userRow);
      return res.json({ user, token: createDemoToken(user) });
    } catch (err) {
      return next(err);
    }
  });

  router.post('/quick-switch', (req, res) => {
    const { role, userId } = req.body || {};

    let userRow = null;
    if (userId !== undefined && userId !== null && userId !== '') {
      const targetId = Number(userId);
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'userId tidak valid' });
      }
      if (role !== undefined && role !== null && role !== '') {
        if (!VALID_ROLES.includes(role)) {
          return res.status(400).json({ error: 'Peran aktor tidak valid' });
        }
        userRow = db
          .prepare('SELECT * FROM users WHERE id = ? AND role = ? AND is_demo = 1')
          .get(targetId, role);
      } else {
        userRow = db.prepare('SELECT * FROM users WHERE id = ? AND is_demo = 1').get(targetId);
      }
    } else {
      if (!VALID_ROLES.includes(role)) {
        return res.status(400).json({ error: 'Peran aktor tidak valid' });
      }
      userRow = db
        .prepare('SELECT * FROM users WHERE role = ? AND is_demo = 1 ORDER BY id ASC LIMIT 1')
        .get(role);
    }

    if (!userRow) {
      return res.status(404).json({ error: 'Aktor tidak ditemukan' });
    }

    const user = serializeUser(userRow);
    return res.json({ user, token: createDemoToken(user) });
  });

  return router;
}
