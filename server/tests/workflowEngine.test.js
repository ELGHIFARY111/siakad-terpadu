import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

import { initDb, getDb, closeDb, verifyPassword } from '../src/db/database.js';
import { seedDatabase } from '../src/db/seed.js';
import { scheduleExam, CANDIDATE_ROOMS, CANDIDATE_SLOTS } from '../src/services/autoScheduler.js';
import {
  STAGE_INDEX_MAP,
  WorkflowError,
  mapLetterGrade,
  getEnrichedCase,
  listEnrichedCases,
  initiateStage1,
  approveMbkmProdi,
  validateApiStage2,
  submitFormTerpadu,
  approveFormParallel,
  uploadBimbinganDraft,
  addBimbinganLog,
  validateBimbinganParallel,
  registerSempro,
  accSempro,
  submitSemproResult,
  uploadSemproRevisi,
  validateSemproRevisi,
  registerSidang,
  scheduleBatchExams,
  submitSidangResult,
  uploadSidangRevisi,
  validateSidangRevisi,
  uploadFinalDoc,
  ratifyFinalGrade,
} from '../src/services/workflowEngine.js';

describe('SISRI To-Be Backend Core (SQLite, Seed, Auto-Scheduler & BPMN Workflow Engine)', () => {
  let db;

  beforeEach(() => {
    db = initDb(':memory:');
    seedDatabase(db);
  });

  describe('Seed Data & Canonical SkripsiCaseDTO', () => {
    it('seeds all 12 actors with valid demo password and expected quotas', async () => {
      const users = db.prepare('SELECT * FROM users ORDER BY id ASC').all();
      assert.equal(users.length, 12);

      for (const u of users) {
        assert.equal(await verifyPassword('sisri2026', u.password_hash), true);
        assert.equal(await verifyPassword('wrongpass', u.password_hash), false);
      }

      const budi = users.find((u) => u.username === '197804122005011002');
      assert.equal(budi.role, 'dospem_lain');
      assert.equal(budi.kuota_terpakai, 4);
      assert.equal(budi.kuota_maks, 10);

      const siti = users.find((u) => u.username === '198709152014042001');
      assert.equal(siti.role, 'dospem_lain');
      assert.equal(siti.kuota_terpakai, 6);
      assert.equal(siti.kuota_maks, 10);
    });

    it('seeds 4 deterministic student cases covering Initiation, Sempro PENDING_ACC, Ready Batch, and Sidang SCHEDULED and is idempotent', () => {
      seedDatabase(db); // Second invocation resets cleanly without duplicates

      const cases = listEnrichedCases(db);
      assert.equal(cases.length, 4);

      const c1 = cases.find((c) => c.mahasiswa.nim === '240411100108');
      assert.equal(c1.mahasiswa.name, 'Mohammad Elghifary');
      assert.equal(c1.jalur, 'MBKM Riset');
      assert.equal(c1.currentStage, 'INITIATION');
      assert.equal(c1.stageNumber, STAGE_INDEX_MAP.INITIATION);

      const c2 = cases.find((c) => c.mahasiswa.nim === '240411100129');
      assert.equal(c2.mahasiswa.name, 'RB. Ainul Yakin');
      assert.equal(c2.jalur, 'Skripsi Reguler');
      assert.equal(c2.currentStage, 'SEMPRO');
      assert.equal(c2.ujianSessions.length, 1);
      assert.equal(c2.ujianSessions[0].jenis, 'SEMPRO');
      assert.equal(c2.ujianSessions[0].status, 'PENDING_ACC');
      assert.equal(c2.ujianSessions[0].accDp1, null);
      assert.equal(c2.ujianSessions[0].accDp2, null);
      assert.equal(c2.ujianSessions[0].accProdi, null);
      assert.equal(c2.ujianSessions[0].tanggal, null);
      assert.equal(c2.ujianSessions[0].ruang, null);

      const c3 = cases.find((c) => c.mahasiswa.nim === '240411100159');
      assert.equal(c3.mahasiswa.name, 'Mutia Awalul Syifani');
      assert.equal(c3.jalur, 'Skripsi Reguler');
      assert.equal(c3.currentStage, 'SIDANG');
      const scheduledSidang = c3.ujianSessions.find(
        (s) => s.jenis === 'SIDANG' && s.status === 'SCHEDULED'
      );
      assert.ok(scheduledSidang);

      const c4 = cases.find((c) => c.mahasiswa.nim === '240411100142');
      assert.equal(c4.mahasiswa.name, 'Salsa Nabila Putri');
      assert.equal(c4.currentStage, 'SEMPRO');
      assert.equal(c4.ujianSessions[0].status, 'READY_TO_SCHEDULE');
      assert.equal(c4.ujianSessions[0].accDp1, true);
      assert.equal(c4.ujianSessions[0].accDp2, true);
      assert.equal(c4.ujianSessions[0].accProdi, true);
    });

    it('returns full SkripsiCaseDTO shape and filters by mahasiswaId', () => {
      const filtered = listEnrichedCases(db, { mahasiswaId: 1 });
      assert.equal(filtered.length, 1);
      const dto = getEnrichedCase(db, filtered[0].id);

      assert.ok(dto.mahasiswa && dto.mahasiswa.nim === '240411100108');
      assert.ok(dto.dosenWali && dto.dosenWali.nip === '198306072006042001');
      assert.ok(dto.dospemLain && dto.dospemLain.kuotaMaks === 10);
      assert.ok(dto.penguji && dto.penguji.nip === '197501102002121001');
      assert.equal(typeof dto.external.sksTotal, 'number');
      assert.equal(typeof dto.external.krsSkripsiAktif, 'boolean');
      assert.equal(typeof dto.external.bebasPerpus, 'boolean');
      assert.ok('mbkm' in dto);
      assert.ok('apiValidation' in dto);
      assert.ok('formApproval' in dto);
      assert.ok('bab13' in dto);
      assert.ok('bab45' in dto);
      assert.ok(Array.isArray(dto.bimbinganLogs));
      assert.ok(Array.isArray(dto.ujianSessions));
      assert.ok('finalGrading' in dto);
      assert.ok(Array.isArray(dto.auditLogs));
      assert.equal(getEnrichedCase(db, 99999), null);
    });
  });

  describe('Stage 1 (INITIATION) — Direct to FORM_APPROVAL Without SKS/KRS/Perpus Checks', () => {
    it('advances Reguler directly to FORM_APPROVAL even when SKS/KRS/Perpus are zero', () => {
      db.prepare(
        'UPDATE external_student_records SET sks_total = 0, krs_skripsi_aktif = 0, bebas_perpus = 0 WHERE mahasiswa_id = 1'
      ).run();

      const updated = initiateStage1(db, 1, {
        jalur: 'Skripsi Reguler',
        posisiWali: 'Dospem 1',
        dospemLainId: 5,
        topik: 'Rekayasa Perangkat Lunak Berbasis Event',
      });

      assert.equal(updated.jalur, 'Skripsi Reguler');
      assert.equal(updated.currentStage, 'FORM_APPROVAL');
      assert.equal(updated.stageStatus, 'ACTIVE');
      assert.equal(updated.apiValidation.validated, true);
    });

    it('supports unified initiation + title/abstract submission in 1 step', () => {
      const submitted = initiateStage1(db, 1, {
        jalur: 'Skripsi Reguler',
        posisiWali: 'Dospem 1',
        dospemLainId: 5,
        topik: 'Sistem Akademik',
        judul: 'Rancang Bangun Sistem Informasi Skripsi Terintegrasi Berbasis Web',
        abstrak: 'Membantu pengajuan skripsi tanpa hambatan administratif.',
      });

      assert.equal(submitted.currentStage, 'FORM_APPROVAL');
      assert.equal(submitted.stageStatus, 'WAITING_GATEWAY');
      assert.equal(submitted.formApproval.submitted, true);
    });

    it('requires PDF upload for MBKM Riset and advances straight to FORM_APPROVAL after Prodi 1-click', () => {
      assert.throws(
        () =>
          initiateStage1(db, 1, {
            jalur: 'MBKM Riset',
            posisiWali: 'Dospem 2',
            dospemLainId: 6,
            topik: 'Riset BPMN MBKM',
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );

      const pendingProdi = initiateStage1(db, 1, {
        jalur: 'MBKM Riset',
        posisiWali: 'Dospem 2',
        dospemLainId: 6,
        topik: 'Transformasi Proses Bisnis MBKM Riset',
        fileMeta: { fileName: 'konversi_mbkm.pdf', filePath: 'uploads/konversi_mbkm.pdf' },
      });

      assert.equal(pendingProdi.currentStage, 'INITIATION');
      assert.equal(pendingProdi.stageStatus, 'WAITING_GATEWAY');
      assert.equal(pendingProdi.mbkm.rubrikAutoOk, true);
      assert.equal(pendingProdi.mbkm.prodiApproved, false);
      assert.equal(pendingProdi.mbkm.fileName, 'konversi_mbkm.pdf');
      assert.equal(pendingProdi.mbkm.fileUrl, '/uploads/konversi_mbkm.pdf');

      const approved = approveMbkmProdi(db, 1, 'Koordinator Skripsi Prodi IF');
      assert.equal(approved.mbkm.prodiApproved, true);
      assert.equal(approved.currentStage, 'FORM_APPROVAL');
      assert.equal(approved.stageStatus, 'ACTIVE');
    });
  });

  describe('Legacy API Validation Endpoint — Auto-Pass Without SKS/KRS/Perpus Block', () => {
    it('auto-passes without checking SKS, KRS, or Perpus even if zeroed out', () => {
      db.prepare("UPDATE skripsi_cases SET current_stage = 'API_VALIDATION', stage_status = 'ACTIVE' WHERE id = 1").run();
      db.prepare(
        'UPDATE external_student_records SET sks_total = 0, krs_skripsi_aktif = 0, bebas_perpus = 0 WHERE mahasiswa_id = 1'
      ).run();

      const passed = validateApiStage2(db, 1);
      assert.equal(passed.passed, true);
      assert.deepEqual(passed.missingPrerequisites, []);
      assert.equal(passed.caseData.apiValidation.validated, true);
      assert.equal(passed.caseData.currentStage, 'FORM_APPROVAL');
      assert.equal(passed.caseData.stageStatus, 'ACTIVE');
    });
  });

  describe('Stage 3 (FORM_APPROVAL) — Similarity, Quota, Rework Loop & AND1 Join', () => {
    beforeEach(() => {
      initiateStage1(db, 1, {
        jalur: 'Reguler',
        posisiWali: 'Dospem 1',
        dospemLainId: 5,
        topik: 'Sistem Cerdas',
      });
    });

    it('rejects titles with >= 25% similarity against existing thesis titles', () => {
      assert.throws(
        () =>
          submitFormTerpadu(db, 1, {
            judul: 'Deteksi Anomali Lalu Lintas Jaringan Akademik Menggunakan Isolation Forest dan Autoencoder',
            abstrak: 'Abstrak uji kemiripan tinggi.',
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 422 && err.details.similarityPct >= 25
      );
    });

    it('rejects co-advisor when guidance quota is full', () => {
      db.prepare('UPDATE users SET kuota_terpakai = 10, kuota_maks = 10 WHERE id = 5').run();

      assert.throws(
        () =>
          submitFormTerpadu(db, 1, {
            judul: 'Platform Monitoring Limbah Industri Batik Madura Menggunakan IoT LoRaWAN',
            abstrak: 'Abstrak unik.',
            dospemLainId: 5,
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );
    });

    it('runs AND1 parallel approval with rework loop and advances when both approve', () => {
      const submitted = submitFormTerpadu(db, 1, {
        judul: 'Platform Monitoring Limbah Industri Batik Madura Menggunakan IoT LoRaWAN',
        abstrak: 'Penelitian merancang sensor kualitas air limbah batik terintegrasi LoRaWAN.',
      });

      assert.equal(submitted.currentStage, 'FORM_APPROVAL');
      assert.equal(submitted.stageStatus, 'WAITING_GATEWAY');
      assert.equal(submitted.formApproval.submitted, true);
      assert.ok(submitted.similarityPct < 25);
      assert.equal(submitted.kuotaOk, true);
      assert.ok(submitted.formApproval.slaDeadline);

      // Rework loop: Dospem Lain rejects
      const rejected = approveFormParallel(db, 1, {
        role: 'dospem_lain',
        approved: false,
        catatan: 'Perjelas metrik akurasi sensor di abstrak',
      });
      assert.equal(rejected.stageStatus, 'REWORK_REQUIRED');
      assert.equal(rejected.formApproval.dospemApproved, false);
      assert.match(rejected.formApproval.catatanTolak, /sensor/);

      // Student resubmits
      const resubmitted = submitFormTerpadu(db, 1, {
        judul: 'Platform Monitoring Limbah Industri Batik Madura Menggunakan IoT LoRaWAN',
        abstrak: 'Penelitian merancang sensor pH dan COD berbasis LoRaWAN dengan akurasi > 95%.',
      });
      assert.equal(resubmitted.stageStatus, 'WAITING_GATEWAY');
      assert.equal(resubmitted.formApproval.waliApproved, null);
      assert.equal(resubmitted.formApproval.dospemApproved, null);

      // Partial approval (Wali only)
      const waliOnly = approveFormParallel(db, 1, { role: 'dosen_wali', approved: true });
      assert.equal(waliOnly.currentStage, 'FORM_APPROVAL');
      assert.equal(waliOnly.stageStatus, 'WAITING_GATEWAY');
      assert.equal(waliOnly.formApproval.waliApproved, true);

      // Join complete (Dospem Lain approves)
      const joined = approveFormParallel(db, 1, { role: 'dospem_lain', approved: true });
      assert.equal(joined.currentStage, 'BAB13_GUIDANCE');
      assert.equal(joined.stageStatus, 'ACTIVE');
      assert.equal(joined.formApproval.dospemApproved, true);
    });
  });

  describe('Stages 4 & 6 (BAB13_GUIDANCE & BAB45_RESEARCH) — <= 3 Day Log Control & AND2/AND4', () => {
    beforeEach(() => {
      initiateStage1(db, 1, {
        jalur: 'Reguler',
        posisiWali: 'Dospem 1',
        dospemLainId: 5,
        topik: 'IoT Batik',
      });
      submitFormTerpadu(db, 1, {
        judul: 'Platform Monitoring Limbah Industri Batik Madura Menggunakan IoT LoRaWAN',
        abstrak: 'Abstrak IoT Batik.',
      });
      approveFormParallel(db, 1, { role: 'dosen_wali', approved: true });
      approveFormParallel(db, 1, { role: 'dospem_lain', approved: true });
    });

    it('computes selisihHari and tepatWaktu (<= 3 days vs > 3 days) and enforces AND2 validation loop', () => {
      const withDraft = uploadBimbinganDraft(db, 1, {
        tahap: 'BAB13',
        fileMeta: { fileName: 'bab13_v1.pdf', filePath: 'uploads/bab13_v1.pdf' },
      });
      assert.equal(withDraft.bab13.draftName, 'bab13_v1.pdf');
      assert.equal(withDraft.stageStatus, 'WAITING_GATEWAY');

      const logOnTime = addBimbinganLog(db, 1, {
        tahap: 'BAB13',
        tanggalBimbingan: '2026-12-01',
        tanggalInput: '2026-12-03',
        materi: 'Revisi Bab 1 Latar Belakang',
      });
      assert.equal(logOnTime.bimbinganLogs[0].selisihHari, 2);
      assert.equal(logOnTime.bimbinganLogs[0].tepatWaktu, true);

      const logLate = addBimbinganLog(db, 1, {
        tahap: 'BAB13',
        tanggalBimbingan: '2026-11-20',
        tanggalInput: '2026-11-25',
        materi: 'Diskusi Bab 3 Metodologi',
      });
      assert.equal(logLate.bimbinganLogs[1].selisihHari, 5);
      assert.equal(logLate.bimbinganLogs[1].tepatWaktu, false);

      // Rework request
      const rejected = validateBimbinganParallel(db, 1, {
        tahap: 'BAB13',
        role: 'dosen_wali',
        approved: false,
        catatan: 'Tambahkan flowchart metodologi di Bab 3',
      });
      assert.equal(rejected.stageStatus, 'REWORK_REQUIRED');
      assert.match(rejected.bab13.revisiCatatan, /flowchart/);

      // Re-upload and validate both (AND2)
      uploadBimbinganDraft(db, 1, {
        tahap: 'BAB13',
        fileMeta: { fileName: 'bab13_v2.pdf', filePath: 'uploads/bab13_v2.pdf' },
      });
      validateBimbinganParallel(db, 1, { tahap: 'BAB13', role: 'dosen_wali', approved: true });
      const advanced = validateBimbinganParallel(db, 1, {
        tahap: 'BAB13',
        role: 'dospem_lain',
        approved: true,
      });

      assert.equal(advanced.currentStage, 'SEMPRO');
      assert.equal(advanced.stageStatus, 'ACTIVE');
      assert.equal(advanced.bab13.waliValid, true);
      assert.equal(advanced.bab13.dospemValid, true);
    });
  });

  describe('Sempro ACC Gate (DP1 + DP2 + Koorprodi) & Manual Prodi Scheduling', () => {
    it('requires DP1, DP2, and Koorprodi ACC before entering READY_TO_SCHEDULE and requires manual Prodi schedule', () => {
      // Seeded Case 2 starts at SEMPRO with PENDING_ACC
      const initial2 = getEnrichedCase(db, 2);
      assert.equal(initial2.ujianSessions[0].status, 'PENDING_ACC');
      assert.equal(initial2.ujianSessions[0].accProdi, null);
      assert.equal(initial2.ujianSessions[0].tanggal, null);
      assert.equal(initial2.ujianSessions[0].ruang, null);

      // Cannot submit exam result before ACC & scheduling
      assert.throws(
        () => submitSemproResult(db, 2, { actorId: 4, keputusan: 'lulus', nilaiSempro: 85 }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );

      // Penguji cannot ACC Sempro; wrong actor cannot ACC as Prodi
      assert.throws(
        () => accSempro(db, 2, { role: 'penguji_utama', actorId: 8, approved: true }),
        (err) => err instanceof WorkflowError && err.statusCode === 403
      );
      assert.throws(
        () => accSempro(db, 2, { role: 'prodi', actorId: 4, approved: true }),
        (err) => err instanceof WorkflowError && err.statusCode === 403
      );

      // DP1 + DP2 ACC alone keep status PENDING_ACC until Koorprodi also gives ACC
      const acc1 = accSempro(db, 2, { role: 'dosen_wali', actorId: 4, approved: true });
      assert.equal(acc1.ujianSessions[0].status, 'PENDING_ACC');
      assert.equal(acc1.ujianSessions[0].accDp1, true);

      const acc2 = accSempro(db, 2, { role: 'dospem_lain', actorId: 5, approved: true });
      assert.equal(acc2.ujianSessions[0].status, 'PENDING_ACC');
      assert.equal(acc2.ujianSessions[0].accDp2, true);
      assert.equal(acc2.ujianSessions[0].accProdi, null);

      // Koorprodi rejects -> REJECTED_ACC + REWORK_REQUIRED -> student resubmits resetting all 3 ACC flags
      const rejected = accSempro(db, 2, {
        role: 'prodi',
        actorId: 7,
        approved: false,
        catatan: 'Lengkapi Bab 3 sesuai arahan Koorprodi',
      });
      assert.equal(rejected.stageStatus, 'REWORK_REQUIRED');
      assert.equal(rejected.ujianSessions[0].status, 'REJECTED_ACC');
      assert.match(rejected.ujianSessions[0].accCatatan, /Koorprodi/);

      const resubmitted = registerSempro(db, 2, {
        fileName: 'proposal_ainul_revisi_acc.pdf',
        filePath: 'uploads/proposal_ainul_revisi_acc.pdf',
      });
      assert.equal(resubmitted.ujianSessions[0].status, 'PENDING_ACC');
      assert.equal(resubmitted.ujianSessions[0].accDp1, null);
      assert.equal(resubmitted.ujianSessions[0].accDp2, null);
      assert.equal(resubmitted.ujianSessions[0].accProdi, null);

      // DP1 + DP2 + Koorprodi ACC -> READY_TO_SCHEDULE (still no auto-assigned room/time)
      accSempro(db, 2, { role: 'dosen_wali', actorId: 4, approved: true });
      accSempro(db, 2, { role: 'dospem_lain', actorId: 5, approved: true });
      const accProdiDone = accSempro(db, 2, { role: 'prodi', actorId: 7, approved: true });
      assert.equal(accProdiDone.ujianSessions[0].status, 'READY_TO_SCHEDULE');
      assert.equal(accProdiDone.ujianSessions[0].accProdi, true);
      assert.equal(accProdiDone.ujianSessions[0].tanggal, null);

      // Scheduling without manual assignments must be rejected (no silent auto-fill)
      assert.throws(
        () => scheduleBatchExams(db, { jenis: 'ALL' }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );

      const case2SessionId = accProdiDone.ujianSessions[0].id;
      const case4SessionId = getEnrichedCase(db, 4).ujianSessions[0].id;

      // Rejects conflicting room in same batch
      assert.throws(
        () =>
          scheduleBatchExams(db, {
            assignments: [
              {
                sessionId: case2SessionId,
                tanggal: '2026-12-21',
                jamSlot: '09:00 WIB',
                ruang: 'Ruang Seminar IF-204',
                pengujiUtamaId: 8,
                pengujiAnggotaId: 10,
              },
              {
                sessionId: case4SessionId,
                tanggal: '2026-12-21',
                jamSlot: '09:00 WIB',
                ruang: 'Ruang Seminar IF-204',
                pengujiUtamaId: 11,
                pengujiAnggotaId: 10,
              },
            ],
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 409
      );

      // Rejects duplicate examiner or advisor serving as examiner
      assert.throws(
        () =>
          scheduleBatchExams(db, {
            assignments: [
              {
                sessionId: case2SessionId,
                tanggal: '2026-12-21',
                jamSlot: '09:00 WIB',
                ruang: 'Ruang Seminar IF-204',
                pengujiUtamaId: 8,
                pengujiAnggotaId: 8,
              },
            ],
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );

      // Rejects conflicting lecturer/examiner across different rooms at the same slot
      assert.throws(
        () =>
          scheduleBatchExams(db, {
            assignments: [
              {
                sessionId: case2SessionId,
                tanggal: '2026-12-21',
                jamSlot: '09:00 WIB',
                ruang: 'Lab RPL FT-UTM',
                pengujiUtamaId: 8,
                pengujiAnggotaId: 10,
              },
              {
                sessionId: case4SessionId,
                tanggal: '2026-12-21',
                jamSlot: '09:00 WIB',
                ruang: 'Ruang Seminar IF-204',
                pengujiUtamaId: 10,
                pengujiAnggotaId: 11,
              },
            ],
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 409
      );

      // Manual schedule both Case 2 and seeded Case 4 with Prodi's chosen rooms, slots, and examiners
      const batchResult = scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: case2SessionId,
            tanggal: '2026-12-21',
            jamSlot: '09:00 WIB',
            ruang: 'Lab RPL FT-UTM',
            pengujiUtamaId: 10,
            pengujiAnggotaId: 11,
          },
          {
            sessionId: case4SessionId,
            tanggal: '2026-12-21',
            jamSlot: '11:00 WIB',
            ruang: 'Ruang Seminar IF-204',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });
      assert.equal(batchResult.scheduledCount, 2);

      const scheduledCase2 = getEnrichedCase(db, 2);
      const scheduledCase4 = getEnrichedCase(db, 4);
      const s2 = scheduledCase2.ujianSessions[0];
      const s4 = scheduledCase4.ujianSessions[0];
      assert.equal(s2.status, 'SCHEDULED');
      assert.equal(s2.tanggal, '2026-12-21');
      assert.equal(s2.jamSlot, '09:00 WIB');
      assert.equal(s2.ruang, 'Lab RPL FT-UTM');
      assert.equal(s2.majelis.penguji_utama.id, 10);
      assert.equal(s2.majelis.penguji_anggota.id, 11);

      assert.equal(s4.status, 'SCHEDULED');
      assert.equal(s4.tanggal, '2026-12-21');
      assert.equal(s4.jamSlot, '11:00 WIB');
      assert.equal(s4.ruang, 'Ruang Seminar IF-204');
      assert.equal(s4.majelis.penguji_utama.id, 8);
      assert.equal(s4.majelis.penguji_anggota.id, 10);
    });

    it('avoids both room conflicts and lecturer conflicts against existing SCHEDULED sessions', () => {
      const scheduledSameLecturers = scheduleExam(db, {
        caseId: 1,
        jenis: 'SEMPRO',
        pengujiId: 8,
        dosenWaliId: 4,
        dospemLainId: 5,
      });

      assert.ok(CANDIDATE_ROOMS.includes(scheduledSameLecturers.ruang));
      assert.ok(CANDIDATE_SLOTS.includes(scheduledSameLecturers.jamSlot));

      const existing = db
        .prepare("SELECT s.*, c.dosen_wali_id, c.dospem_lain_id FROM ujian_sessions s JOIN skripsi_cases c ON c.id = s.case_id WHERE s.status = 'SCHEDULED'")
        .all();

      for (const e of existing) {
        if (e.tanggal === scheduledSameLecturers.tanggal && e.jam_slot === scheduledSameLecturers.jamSlot) {
          assert.notEqual(e.ruang, scheduledSameLecturers.ruang);
          assert.notEqual(e.penguji_id, scheduledSameLecturers.pengujiId);
          assert.notEqual(e.dosen_wali_id, 4);
        }
      }

      const differentLecturers = scheduleExam(db, {
        caseId: 1,
        jenis: 'SEMPRO',
        pengujiId: 99,
        dosenWaliId: 97,
        dospemLainId: 98,
      });
      const case3Session = existing.find((e) => e.case_id === 3);
      assert.equal(differentLecturers.tanggal, case3Session.tanggal);
      assert.equal(differentLecturers.jamSlot, '09:00 WIB');
      assert.equal(differentLecturers.ruang, 'Ruang Sidang R.302 FT UTM');
    });

    it('supports mengulang -> re-ACC -> manual reschedule and revisi AND3 validation on Case 2', () => {
      accSempro(db, 2, { role: 'dosen_wali', actorId: 4, approved: true });
      accSempro(db, 2, { role: 'dospem_lain', actorId: 5, approved: true });
      const ready1 = accSempro(db, 2, { role: 'prodi', actorId: 7, approved: true });
      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: ready1.ujianSessions[0].id,
            tanggal: '2026-12-22',
            jamSlot: '09:00 WIB',
            ruang: 'Ruang Seminar IF-204',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });

      const mengulang = submitSemproResult(db, 2, {
        actorId: 4,
        keputusan: 'mengulang',
        nilaiSempro: 52,
        catatanRevisi: 'Rumusan masalah belum sinkron dengan metode',
      });
      assert.equal(mengulang.currentStage, 'SEMPRO');
      assert.equal(mengulang.stageStatus, 'REWORK_REQUIRED');
      assert.equal(mengulang.ujianSessions[0].status, 'MENGULANG');

      // Re-apply attempt 2 -> ACC x3 -> manual reschedule
      const attempt2 = registerSempro(db, 2, {
        fileName: 'proposal_ainul_attempt2.pdf',
        filePath: 'uploads/proposal_ainul_attempt2.pdf',
      });
      assert.equal(attempt2.ujianSessions.length, 2);
      assert.equal(attempt2.ujianSessions[1].attemptNo, 2);
      assert.equal(attempt2.ujianSessions[1].status, 'PENDING_ACC');

      accSempro(db, 2, { role: 'dosen_wali', actorId: 4, approved: true });
      accSempro(db, 2, { role: 'dospem_lain', actorId: 5, approved: true });
      accSempro(db, 2, { role: 'prodi', actorId: 7, approved: true });
      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: attempt2.ujianSessions[1].id,
            tanggal: '2026-12-23',
            jamSlot: '11:00 WIB',
            ruang: 'Ruang Sidang R.302 FT UTM',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });

      // Revisi path + AND3
      const revisi = submitSemproResult(db, 2, {
        actorId: 4,
        keputusan: 'revisi',
        nilaiSempro: 81,
        catatanRevisi: 'Perbaiki tabel perbandingan metode',
      });
      assert.equal(revisi.stageStatus, 'REWORK_REQUIRED');
      assert.equal(revisi.ujianSessions[1].status, 'REVISI');

      uploadSemproRevisi(db, 2, {
        fileName: 'revisi_sempro_ainul.pdf',
        filePath: 'uploads/revisi_sempro_ainul.pdf',
      });

      const pengujiOnly = validateSemproRevisi(db, 2, { role: 'penguji', approved: true });
      assert.equal(pengujiOnly.currentStage, 'SEMPRO');
      assert.equal(pengujiOnly.stageStatus, 'WAITING_GATEWAY');

      validateSemproRevisi(db, 2, { role: 'dospem_lain', approved: true });
      const pendingAnd3 = validateSemproRevisi(db, 2, { role: 'dp1', approved: true });
      assert.equal(pendingAnd3.currentStage, 'SEMPRO');
      const and3Done = validateSemproRevisi(db, 2, { role: 'penguji_anggota', approved: true });
      assert.equal(and3Done.currentStage, 'BAB45_RESEARCH');
      assert.equal(and3Done.stageStatus, 'ACTIVE');
    });
  });

  describe('Stage 7 (SIDANG) & Stage 8 (FINAL_GRADING -> COMPLETED)', () => {
    it('registers Sidang without Perpus/Plagiasi block, schedules via batch, and enforces PP7 + AND5 + AND6', () => {
      // Even with plagiasi > 20% and bebas_perpus = 0, Sidang registration proceeds cleanly into READY_TO_SCHEDULE
      db.prepare(
        "UPDATE skripsi_cases SET current_stage = 'SIDANG', stage_status = 'ACTIVE' WHERE id = 1"
      ).run();
      db.prepare(
        'UPDATE external_student_records SET plagiasi_pct = 24, bebas_perpus = 0 WHERE mahasiswa_id = 1'
      ).run();

      const registered = registerSidang(db, 1, {
        fileName: 'skripsi_final_draft.pdf',
        filePath: 'uploads/skripsi_final_draft.pdf',
      });
      assert.equal(registered.ujianSessions.length, 1);
      assert.equal(registered.ujianSessions[0].jenis, 'SIDANG');
      assert.equal(registered.ujianSessions[0].status, 'READY_TO_SCHEDULE');
      assert.equal(registered.ujianSessions[0].tanggal, null);

      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: registered.ujianSessions[0].id,
            tanggal: '2026-12-24',
            jamSlot: '09:00 WIB',
            ruang: 'Ruang Sidang Utama FT-101 UTM',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });
      const scheduledCase1 = getEnrichedCase(db, 1);
      assert.equal(scheduledCase1.ujianSessions[0].status, 'SCHEDULED');
      assert.ok(scheduledCase1.ujianSessions[0].ruang);

      // Now test PP7 mandatory 4 draft grades on seeded Case 3
      assert.throws(
        () =>
          submitSidangResult(db, 3, {
            keputusan: 'lulus',
            draftNilaiWali: 85,
            draftNilaiDospem: 86,
            draftNilaiPenguji: 88,
          }),
        (err) => err instanceof WorkflowError && err.statusCode === 422
      );

      // Submit Sidang result with revisi + valid 3 draft grades
      const sidRevisi = submitSidangResult(db, 3, {
        keputusan: 'revisi',
        draftNilaiWali: 84,
        draftNilaiDospem: 86,
        draftNilaiPenguji: 82, nilaiPengujiAnggota: 84,
        catatanRevisi: 'Tambahkan uji signifikansi di Bab 4',
      });
      assert.equal(sidRevisi.stageStatus, 'REWORK_REQUIRED');

      uploadSidangRevisi(db, 3, {
        fileName: 'revisi_sidang_mutia.pdf',
        filePath: 'uploads/revisi_sidang_mutia.pdf',
      });

      // AND5 requires ALL 3 (Penguji + Wali + Dospem Lain)
      validateSidangRevisi(db, 3, { role: 'penguji', approved: true });
      const twoOfThree = validateSidangRevisi(db, 3, { role: 'dosen_wali', approved: true });
      assert.equal(twoOfThree.currentStage, 'SIDANG');

      const pendingAnd5 = validateSidangRevisi(db, 3, { role: 'dospem_lain', approved: true });
      assert.equal(pendingAnd5.currentStage, 'SIDANG');
      const and5Done = validateSidangRevisi(db, 3, { role: 'penguji_anggota', approved: true });
      assert.equal(and5Done.currentStage, 'FINAL_GRADING');
      assert.equal(and5Done.stageStatus, 'ACTIVE');

      // Stage 8: Upload final doc -> QR Hash -> AND6 Ratification -> SIAKAD Sync
      const withQr = uploadFinalDoc(db, 3, {
        fileName: 'naskah_akhir_mutia.pdf',
        filePath: 'uploads/naskah_akhir_mutia.pdf',
      });
      assert.equal(withQr.finalGrading.qrHash, 'UTM-IF-SISRI-2026-0159-QR9X');
      assert.ok(withQr.finalGrading.slaDeadline);
      assert.equal(withQr.stageStatus, 'WAITING_GATEWAY');

      const r1 = ratifyFinalGrade(db, 3, { role: 'dosen_wali' });
      assert.equal(r1.finalGrading.nilaiWaliSah, true);
      assert.equal(r1.currentStage, 'FINAL_GRADING');

      const r2 = ratifyFinalGrade(db, 3, { role: 'dospem_lain' });
      assert.equal(r2.finalGrading.nilaiDospemSah, true);
      assert.equal(r2.currentStage, 'FINAL_GRADING');

      const pendingAnd6 = ratifyFinalGrade(db, 3, { role: 'penguji_utama' });
      assert.equal(pendingAnd6.currentStage, 'FINAL_GRADING');
      const completed = ratifyFinalGrade(db, 3, { role: 'penguji_anggota' });
      assert.equal(completed.finalGrading.nilaiPengujiSah, true);
      assert.equal(completed.finalGrading.nilaiAkhirAngka, 84);
      assert.equal(completed.finalGrading.nilaiAkhirHuruf, 'A');
      assert.equal(completed.finalGrading.syncedSiakad, true);
      assert.ok(completed.finalGrading.syncedSiakadAt);
      assert.equal(completed.currentStage, 'COMPLETED');
      assert.equal(completed.stageNumber, 9);
      assert.equal(completed.stageStatus, 'COMPLETED');
    });

    it('requires four individual ratifications even when SLA expires', () => {
      // Case 3: direct lulus -> final doc -> SLA fallback
      submitSidangResult(db, 3, {
        keputusan: 'lulus',
        draftNilaiWali: 76,
        draftNilaiDospem: 78,
        draftNilaiPenguji: 74, nilaiPengujiAnggota: 76,
      });
      uploadFinalDoc(db, 3, {
        fileName: 'naskah_akhir_mutia.pdf',
        filePath: 'uploads/naskah_akhir_mutia.pdf',
      });

      assert.throws(() => ratifyFinalGrade(db, 3, { role: 'sistem', forceSlaFallback: true }), /AND6/);
      for (const role of ['dp1', 'dp2', 'penguji_utama']) ratifyFinalGrade(db, 3, { role });
      const completed = ratifyFinalGrade(db, 3, { role: 'penguji_anggota' });
      assert.equal(completed.finalGrading.nilaiWaliSah, true);
      assert.equal(completed.finalGrading.nilaiDospemSah, true);
      assert.equal(completed.finalGrading.nilaiPengujiSah, true);
      assert.equal(completed.finalGrading.nilaiAkhirAngka, 76);
      assert.equal(completed.finalGrading.nilaiAkhirHuruf, 'B+');
      assert.equal(completed.finalGrading.syncedSiakad, true);
      assert.equal(completed.currentStage, 'COMPLETED');
    });
  });

  describe('Full Stage 1 -> Stage 8 End-to-End Flow, Rework Loops & DB Persistence', () => {
    it('completes a full MBKM Riset journey from Stage 1 through Stage 8 including BAB45 AND4 and Sidang mengulang', () => {
      // Stage 1: MBKM + Prodi 1-click -> skips API_VALIDATION straight to FORM_APPROVAL
      initiateStage1(db, 1, {
        jalur: 'MBKM Riset',
        posisiWali: 'Dospem 1',
        dospemLainId: 5,
        topik: 'Digitalisasi Layanan Akademik MBKM',
        fileMeta: { fileName: 'mbkm_konversi.pdf', filePath: 'uploads/mbkm_konversi.pdf' },
      });
      approveMbkmProdi(db, 1, 'Koordinator Skripsi Prodi IF');

      // Stage 3: Form Terpadu + AND1
      submitFormTerpadu(db, 1, {
        judul: 'Otomasi Persetujuan Akademik Berbasis Event-Driven Architecture di UTM',
        abstrak: 'Merancang arsitektur event-driven untuk mempercepat workflow administrasi kampus.',
      });
      approveFormParallel(db, 1, { role: 'dosen_wali', approved: true });
      approveFormParallel(db, 1, { role: 'dospem_lain', approved: true });

      // Stage 4: BAB13 + AND2
      uploadBimbinganDraft(db, 1, {
        tahap: 'BAB13',
        fileMeta: { fileName: 'bab13_elghifary.pdf', filePath: 'uploads/bab13_elghifary.pdf' },
        tanggalBimbingan: '2026-12-01',
        tanggalInput: '2026-12-02',
        materi: 'Review Bab 1-3 lengkap',
      });
      validateBimbinganParallel(db, 1, { tahap: 'BAB13', role: 'dosen_wali', approved: true });
      validateBimbinganParallel(db, 1, { tahap: 'BAB13', role: 'dospem_lain', approved: true });

      // Stage 5: Sempro submit -> ACC x3 -> Manual schedule -> direct lulus
      const semproReg = registerSempro(db, 1, {
        fileName: 'sempro_elghifary.pdf',
        filePath: 'uploads/sempro_elghifary.pdf',
      });
      assert.equal(semproReg.currentStage, 'SEMPRO');
      assert.equal(semproReg.ujianSessions[0].status, 'PENDING_ACC');
      accSempro(db, 1, { role: 'dosen_wali', actorId: 4, approved: true });
      accSempro(db, 1, { role: 'dospem_lain', actorId: 5, approved: true });
      accSempro(db, 1, { role: 'prodi', actorId: 7, approved: true });
      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: semproReg.ujianSessions[0].id,
            tanggal: '2026-12-21',
            jamSlot: '09:00 WIB',
            ruang: 'Ruang Seminar IF-204',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });

      const afterSempro = submitSemproResult(db, 1, {
        keputusan: 'lulus',
        nilaiSempro: 88,
      });
      assert.equal(afterSempro.currentStage, 'BAB45_RESEARCH');

      // Stage 6: BAB45 + AND4 rework loop & approval
      uploadBimbinganDraft(db, 1, {
        tahap: 'BAB45',
        fileMeta: { fileName: 'bab45_v1.pdf', filePath: 'uploads/bab45_v1.pdf' },
      });
      addBimbinganLog(db, 1, {
        tahap: 'BAB45',
        tanggalBimbingan: '2026-12-02',
        tanggalInput: '2026-12-02',
        materi: 'Uji integrasi dan evaluasi KPI',
      });
      const bab45Rework = validateBimbinganParallel(db, 1, {
        tahap: 'BAB45',
        role: 'dospem_lain',
        approved: false,
        catatan: 'Lengkapi tabel uji performa',
      });
      assert.equal(bab45Rework.stageStatus, 'REWORK_REQUIRED');

      uploadBimbinganDraft(db, 1, {
        tahap: 'BAB45',
        fileMeta: { fileName: 'bab45_v2.pdf', filePath: 'uploads/bab45_v2.pdf' },
      });
      validateBimbinganParallel(db, 1, { tahap: 'BAB45', role: 'dosen_wali', approved: true });
      const readySidang = validateBimbinganParallel(db, 1, {
        tahap: 'BAB45',
        role: 'dospem_lain',
        approved: true,
      });
      assert.equal(readySidang.currentStage, 'SIDANG');

      // Stage 7: Sidang -> Mengulang -> Re-register -> Manual schedule -> Revisi -> AND5 -> Stage 8
      const sidang1 = registerSidang(db, 1, {
        fileName: 'sidang_attempt1.pdf',
        filePath: 'uploads/sidang_attempt1.pdf',
      });
      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: sidang1.ujianSessions.at(-1).id,
            tanggal: '2026-12-28',
            jamSlot: '09:00 WIB',
            ruang: 'Ruang Sidang R.302 FT UTM',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });
      const sidangFail = submitSidangResult(db, 1, {
        keputusan: 'mengulang',
        draftNilaiWali: 55,
        draftNilaiDospem: 58,
        draftNilaiPenguji: 52, nilaiPengujiAnggota: 54,
        catatanRevisi: 'Evaluasi sistem belum lengkap',
      });
      assert.equal(sidangFail.stageStatus, 'REWORK_REQUIRED');

      const sidangRetry = registerSidang(db, 1, {
        fileName: 'sidang_attempt2.pdf',
        filePath: 'uploads/sidang_attempt2.pdf',
      });
      const sidangAttempt2 = sidangRetry.ujianSessions.filter((s) => s.jenis === 'SIDANG');
      assert.equal(sidangAttempt2.length, 2);
      assert.equal(sidangAttempt2[1].attemptNo, 2);
      assert.equal(sidangAttempt2[1].status, 'READY_TO_SCHEDULE');
      scheduleBatchExams(db, {
        assignments: [
          {
            sessionId: sidangAttempt2[1].id,
            tanggal: '2026-12-29',
            jamSlot: '11:00 WIB',
            ruang: 'Ruang Sidang R.303 FT UTM',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      });

      submitSidangResult(db, 1, {
        keputusan: 'revisi',
        draftNilaiWali: 85,
        draftNilaiDospem: 87,
        draftNilaiPenguji: 83, nilaiPengujiAnggota: 85,
        catatanRevisi: 'Perbaiki format daftar pustaka',
      });
      uploadSidangRevisi(db, 1, {
        fileName: 'revisi_sidang_v1.pdf',
        filePath: 'uploads/revisi_sidang_v1.pdf',
      });
      const revRejected = validateSidangRevisi(db, 1, {
        role: 'penguji',
        approved: false,
        catatan: 'Lampiran kode belum disertakan',
      });
      assert.equal(revRejected.stageStatus, 'REWORK_REQUIRED');

      uploadSidangRevisi(db, 1, {
        fileName: 'revisi_sidang_v2.pdf',
        filePath: 'uploads/revisi_sidang_v2.pdf',
      });
      validateSidangRevisi(db, 1, { role: 'penguji', approved: true });
      validateSidangRevisi(db, 1, { role: 'dosen_wali', approved: true });
      const pendingAnd5 = validateSidangRevisi(db, 1, { role: 'dospem_lain', approved: true });
      assert.equal(pendingAnd5.currentStage, 'SIDANG');
      const atStage8 = validateSidangRevisi(db, 1, { role: 'penguji_anggota', approved: true });
      assert.equal(atStage8.currentStage, 'FINAL_GRADING');

      // Stage 8: QR Hash + AND6 -> COMPLETED
      const withQr = uploadFinalDoc(db, 1, {
        fileName: 'skripsi_final_elghifary.pdf',
        filePath: 'uploads/skripsi_final_elghifary.pdf',
      });
      assert.equal(withQr.finalGrading.qrHash, 'UTM-IF-SISRI-2026-0108-QR9X');

      ratifyFinalGrade(db, 1, { role: 'dosen_wali' });
      ratifyFinalGrade(db, 1, { role: 'dospem_lain' });
      const pendingAnd6 = ratifyFinalGrade(db, 1, { role: 'penguji_utama' });
      assert.equal(pendingAnd6.currentStage, 'FINAL_GRADING');
      const finished = ratifyFinalGrade(db, 1, { role: 'penguji_anggota' });
      assert.equal(finished.currentStage, 'COMPLETED');
      assert.equal(finished.finalGrading.nilaiAkhirAngka, 85);
      assert.equal(finished.finalGrading.nilaiAkhirHuruf, 'A');
      assert.equal(finished.finalGrading.syncedSiakad, true);
    });

    it('advances autoScheduler to the next time slot when all 4 rooms in a slot are occupied', () => {
      db.prepare(
        `INSERT INTO users (id, username, password_hash, name, role, nidn_or_nim)
         VALUES (50, 'penguji2', 'hash', 'Penguji Dua', 'penguji', '198001012005011001')`
      ).run();

      const targetDate = scheduleExam(db, {
        caseId: 1,
        jenis: 'SEMPRO',
        pengujiId: 50,
        dosenWaliId: 97,
        dospemLainId: 98,
      }).tanggal;

      // Case 3 occupies 11:00 WIB with examiners 8 and 10, leaving only 1 examiner free at 11:00 WIB,
      // and all 4 rooms at 09:00 WIB are filled below -> advances to 13:30 WIB.
      for (const ruang of ['Ruang Sidang R.302 FT UTM', 'Ruang Sidang R.303 FT UTM', 'Ruang Sidang Utama FT-101 UTM', 'Ruang Seminar IF-204']) {
        db.prepare(
          `INSERT INTO ujian_sessions (case_id, jenis, attempt_no, status, tanggal, jam_slot, ruang, penguji_id)
           VALUES (1, 'SEMPRO', 1, 'SCHEDULED', ?, '09:00 WIB', ?, 8)`
        ).run(targetDate, ruang);
      }

      const nextSlot = scheduleExam(db, {
        caseId: 1,
        jenis: 'SEMPRO',
        pengujiId: 50,
        dosenWaliId: 97,
        dospemLainId: 98,
      });
      assert.equal(nextSlot.tanggal, targetDate);
      assert.equal(nextSlot.jamSlot, '13:30 WIB');
    });

    it('maps numeric grades to exact UTM letter grades and initializes file-backed WAL SQLite via DB_PATH', () => {
      assert.equal(mapLetterGrade(80), 'A');
      assert.equal(mapLetterGrade(79.99), 'B+');
      assert.equal(mapLetterGrade(75), 'B+');
      assert.equal(mapLetterGrade(70), 'B');
      assert.equal(mapLetterGrade(65), 'C+');
      assert.equal(mapLetterGrade(60), 'C');
      assert.equal(mapLetterGrade(59.5), 'D');

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sisri-db-test-'));
      const tmpDbPath = path.join(tmpDir, 'test.db');
      const prevEnv = process.env.DB_PATH;
      try {
        process.env.DB_PATH = tmpDbPath;
        const fileDb = initDb();
        assert.equal(getDb(), fileDb);
        const mode = fileDb.pragma('journal_mode', { simple: true });
        assert.equal(mode, 'wal');
        seedDatabase(fileDb);
        assert.equal(listEnrichedCases(fileDb).length, 4);
      } finally {
        closeDb();
        if (prevEnv === undefined) {
          delete process.env.DB_PATH;
        } else {
          process.env.DB_PATH = prevEnv;
        }
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });
});
