import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createDemoToken } from '../src/utils/demoSession.js';

import { initDb, closeDb } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { createApp } from '../src/app.js';
import { UPLOADS_DIR } from '../src/middleware/upload.js';

const SAMPLE_PDF_BUFFER = Buffer.from(
  '%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF'
);
const SAMPLE_TXT_BUFFER = Buffer.from('Ini bukan dokumen PDF, melainkan teks biasa.');

function snapshotUploadsDir() {
  if (!fs.existsSync(UPLOADS_DIR)) {
    return new Set();
  }
  return new Set(fs.readdirSync(UPLOADS_DIR));
}

function cleanupNewUploads(baselineFiles) {
  if (!fs.existsSync(UPLOADS_DIR)) return;
  for (const entry of fs.readdirSync(UPLOADS_DIR)) {
    if (!baselineFiles.has(entry)) {
      fs.rmSync(path.join(UPLOADS_DIR, entry), { force: true });
    }
  }
}

describe('SISRI To-Be Backend HTTP API Integration Tests (Supertest + Temp SQLite)', () => {
  let uploadsHadDirBefore = false;
  let baselineUploadFiles = new Set();
  let tmpDir;
  let db;
  let app;

  before(() => {
    uploadsHadDirBefore = fs.existsSync(UPLOADS_DIR);
    baselineUploadFiles = snapshotUploadsDir();
  });

  after(() => {
    cleanupNewUploads(baselineUploadFiles);
    if (!uploadsHadDirBefore && fs.existsSync(UPLOADS_DIR)) {
      const remaining = fs.readdirSync(UPLOADS_DIR);
      if (remaining.length === 0) {
        fs.rmdirSync(UPLOADS_DIR);
      }
    }
  });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisri-api-integration-'));
    const tmpDbPath = path.join(tmpDir, 'sisri-test.db');
    db = initDb(tmpDbPath);
    seedDatabase(db);
    app = createApp(db);
  });

  afterEach(() => {
    closeDb();
    cleanupNewUploads(baselineUploadFiles);
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  function panelPost(url, role = 'dp1') {
    const [, id] = /\/(\d+)\//.exec(url);
    const column = { dp1: 'ketua_penguji_id', dp2: 'dp2_id', penguji_utama: 'penguji_utama_id',
      penguji_anggota: 'penguji_anggota_id', dosen_wali: 'dosen_wali_id', dospem_lain: 'dospem_lain_id',
      penguji: 'penguji_utama_id' }[role];
    const actor = db.prepare(`SELECT c.dosen_wali_id, c.dospem_lain_id, u.* FROM ujian_sessions u
      JOIN skripsi_cases c ON c.id = u.case_id
      WHERE u.case_id = ? AND u.jenis = ? ORDER BY u.id DESC LIMIT 1`).get(id, url.includes('/sempro/') ? 'SEMPRO' : 'SIDANG');
    return request(app).post(url).set('Authorization', `Bearer ${createDemoToken({ id: actor[column] })}`);
  }

  describe('Health & Auth Endpoints (/api/health, /api/auth/*)', () => {
    it('GET /api/health returns service status ok and GET unknown route returns 404 JSON', async () => {
      const healthRes = await request(app).get('/api/health').expect(200);
      assert.equal(healthRes.body.status, 'ok');
      assert.equal(healthRes.body.service, 'sisri-tobe-utm-server');
      assert.ok(Date.parse(healthRes.body.timestamp) > 0);

      const notFoundRes = await request(app).get('/api/does-not-exist').expect(404);
      assert.ok(notFoundRes.body.error);
    });

    it('GET /api/auth/actors returns 11 actors and 6 lecturers without leaking password_hash', async () => {
      const res = await request(app).get('/api/auth/actors').expect(200);
      assert.equal(res.body.actors.length, 11);
      assert.equal(res.body.lecturers.length, 6);

      for (const actor of res.body.actors) {
        assert.equal('password_hash' in actor, false);
        assert.equal('passwordHash' in actor, false);
        assert.ok(actor.id);
        assert.ok(actor.role);
      }

      const lecturerRoles = new Set(res.body.lecturers.map((l) => l.role));
      assert.deepEqual(
        [...lecturerRoles].sort(),
        ['dosen_wali', 'dospem_lain', 'penguji']
      );
    });

    it('POST /api/auth/login authenticates valid credentials and rejects invalid credentials with 401', async () => {
      const validRes = await request(app)
        .post('/api/auth/login')
        .send({ username: '240411100108', password: 'sisri2026' })
        .expect(200);

      assert.equal(validRes.body.user.username, '240411100108');
      assert.equal(validRes.body.user.role, 'mahasiswa');
      assert.equal(validRes.body.user.nim, '240411100108');
      assert.match(validRes.body.token, /^sisri-demo\./);

      for (const [username, role] of [
        ['198306072006042001', 'dosen_wali'],
        ['197804122005011002', 'dospem_lain'],
        ['197501102002121001', 'penguji'],
        ['prodi01', 'prodi'],
      ]) {
        const scopedRes = await request(app)
          .post('/api/auth/login')
          .send({ username, password: 'sisri2026', role })
          .expect(200);
        assert.equal(scopedRes.body.user.role, role);
      }

      const wrongRoleRes = await request(app)
        .post('/api/auth/login')
        .send({ username: '197501102002121001', password: 'sisri2026', role: 'mahasiswa' })
        .expect(401);
      assert.ok(wrongRoleRes.body.error);
      assert.equal(wrongRoleRes.body.token, undefined);

      const wrongPassRes = await request(app)
        .post('/api/auth/login')
        .send({ username: '240411100108', password: 'wrong-password' })
        .expect(401);
      assert.ok(wrongPassRes.body.error);

      const missingRes = await request(app)
        .post('/api/auth/login')
        .send({ username: '', password: '' })
        .expect(401);
      assert.ok(missingRes.body.error);
    });

    it('POST /api/auth/quick-switch switches by role or userId and validates inputs', async () => {
      const prodiRes = await request(app)
        .post('/api/auth/quick-switch')
        .send({ role: 'prodi' })
        .expect(200);
      assert.equal(prodiRes.body.user.role, 'prodi');
      assert.equal(prodiRes.body.user.username, 'prodi01');
      assert.match(prodiRes.body.token, /^sisri-demo\./);

      const specificStudentRes = await request(app)
        .post('/api/auth/quick-switch')
        .send({ role: 'mahasiswa', userId: 2 })
        .expect(200);
      assert.equal(specificStudentRes.body.user.id, 2);
      assert.equal(specificStudentRes.body.user.nim, '240411100129');

      await request(app)
        .post('/api/auth/quick-switch')
        .send({ role: 'invalid_role' })
        .expect(400);

      await request(app)
        .post('/api/auth/quick-switch')
        .send({ role: 'mahasiswa', userId: 999 })
        .expect(404);
    });

    it('registers a student and their initial case without enabling quick-switch into the account', async () => {
      const credentials = { name: 'Mahasiswa Uji', nim: '240411109901', password: 'sandi-uji-2026' };

      await request(app).post('/api/auth/register')
        .send({ ...credentials, role: 'sistem' }).expect(400);
      await request(app).post('/api/auth/register')
        .send({ ...credentials, nim: 'abc', password: 'short' }).expect(400);

      const registration = await request(app).post('/api/auth/register')
        .send(credentials).expect(201);
      const { user } = registration.body;
      assert.equal(user.nim, credentials.nim);
      assert.equal(user.role, 'mahasiswa');
      assert.equal(user.isDemo, false);
      assert.equal('password_hash' in user, false);
      assert.match(db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id).password_hash, /^scrypt\$/);

      await request(app).post('/api/auth/register')
        .send(credentials).expect(409);
      await request(app).post('/api/auth/register')
        .send({ ...credentials, nim: '240411100108' }).expect(409);
      await request(app).post('/api/auth/quick-switch')
        .send({ role: 'mahasiswa', userId: user.id }).expect(404);
      await request(app).post('/api/auth/quick-switch')
        .send({ userId: user.id }).expect(404);
      const demoActors = await request(app).get('/api/auth/actors').expect(200);
      assert.equal(demoActors.body.actors.some((actor) => actor.id === user.id), false);

      const casesResponse = await request(app).get('/api/skripsi')
        .query({ mahasiswaId: user.id }).expect(200);
      const [initialCase] = casesResponse.body.cases;
      assert.equal(casesResponse.body.cases.length, 1);
      assert.equal(initialCase.currentStage, 'INITIATION');
      assert.equal(initialCase.mahasiswa.isDemo, false);
      assert.equal(initialCase.external.sksTotal, 0);
      assert.equal(initialCase.dosenWali.id, 4);
      assert.equal(initialCase.ujianSessions.length, 0);
      assert.equal(initialCase.majelis.dp1, null);
      assert.match(initialCase.majelis.penguji_anggota?.name ?? '', /Arik Kurniawati/);
      assert.notEqual(initialCase.majelis.penguji_anggota.id, initialCase.majelis.penguji_utama.id);

      await request(app).post(`/api/skripsi/${initialCase.id}/initiate`)
        .send({ jalur: 'Skripsi Reguler', dospemLainId: 5, topik: 'Topik mahasiswa baru' }).expect(422);
      await request(app).post(`/api/skripsi/${initialCase.id}/initiate`)
        .send({ jalur: 'Skripsi Reguler', posisi_dosen_wali: 'DP2', dospemLainId: 5, topik: 'Topik mahasiswa baru' }).expect(200);
      await request(app).post('/api/external/reset-demo').expect(200);
      const persisted = await request(app).get(`/api/skripsi/${initialCase.id}`).expect(200);
      assert.equal(persisted.body.data.currentStage, 'API_VALIDATION');
      assert.equal(persisted.body.data.topik, 'Topik mahasiswa baru');

      const login = await request(app).post('/api/auth/login')
        .send({ username: credentials.nim, password: credentials.password, role: 'mahasiswa' }).expect(200);
      assert.equal(login.body.user.id, user.id);
      await request(app).post('/api/auth/login')
        .send({ username: credentials.nim, password: 'wrong-password' }).expect(401);
    });
  });

  describe('Skripsi Queries & Multipart PDF Upload Validation', () => {
    it('GET /api/skripsi and GET /api/skripsi/:id return canonical SkripsiCaseDTO shapes and validate IDs', async () => {
      const listRes = await request(app).get('/api/skripsi').expect(200);
      assert.equal(listRes.body.cases.length, 3);

      const filteredRes = await request(app)
        .get('/api/skripsi')
        .query({ mahasiswaId: 1, stage: 'INITIATION' })
        .expect(200);
      assert.equal(filteredRes.body.cases.length, 1);
      assert.equal(filteredRes.body.cases[0].mahasiswa.nim, '240411100108');

      const detailRes = await request(app).get('/api/skripsi/1').expect(200);
      const dto = detailRes.body.data;
      assert.equal(dto.id, 1);
      assert.equal(dto.currentStage, 'INITIATION');
      assert.equal(dto.stageNumber, 1);
      assert.ok(dto.external);
      assert.ok(dto.mbkm);
      assert.ok(dto.apiValidation);
      assert.ok(dto.formApproval);
      assert.ok(dto.bab13);
      assert.ok(dto.bab45);
      assert.ok(Array.isArray(dto.bimbinganLogs));
      assert.ok(Array.isArray(dto.ujianSessions));
      assert.ok(dto.finalGrading);
      assert.ok(Array.isArray(dto.auditLogs));

      await request(app).get('/api/skripsi/9999').expect(404);
      await request(app).get('/api/skripsi/not-an-id').expect(400);
    });

    it('accepts valid multipart PDF uploads and rejects non-PDF .txt uploads with HTTP 400 JSON', async () => {
      // Non-PDF .txt rejection on Stage 1 initiate
      const txtInitiate = await request(app)
        .post('/api/skripsi/1/initiate')
        .field('jalur', 'MBKM Riset')
        .field('posisiWali', 'Dospem 1')
        .field('dospemLainId', '5')
        .field('topik', 'Riset MBKM')
        .attach('file', SAMPLE_TXT_BUFFER, {
          filename: 'catatan.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      assert.match(txtInitiate.body.error, /PDF/i);

      // Non-PDF .txt rejection on requiredPdfUpload endpoint (bimbingan draft on Case 2 moved or sempro revisi)
      const txtSempro = await request(app)
        .post('/api/ujian/2/sempro/revisi')
        .attach('file', SAMPLE_TXT_BUFFER, {
          filename: 'bukan_pdf.txt',
          contentType: 'text/plain',
        })
        .expect(400);
      assert.match(txtSempro.body.error, /PDF/i);

      // Missing file rejection on requiredPdfUpload endpoint
      const missingFileRes = await request(app)
        .post('/api/ujian/2/sempro/revisi')
        .expect(400);
      assert.match(missingFileRes.body.error, /wajib diunggah/i);

      // Valid PDF upload succeeds and is served via /uploads static path
      const validPdfRes = await request(app)
        .post('/api/skripsi/1/initiate')
        .field('jalur', 'MBKM Riset')
        .field('posisiWali', 'Dospem 1')
        .field('dospemLainId', '5')
        .field('topik', 'Transformasi BPMN SISRI UTM')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'laporan_mbkm_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);

      assert.equal(validPdfRes.body.data.mbkm.fileName, 'laporan_mbkm_elghifary.pdf');
      assert.equal(validPdfRes.body.data.mbkm.rubrikAutoOk, true);
      assert.match(validPdfRes.body.data.mbkm.fileUrl, /^\/uploads\/.*\.pdf$/);

      const staticDownload = await request(app)
        .get(validPdfRes.body.data.mbkm.fileUrl)
        .expect(200);
      assert.deepEqual(staticDownload.body, SAMPLE_PDF_BUFFER);

      // MBKM Riset without file returns HTTP 422
      await request(app)
        .post('/api/skripsi/1/initiate')
        .send({
          jalur: 'MBKM Riset',
          posisiWali: 'Dospem 1',
          dospemLainId: 5,
          topik: 'Tanpa Berkas MBKM',
        })
        .expect(422);
    });
  });

  describe('Stage 1 -> Stage 2 Gateway Block & Restore via External Simulator', () => {
    it('blocks Stage 2 with HTTP 422 when SKS < 110 / KRS false / Perpus false, then passes HTTP 200 after restore', async () => {
      // Initiate Reguler via JSON directly into API_VALIDATION
      const initRes = await request(app)
        .post('/api/skripsi/1/initiate')
        .send({
          jalur: 'Skripsi Reguler',
          posisiWali: 'Dospem 1',
          dospemLainId: 5,
          topik: 'Integrasi SIAKAD Berbasis REST API',
        })
        .expect(200);
      assert.equal(initRes.body.data.currentStage, 'API_VALIDATION');

      // Check initial external status
      const statusBefore = await request(app).get('/api/external/status/1').expect(200);
      assert.equal(statusBefore.body.external.sksTotal, 132);
      assert.equal(statusBefore.body.external.krsSkripsiAktif, true);
      assert.equal(statusBefore.body.external.bebasPerpus, true);

      // Mutate external prerequisites to fail all 3 checks
      const simFailRes = await request(app)
        .patch('/api/external/simulator/1')
        .send({
          sksTotal: 105,
          krsSkripsiAktif: false,
          bebasPerpus: false,
        })
        .expect(200);
      assert.equal(simFailRes.body.external.sksTotal, 105);
      assert.equal(simFailRes.body.external.krsSkripsiAktif, false);
      assert.equal(simFailRes.body.external.bebasPerpus, false);

      // Stage 2 must return HTTP 422 GATEWAY_BLOCKED
      const blockedRes = await request(app)
        .post('/api/skripsi/1/validate-api')
        .expect(422);
      assert.ok(blockedRes.body.error);
      assert.equal(blockedRes.body.missingPrerequisites.length, 3);
      assert.equal(blockedRes.body.data.currentStage, 'API_VALIDATION');
      assert.equal(blockedRes.body.data.stageStatus, 'GATEWAY_BLOCKED');

      // Restore prerequisites via simulator
      const simRestoreRes = await request(app)
        .patch('/api/external/simulator/1')
        .send({
          sksTotal: 132,
          krsSkripsiAktif: true,
          bebasPerpus: true,
        })
        .expect(200);
      assert.equal(simRestoreRes.body.external.sksTotal, 132);
      assert.equal(simRestoreRes.body.external.krsSkripsiAktif, true);
      assert.equal(simRestoreRes.body.external.bebasPerpus, true);

      // Retry Stage 2 must now return HTTP 200 and advance to Stage 3
      const passRes = await request(app)
        .post('/api/skripsi/1/validate-api')
        .expect(200);
      assert.equal(passRes.body.data.apiValidation.validated, true);
      assert.equal(passRes.body.data.currentStage, 'FORM_APPROVAL');
      assert.equal(passRes.body.data.stageStatus, 'ACTIVE');
    });
  });

  describe('Full Stage 1 -> Stage 8 Flow Over HTTP + Schedules, Audit Logs & Reset Demo', () => {
    for (const posisi of ['DP1', 'DP2']) it(`completes all eight stages, four-party joins and SIAKAD sync with Dosen Wali as ${posisi}`, async () => {
      // Stage 1: MBKM Riset multipart PDF initiate -> Prodi 1-click approve
      const initMbkm = await request(app)
        .post('/api/skripsi/1/initiate')
        .field('jalur', 'MBKM Riset')
        .field('posisi_dosen_wali', posisi)
        .field('dospemLainId', '5')
        .field('topik', 'Otomasi Layanan Skripsi Terintegrasi')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'konversi_mbkm.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      assert.equal(initMbkm.body.data.currentStage, 'INITIATION');
      assert.equal(initMbkm.body.data.stageStatus, 'WAITING_GATEWAY');
      assert.equal(initMbkm.body.data.mbkm.rubrikAutoOk, true);

      const mbkmApproved = await request(app)
        .post('/api/skripsi/1/mbkm-approve')
        .send({ actorName: 'Koordinator Skripsi Prodi IF' })
        .expect(200);
      assert.equal(mbkmApproved.body.data.mbkm.prodiApproved, true);
      assert.equal(mbkmApproved.body.data.currentStage, 'API_VALIDATION');

      // Stage 2: API Validation
      const apiPass = await request(app)
        .post('/api/skripsi/1/validate-api')
        .expect(200);
      assert.equal(apiPass.body.data.currentStage, 'FORM_APPROVAL');

      // Stage 3: Form Terpadu (verify similarity block -> valid submit -> AND1 x2)
      const dupTitleRes = await request(app)
        .post('/api/skripsi/1/form-terpadu')
        .send({
          judul: 'Deteksi Anomali Lalu Lintas Jaringan Akademik Menggunakan Isolation Forest dan Autoencoder',
          abstrak: 'Uji tolak kemiripan judul >= 25%.',
        })
        .expect(422);
      assert.ok(dupTitleRes.body.similarityPct >= 25);

      const formSubmitted = await request(app)
        .post('/api/skripsi/1/form-terpadu')
        .send({
          judul: 'Arsitektur Event-Driven Workflow BPMN 2.0 untuk Digitalisasi Administrasi Tugas Akhir UTM',
          abstrak: 'Merancang orkestrasi proses tugas akhir otomatis berbasis REST API dan SQLite.',
          posisi_dosen_wali: posisi,
          dospemLainId: 5,
        })
        .expect(200);
      assert.equal(formSubmitted.body.data.formApproval.submitted, true);
      assert.equal(formSubmitted.body.data.stageStatus, 'WAITING_GATEWAY');
      assert.ok(formSubmitted.body.data.formApproval.slaDeadline);

      // Test rework loop on form-approve before parallel approval
      const formRejected = await request(app)
        .post('/api/skripsi/1/form-approve')
        .send({
          role: 'dospem_lain',
          approved: false,
          catatan: 'Tambahkan ruang lingkup evaluasi KPI',
        })
        .expect(200);
      assert.equal(formRejected.body.data.stageStatus, 'REWORK_REQUIRED');
      assert.equal(formRejected.body.data.formApproval.dospemApproved, false);

      await request(app)
        .post('/api/skripsi/1/form-terpadu')
        .send({
          judul: 'Arsitektur Event-Driven Workflow BPMN 2.0 untuk Digitalisasi Administrasi Tugas Akhir UTM',
          abstrak: 'Merancang orkestrasi proses tugas akhir otomatis berbasis REST API, SQLite, dan evaluasi KPI.',
          posisi_dosen_wali: posisi,
          dospemLainId: 5,
        })
        .expect(200);

      const formWali = await request(app)
        .post('/api/skripsi/1/form-approve')
        .send({ role: 'dosen_wali', approved: true })
        .expect(200);
      assert.equal(formWali.body.data.currentStage, 'FORM_APPROVAL');
      assert.equal(formWali.body.data.formApproval.waliApproved, true);

      const formJoin = await request(app)
        .post('/api/skripsi/1/form-approve')
        .send({ role: 'dospem_lain', approved: true })
        .expect(200);
      assert.equal(formJoin.body.data.currentStage, 'BAB13_GUIDANCE');
      assert.equal(formJoin.body.data.stageStatus, 'ACTIVE');

      // Stage 4: BAB13 draft upload (with optional log fields) + bimbingan log + AND2 validate x2
      const bab13Draft = await request(app)
        .post('/api/bimbingan/1/draft')
        .field('tahap', 'BAB13')
        .field('tanggalBimbingan', '2026-11-28')
        .field('tanggalInput', '2026-11-29')
        .field('materi', 'Draf awal Bab 1-3 BPMN To-Be')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'draft_bab13_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      assert.equal(bab13Draft.body.data.bab13.draftName, 'draft_bab13_elghifary.pdf');
      assert.equal(bab13Draft.body.data.stageStatus, 'WAITING_GATEWAY');
      assert.equal(bab13Draft.body.data.bimbinganLogs.length, 1);

      const bab13Log = await request(app)
        .post('/api/bimbingan/1/log')
        .send({
          tahap: 'BAB13',
          tanggalBimbingan: '2026-12-01',
          tanggalInput: '2026-12-02',
          materi: 'Finalisasi Bab 1-3 dan rancangan BPMN To-Be',
          catatanDosen: 'Siap Seminar Proposal',
        })
        .expect(200);
      assert.equal(bab13Log.body.data.bimbinganLogs.length, 2);
      assert.equal(bab13Log.body.data.bimbinganLogs[1].selisihHari, 1);
      assert.equal(bab13Log.body.data.bimbinganLogs[1].tepatWaktu, true);

      await request(app)
        .post('/api/bimbingan/1/validate')
        .send({ tahap: 'BAB13', role: 'dosen_wali', approved: true })
        .expect(200);

      const bab13Done = await request(app)
        .post('/api/bimbingan/1/validate')
        .send({ tahap: 'BAB13', role: 'dospem_lain', approved: true })
        .expect(200);
      assert.equal(bab13Done.body.data.currentStage, 'SEMPRO');
      assert.equal(bab13Done.body.data.bab13.waliValid, true);
      assert.equal(bab13Done.body.data.bab13.dospemValid, true);

      // Stage 5: Sempro register + result (lulus)
      const semproReg = await request(app)
        .post('/api/ujian/1/sempro/register')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'naskah_sempro_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      assert.equal(semproReg.body.data.ujianSessions.length, 1);
      assert.equal(semproReg.body.data.ujianSessions[0].jenis, 'SEMPRO');
      assert.equal(semproReg.body.data.ujianSessions[0].status, 'SCHEDULED');

      const panel = semproReg.body.data.ujianSessions[0].majelis;
      assert.equal(panel.dp1.id, posisi === 'DP1' ? 4 : 5);
      assert.equal(panel.dp2.id, posisi === 'DP1' ? 5 : 4);
      assert.equal(new Set(Object.values(panel).map(({ id }) => id)).size, 4);
      await request(app).post('/api/ujian/1/sempro/result').send({ keputusan: 'lulus', nilaiSempro: 88 }).expect(401);
      await panelPost('/api/ujian/1/sempro/result', 'penguji_utama')
        .send({ keputusan: 'lulus', nilaiSempro: 88 }).expect(403);
      for (const role of ['penguji_utama', 'penguji_anggota']) {
        const evaluation = await panelPost('/api/ujian/1/sempro/evaluation', role)
          .send({ role, nilai: 89, catatan: 'Perjelas metode.' }).expect(200);
        assert.equal(evaluation.body.data.ujianSessions[0].evaluasi[role], 'Perjelas metode.');
      }
      const semproPass = await panelPost('/api/ujian/1/sempro/result')
        .send({
          keputusan: 'revisi',
          nilaiSempro: 88,
          catatanRevisi: 'Lanjutkan implementasi Bab 4-5',
        })
        .expect(200);
      assert.equal(semproPass.body.data.ujianSessions[0].status, 'REVISI');
      await request(app).post('/api/ujian/1/sempro/revisi')
        .attach('file', SAMPLE_PDF_BUFFER, { filename: 'revisi-panel-sempro.pdf', contentType: 'application/pdf' }).expect(200);
      for (const role of ['dp1', 'dp2', 'penguji_utama', 'penguji_anggota']) {
        const reviewed = await panelPost('/api/ujian/1/sempro/validate-revisi', role).send({ role, approved: true }).expect(200);
        assert.equal(reviewed.body.data.currentStage, role === 'penguji_anggota' ? 'BAB45_RESEARCH' : 'SEMPRO');
      }

      // Stage 6: BAB45 draft + log + AND4 validate x2
      const bab45Draft = await request(app)
        .post('/api/bimbingan/1/draft')
        .field('tahap', 'BAB45')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'draft_bab45_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      assert.equal(bab45Draft.body.data.bab45.draftName, 'draft_bab45_elghifary.pdf');

      const bab45Log = await request(app)
        .post('/api/bimbingan/1/log')
        .send({
          tahap: 'BAB45',
          tanggalBimbingan: '2026-11-24',
          tanggalInput: '2026-11-29',
          materi: 'Evaluasi 12 indikator KPI To-Be vs As-Is',
        })
        .expect(200);
      assert.equal(bab45Log.body.data.bimbinganLogs[2].selisihHari, 5);
      assert.equal(bab45Log.body.data.bimbinganLogs[2].tepatWaktu, false);

      await request(app)
        .post('/api/bimbingan/1/validate')
        .send({ tahap: 'BAB45', role: 'dosen_wali', approved: true })
        .expect(200);

      const bab45Done = await request(app)
        .post('/api/bimbingan/1/validate')
        .send({ tahap: 'BAB45', role: 'dospem_lain', approved: true })
        .expect(200);
      assert.equal(bab45Done.body.data.currentStage, 'SIDANG');

      // Stage 7: Sidang register (plagiarism > 20% & bebasPerpus false 422 block -> fix -> 200) + PP7 result
      await request(app)
        .patch('/api/external/simulator/1')
        .send({ plagiasiPct: 26, bebasPerpus: false })
        .expect(200);

      const uploadsCountBeforeBlockedSidang = fs.existsSync(UPLOADS_DIR)
        ? fs.readdirSync(UPLOADS_DIR).length
        : 0;

      const sidangBlocked = await request(app)
        .post('/api/ujian/1/sidang/register')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'naskah_sidang_blocked.pdf',
          contentType: 'application/pdf',
        })
        .expect(422);
      assert.equal(sidangBlocked.body.plagiasiPct, 26);
      assert.equal(sidangBlocked.body.bebasPerpus, false);
      assert.equal(sidangBlocked.body.reasons.length, 2);
      assert.match(sidangBlocked.body.error, /20%/);

      // Verify Express error handler cleaned up the rejected upload file on disk
      const uploadsCountAfterBlockedSidang = fs.existsSync(UPLOADS_DIR)
        ? fs.readdirSync(UPLOADS_DIR).length
        : 0;
      assert.equal(uploadsCountAfterBlockedSidang, uploadsCountBeforeBlockedSidang);

      const blockedCaseState = await request(app).get('/api/skripsi/1').expect(200);
      assert.equal(blockedCaseState.body.data.stageStatus, 'GATEWAY_BLOCKED');

      // Fix plagiarism <= 20% and register Sidang cleanly
      await request(app)
        .patch('/api/external/simulator/1')
        .send({ plagiasiPct: 11, bebasPerpus: true })
        .expect(200);

      const sidangReg = await request(app)
        .post('/api/ujian/1/sidang/register')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'naskah_sidang_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      const sidangSession = sidangReg.body.data.ujianSessions.find(
        (s) => s.jenis === 'SIDANG'
      );
      assert.ok(sidangSession);
      assert.equal(sidangSession.status, 'SCHEDULED');

      // PP7: Missing one of the four mandatory draft grades must return HTTP 422
      await panelPost('/api/ujian/1/sidang/result')
        .send({
          keputusan: 'lulus',
          draftNilaiWali: 85,
          draftNilaiDospem: 86,
          draftNilaiPenguji: 83,
        })
        .expect(422);

      // Submit all four PP7 draft grades -> Stage 8 FINAL_GRADING
      const sidangPass = await panelPost('/api/ujian/1/sidang/result')
        .send({
          keputusan: 'revisi',
          draftNilaiWali: 84,
          draftNilaiDospem: 86,
          draftNilaiPenguji: 82, nilaiPengujiAnggota: 84,
          catatanRevisi: 'Sangat baik',
        })
        .expect(200);
      assert.equal(sidangPass.body.data.currentStage, 'SIDANG');
      await request(app).post('/api/ujian/1/sidang/revisi')
        .attach('file', SAMPLE_PDF_BUFFER, { filename: 'revisi-panel-sidang.pdf', contentType: 'application/pdf' }).expect(200);
      for (const role of ['dp1', 'dp2', 'penguji_utama', 'penguji_anggota']) {
        const reviewed = await panelPost('/api/ujian/1/sidang/validate-revisi', role).send({ role, approved: true }).expect(200);
        assert.equal(reviewed.body.data.currentStage, role === 'penguji_anggota' ? 'FINAL_GRADING' : 'SIDANG');
      }
      const updatedSidang = sidangPass.body.data.ujianSessions.find(
        (s) => s.jenis === 'SIDANG'
      );
      assert.equal(updatedSidang.draftNilaiWali, 84);
      assert.equal(updatedSidang.draftNilaiDospem, 86);
      assert.equal(updatedSidang.draftNilaiPenguji, 82);

      // Stage 8: Final doc QR hash + AND6 grade-ratify x4 -> COMPLETED + SIAKAD sync
      const finalDocRes = await request(app)
        .post('/api/skripsi/1/final-doc')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'skripsi_final_qr_elghifary.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);
      assert.equal(
        finalDocRes.body.data.finalGrading.qrHash,
        'UTM-IF-SISRI-2026-0108-QR9X'
      );
      assert.ok(finalDocRes.body.data.finalGrading.slaDeadline);
      assert.equal(finalDocRes.body.data.stageStatus, 'WAITING_GATEWAY');

      const r1 = await panelPost('/api/skripsi/1/grade-ratify', 'dosen_wali')
        .send({ role: 'dosen_wali' })
        .expect(200);
      assert.equal(r1.body.data.finalGrading.nilaiWaliSah, true);
      assert.equal(r1.body.data.currentStage, 'FINAL_GRADING');

      const r2 = await panelPost('/api/skripsi/1/grade-ratify', 'dospem_lain')
        .send({ role: 'dospem_lain' })
        .expect(200);
      assert.equal(r2.body.data.finalGrading.nilaiDospemSah, true);
      assert.equal(r2.body.data.currentStage, 'FINAL_GRADING');

      const third = await panelPost('/api/skripsi/1/grade-ratify', 'penguji')
        .send({ role: 'penguji' })
        .expect(200);

      assert.equal(third.body.data.currentStage, 'FINAL_GRADING');
      const completed = await panelPost('/api/skripsi/1/grade-ratify', 'penguji_anggota')
        .send({ role: 'penguji_anggota' }).expect(200);

      assert.equal(completed.body.data.currentStage, 'COMPLETED');
      assert.equal(completed.body.data.stageNumber, 9);
      assert.equal(completed.body.data.stageStatus, 'COMPLETED');
      assert.equal(completed.body.data.finalGrading.nilaiPengujiSah, true);
      assert.equal(completed.body.data.finalGrading.nilaiAkhirAngka, 84);
      assert.equal(completed.body.data.finalGrading.nilaiAkhirHuruf, 'A');
      assert.equal(completed.body.data.finalGrading.syncedSiakad, true);
      assert.ok(completed.body.data.finalGrading.syncedSiakadAt);
      const mockSiakad = await request(app).get('/api/external/status/1').expect(200);
      assert.equal(mockSiakad.body.external.nilaiAkhirAngka, 84);
      assert.equal(mockSiakad.body.external.nilaiAkhirHuruf, 'A');

      // System endpoints verification after full completion: Schedules, Audit Logs, Reset Demo
      const schedulesRes = await request(app).get('/api/external/schedules').expect(200);
      assert.ok(schedulesRes.body.schedules.length >= 5);
      const case1Schedules = schedulesRes.body.schedules.filter((s) => s.caseId === 1);
      assert.equal(case1Schedules.length, 2);

      const auditAllRes = await request(app).get('/api/external/audit-logs').expect(200);
      assert.ok(auditAllRes.body.logs.length > 0);
      const auditCase1Res = await request(app)
        .get('/api/external/audit-logs')
        .query({ caseId: 1 })
        .expect(200);
      assert.ok(
        auditCase1Res.body.logs.some((log) => log.actionType === 'GRADE_AND6_SYNCED')
      );

      // Reset demo restores initial 3 cases cleanly
      const resetRes = await request(app).post('/api/external/reset-demo').expect(200);
      assert.equal(resetRes.body.cases.length, 3);
      const resetCase1 = resetRes.body.cases.find((c) => c.id === 1);
      assert.equal(resetCase1.currentStage, 'INITIATION');
      assert.equal(resetCase1.stageStatus, 'ACTIVE');
      assert.equal(resetCase1.finalGrading.syncedSiakad, false);
      assert.match(resetCase1.majelis.penguji_anggota?.name ?? '', /Arik Kurniawati/);
      const restored = resetRes.body.cases.find((item) => item.id === 3);
      assert.equal(restored.majelis.dp1.id, 6);
      assert.equal(Object.values(restored.majelis).filter(Boolean).length, 4);
    });

    it('handles Sempro & Sidang revision loops (AND3, AND5) and rejects bypassing AND6 over HTTP', async () => {
      // Seeded Case 2 (SEMPRO): revisi -> upload revisi -> AND3 (penguji + dosen_wali) -> BAB45_RESEARCH
      await panelPost('/api/ujian/2/sempro/result')
        .send({
          keputusan: 'revisi',
          nilaiSempro: 82,
          catatanRevisi: 'Perbaiki diagram arsitektur Bab 3',
        })
        .expect(200);

      await request(app)
        .post('/api/ujian/2/sempro/revisi')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'revisi_sempro_ainul.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);

      await panelPost('/api/ujian/2/sempro/validate-revisi', 'penguji')
        .send({ role: 'penguji', approved: true })
        .expect(200);

      await panelPost('/api/ujian/2/sempro/validate-revisi', 'dosen_wali')
        .send({ role: 'dosen_wali', approved: true })
        .expect(200);
      await panelPost('/api/ujian/2/sempro/validate-revisi', 'dp2').send({ role: 'dp2', approved: true }).expect(200);
      const semproAnd3 = await panelPost('/api/ujian/2/sempro/validate-revisi', 'penguji_anggota')
        .send({ role: 'penguji_anggota', approved: true }).expect(200);
      assert.equal(semproAnd3.body.data.currentStage, 'BAB45_RESEARCH');

      // Seeded Case 3 (SIDANG): revisi -> upload revisi -> AND5 x3 -> final-doc -> forceSlaFallback -> COMPLETED
      await panelPost('/api/ujian/3/sidang/result')
        .send({
          keputusan: 'revisi',
          draftNilaiWali: 77,
          draftNilaiDospem: 79,
          draftNilaiPenguji: 75, nilaiPengujiAnggota: 77,
          catatanRevisi: 'Lengkapi abstrak bahasa Inggris',
        })
        .expect(200);

      await request(app)
        .post('/api/ujian/3/sidang/revisi')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'revisi_sidang_mutia.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);

      await panelPost('/api/ujian/3/sidang/validate-revisi', 'penguji')
        .send({ role: 'penguji', approved: true })
        .expect(200);
      await panelPost('/api/ujian/3/sidang/validate-revisi', 'dosen_wali')
        .send({ role: 'dosen_wali', approved: true })
        .expect(200);
      await panelPost('/api/ujian/3/sidang/validate-revisi', 'dospem_lain')
        .send({ role: 'dospem_lain', approved: true })
        .expect(200);
      const sidangAnd5 = await panelPost('/api/ujian/3/sidang/validate-revisi', 'penguji_anggota')
        .send({ role: 'penguji_anggota', approved: true }).expect(200);
      assert.equal(sidangAnd5.body.data.currentStage, 'FINAL_GRADING');

      await request(app)
        .post('/api/skripsi/3/final-doc')
        .attach('file', SAMPLE_PDF_BUFFER, {
          filename: 'final_mutia.pdf',
          contentType: 'application/pdf',
        })
        .expect(200);

      await panelPost('/api/skripsi/3/grade-ratify')
        .send({ role: 'dp1', forceSlaFallback: true }).expect(422);
      for (const role of ['dp1', 'dp2', 'penguji_utama']) {
        await panelPost('/api/skripsi/3/grade-ratify', role).send({ role }).expect(200);
      }
      const slaFallback = await panelPost('/api/skripsi/3/grade-ratify', 'penguji_anggota')
        .send({ role: 'penguji_anggota' }).expect(200);

      assert.equal(slaFallback.body.data.currentStage, 'COMPLETED');
      assert.equal(slaFallback.body.data.finalGrading.nilaiAkhirAngka, 77);
      assert.equal(slaFallback.body.data.finalGrading.nilaiAkhirHuruf, 'B+');
      assert.equal(slaFallback.body.data.finalGrading.syncedSiakad, true);
    });
  });
});
