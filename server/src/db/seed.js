import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDb, closeDb, hashPassword } from './database.js';
import { backfillExamPanels, ensureExaminerPool } from './examPanel.js';
import { getCandidateWeekdays } from '../services/autoScheduler.js';

/**
 * Idempotently reset and seed deterministic demo data into the SQLite database.
 * @param {import('better-sqlite3').Database} db
 */
export function seedDatabase(db) {
  const passwordHash = hashPassword('sisri2026');
  const nowIso = new Date().toISOString();
  const [examDate] = getCandidateWeekdays(new Date(), 2);

  const runSeed = db.transaction(() => {
    db.prepare('DELETE FROM audit_logs WHERE case_id IS NULL').run();
    // Cascades to demo students' cases, external records, and case activity.
    db.prepare("DELETE FROM users WHERE role = 'mahasiswa' AND is_demo = 1").run();
    if (!db.prepare('SELECT 1 FROM users WHERE is_demo = 0 LIMIT 1').get()) {
      db.prepare('DELETE FROM sqlite_sequence').run();
    }

    const insertUser = db.prepare(`
      INSERT INTO users (id, username, password_hash, name, role, nidn_or_nim, prodi, kuota_maks, kuota_terpakai)
      VALUES (?, ?, ?, ?, ?, ?, 'Teknik Informatika', ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        username = excluded.username,
        password_hash = excluded.password_hash,
        name = excluded.name,
        role = excluded.role,
        nidn_or_nim = excluded.nidn_or_nim,
        prodi = excluded.prodi,
        kuota_maks = excluded.kuota_maks,
        kuota_terpakai = excluded.kuota_terpakai
    `);

    insertUser.run(1, '240411100108', passwordHash, 'Mohammad Elghifary', 'mahasiswa', '240411100108', 0, 0);
    insertUser.run(2, '240411100129', passwordHash, 'RB. Ainul Yakin', 'mahasiswa', '240411100129', 0, 0);
    insertUser.run(3, '240411100159', passwordHash, 'Mutia Awalul Syifani', 'mahasiswa', '240411100159', 0, 0);
    insertUser.run(4, '198306072006042001', passwordHash, 'Dr. Rika Yunitarini, S.T., MT', 'dosen_wali', '198306072006042001', 10, 3);
    insertUser.run(5, '197804122005011002', passwordHash, 'Dr. Ir. Budi Santoso, M.Kom', 'dospem_lain', '197804122005011002', 10, 4);
    insertUser.run(6, '198709152014042001', passwordHash, 'Siti Aminah, S.Kom., M.T.', 'dospem_lain', '198709152014042001', 10, 6);
    insertUser.run(7, 'prodi01', passwordHash, 'Koordinator Skripsi Prodi IF', 'prodi', 'prodi01', 0, 0);
    insertUser.run(8, '197501102002121001', passwordHash, 'Prof. Dr. Arif Muntasa, S.Si., M.T.', 'penguji', '197501102002121001', 0, 0);
    insertUser.run(9, 'admin', passwordHash, 'Admin Sistem SISRI UTM', 'sistem', 'admin', 0, 0);

    ensureExaminerPool(db);

    db.prepare(`
      INSERT INTO users (username, password_hash, name, role, is_demo, nidn_or_nim, prodi, kuota_maks, kuota_terpakai)
      VALUES (?, ?, ?, 'mahasiswa', 1, ?, 'Teknik Informatika', 0, 0)
      ON CONFLICT(username) DO UPDATE SET
        password_hash = excluded.password_hash,
        name = excluded.name,
        is_demo = 1,
        nidn_or_nim = excluded.nidn_or_nim
    `).run('240411100142', passwordHash, 'Salsa Nabila Putri', '240411100142');
    const student4Row = db.prepare("SELECT id FROM users WHERE username = '240411100142'").get();
    const student4Id = student4Row.id;

    const insertExternal = db.prepare(`
      INSERT INTO external_student_records (
        mahasiswa_id, nim, nama, sks_total, krs_skripsi_aktif, bebas_perpus, plagiasi_pct, dosen_wali_id, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertExternal.run(1, '240411100108', 'Mohammad Elghifary', 132, 1, 1, 11, 4, nowIso);
    insertExternal.run(2, '240411100129', 'RB. Ainul Yakin', 138, 1, 1, 14, 4, nowIso);
    insertExternal.run(3, '240411100159', 'Mutia Awalul Syifani', 140, 1, 1, 9, 4, nowIso);
    insertExternal.run(student4Id, '240411100142', 'Salsa Nabila Putri', 134, 1, 1, 10, 4, nowIso);

    const insertCase = db.prepare(`
      INSERT INTO skripsi_cases (
        id, mahasiswa_id, jalur, current_stage, stage_status,
        dosen_wali_id, posisi_wali, dospem_lain_id, penguji_id,
        topik, judul, abstrak, similarity_pct, kuota_ok,
        mbkm_file_path, mbkm_file_name, mbkm_rubrik_ok, mbkm_prodi_approved,
        api_validated, api_fail_reason,
        form_submitted, wali_form_approved, dospem_form_approved, form_catatan_tolak, form_sla_deadline,
        bab13_draft_path, bab13_draft_name, bab13_wali_valid, bab13_dospem_valid, bab13_revisi_catatan,
        bab45_draft_path, bab45_draft_name, bab45_wali_valid, bab45_dospem_valid, bab45_revisi_catatan,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Case 1: Mohammad Elghifary (Stage 1 INITIATION, MBKM Riset)
    insertCase.run(
      1, 1, 'MBKM Riset', 'INITIATION', 'ACTIVE',
      4, 'Dospem 1', 5, 8,
      'Transformasi Proses Bisnis Akademik Berbasis BPMN & Otomasi',
      '', '', 0, 1,
      null, null, 0, 0,
      0, null,
      0, null, null, '', null,
      null, null, 0, 0, '',
      null, null, 0, 0, '',
      nowIso, nowIso
    );

    // Case 2: RB. Ainul Yakin (Stage SEMPRO, PENDING_ACC waiting advisor ACC)
    insertCase.run(
      2, 2, 'Skripsi Reguler', 'SEMPRO', 'WAITING_GATEWAY',
      4, 'Dospem 1', 5, null,
      'Machine Learning & Deteksi Anomali Jaringan Kampus',
      'Deteksi Anomali Lalu Lintas Jaringan Akademik Menggunakan Isolation Forest dan Autoencoder',
      'Penelitian ini mengembangkan sistem deteksi anomali real-time pada jaringan kampus UTM menggunakan algoritma Isolation Forest yang dikombinasikan dengan Deep Autoencoder untuk menurunkan tingkat false positive.',
      12, 1,
      null, null, 0, 0,
      1, null,
      1, 1, 1, '', nowIso,
      'uploads/Draft_Bab13_Ainul_240411100129.pdf', 'Draft_Bab13_Ainul_240411100129.pdf', 1, 1, '',
      null, null, 0, 0, '',
      nowIso, nowIso
    );

    // Case 3: Mutia Awalul Syifani (Stage SIDANG, Sidang Scheduled)
    insertCase.run(
      3, 3, 'Skripsi Reguler', 'SIDANG', 'WAITING_GATEWAY',
      4, 'Dospem 2', 6, 8,
      'Optimasi Pencarian Semantik Repositori Karya Ilmiah',
      'Implementasi Retrieval-Augmented Generation Berbasis Vector Database untuk Repositori Skripsi UTM',
      'Penelitian ini merancang arsitektur RAG untuk mempercepat temu kembali informasi karya ilmiah mahasiswa Teknik Informatika UTM dengan akurasi semantik tinggi.',
      9, 1,
      null, null, 0, 0,
      1, null,
      1, 1, 1, '', nowIso,
      'uploads/Draft_Bab13_Mutia_240411100159.pdf', 'Draft_Bab13_Mutia_240411100159.pdf', 1, 1, '',
      'uploads/Draft_Bab45_Mutia_240411100159.pdf', 'Draft_Bab45_Mutia_240411100159.pdf', 1, 1, '',
      nowIso, nowIso
    );

    // Case 4: Salsa Nabila Putri (Stage SEMPRO, READY_TO_SCHEDULE waiting Prodi batch scheduling)
    const case4IdTaken = db.prepare('SELECT 1 FROM skripsi_cases WHERE id = 4').get();
    let case4Id = 4;
    if (case4IdTaken) {
      const insertedCase4 = db.prepare(`
        INSERT INTO skripsi_cases (
          mahasiswa_id, jalur, current_stage, stage_status,
          dosen_wali_id, posisi_wali, dospem_lain_id, penguji_id,
          topik, judul, abstrak, similarity_pct, kuota_ok,
          api_validated, form_submitted, wali_form_approved, dospem_form_approved,
          bab13_draft_path, bab13_draft_name, bab13_wali_valid, bab13_dospem_valid,
          created_at, updated_at
        ) VALUES (?, 'Skripsi Reguler', 'SEMPRO', 'WAITING_GATEWAY', 4, 'Dospem 1', 6, NULL, ?, ?, ?, 8, 1, 1, 1, 1, 1, ?, ?, 1, 1, ?, ?)
      `).run(
        student4Id,
        'Sistem Pendukung Keputusan Akademik',
        'Rekomendasi Topik Skripsi Mahasiswa Menggunakan Content-Based Filtering',
        'Penelitian ini merancang sistem rekomendasi topik skripsi berbasis kemiripan mata kuliah dan minat riset.',
        'uploads/Draft_Bab13_Salsa_240411100142.pdf',
        'Draft_Bab13_Salsa_240411100142.pdf',
        nowIso,
        nowIso
      );
      case4Id = insertedCase4.lastInsertRowid;
    } else {
      insertCase.run(
        4, student4Id, 'Skripsi Reguler', 'SEMPRO', 'WAITING_GATEWAY',
        4, 'Dospem 1', 6, null,
        'Sistem Pendukung Keputusan Akademik',
        'Rekomendasi Topik Skripsi Mahasiswa Menggunakan Content-Based Filtering',
        'Penelitian ini merancang sistem rekomendasi topik skripsi berbasis kemiripan mata kuliah dan minat riset.',
        8, 1,
        null, null, 0, 0,
        1, null,
        1, 1, 1, '', nowIso,
        'uploads/Draft_Bab13_Salsa_240411100142.pdf', 'Draft_Bab13_Salsa_240411100142.pdf', 1, 1, '',
        null, null, 0, 0, '',
        nowIso, nowIso
      );
    }

    const insertBimbingan = db.prepare(`
      INSERT INTO bimbingan_logs (
        case_id, tahap, tanggal_bimbingan, tanggal_input, selisih_hari, tepat_waktu, materi, catatan_dosen, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertBimbingan.run(
      2, 'BAB13', '2026-11-24', '2026-11-25', 1, 1,
      'Penajaman rumusan masalah dan baseline dataset jaringan',
      'Lanjutkan ke penyusunan rancangan eksperimen Bab 3',
      'RB. Ainul Yakin', nowIso
    );
    insertBimbingan.run(
      2, 'BAB13', '2026-11-27', '2026-11-29', 2, 1,
      'Finalisasi draf Bab 1-3 dan metrik evaluasi Isolation Forest',
      'Siap diajukan untuk ACC Seminar Proposal',
      'RB. Ainul Yakin', nowIso
    );

    insertBimbingan.run(
      3, 'BAB13', '2026-11-10', '2026-11-11', 1, 1,
      'Review arsitektur indexing vektor dan skema chunking PDF',
      'Bab 1-3 disetujui untuk Sempro',
      'Mutia Awalul Syifani', nowIso
    );
    insertBimbingan.run(
      3, 'BAB45', '2026-11-25', '2026-11-27', 2, 1,
      'Evaluasi MRR dan Precision@5 hasil retrieval RAG skripsi',
      'Hasil uji kuantitatif valid, siap daftar Sidang Skripsi',
      'Mutia Awalul Syifani', nowIso
    );
    insertBimbingan.run(
      case4Id, 'BAB13', '2026-11-26', '2026-11-27', 1, 1,
      'Validasi skema dataset rekomendasi topik skripsi',
      'Draf Bab 1-3 siap untuk Sempro',
      'Salsa Nabila Putri', nowIso
    );

    const insertUjian = db.prepare(`
      INSERT INTO ujian_sessions (
        case_id, jenis, attempt_no, status, tanggal, jam_slot, ruang, penguji_id,
        naskah_path, naskah_name, acc_dp1, acc_dp2, acc_prodi, hasil_keputusan, nilai_sempro, catatan_revisi, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Case 2: Sempro submitted and waiting ACC (DP1, DP2, Koorprodi)
    insertUjian.run(
      2, 'SEMPRO', 1, 'PENDING_ACC', '', '', '', null,
      'uploads/Proposal_Sempro_Ainul_240411100129.pdf', 'Proposal_Sempro_Ainul_240411100129.pdf',
      null, null, null, null, null, '', nowIso
    );

    // Case 3: Past passed SEMPRO + active scheduled SIDANG
    insertUjian.run(
      3, 'SEMPRO', 1, 'LULUS', '2026-11-18', '09:00 WIB', 'Ruang Seminar IF-204', 8,
      'uploads/Proposal_Sempro_Mutia_240411100159.pdf', 'Proposal_Sempro_Mutia_240411100159.pdf',
      1, 1, 1, 'lulus', 88, '', nowIso
    );
    insertUjian.run(
      3, 'SIDANG', 1, 'SCHEDULED', examDate, '11:00 WIB', 'Ruang Sidang R.303 FT UTM', 8,
      'uploads/Naskah_Sidang_Mutia_240411100159.pdf', 'Naskah_Sidang_Mutia_240411100159.pdf',
      1, 1, 1, null, null, '', nowIso
    );

    // Case 4: Sempro ACC'd by DP1, DP2, and Koorprodi, waiting Prodi manual room/examiner scheduling
    insertUjian.run(
      case4Id, 'SEMPRO', 1, 'READY_TO_SCHEDULE', '', '', '', null,
      'uploads/Proposal_Sempro_Salsa_240411100142.pdf', 'Proposal_Sempro_Salsa_240411100142.pdf',
      1, 1, 1, null, null, '', nowIso
    );

    backfillExamPanels(db);

    const insertAudit = db.prepare(`
      INSERT INTO audit_logs (
        case_id, actor_role, actor_name, action_type, bpmn_element, bpi_principle, message, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertAudit.run(
      1, 'sistem', 'Admin Sistem SISRI UTM', 'SYSTEM_INIT', 'Inisiasi Mahasiswa', 'Simplify',
      'Data mahasiswa Mohammad Elghifary (240411100108) siap untuk pengajuan skripsi.',
      JSON.stringify({ nim: '240411100108' }), nowIso
    );
    insertAudit.run(
      2, 'mahasiswa', 'RB. Ainul Yakin', 'SEMPRO_SUBMITTED', 'Pengajuan Sempro', 'Control',
      'Proposal Sempro diajukan dan menunggu ACC Dosen Pembimbing sebelum penjadwalan ruang.',
      JSON.stringify({ nim: '240411100129' }), nowIso
    );
    insertAudit.run(
      3, 'sistem', 'Admin Sistem SISRI UTM', 'SIDANG_AUTO_SCHEDULED', 'Penjadwalan Sidang', 'Automate',
      `Sidang Skripsi dijadwalkan pada ${examDate} 11:00 WIB di Ruang Sidang R.303 FT UTM.`,
      JSON.stringify({ examDate, jamSlot: '11:00 WIB' }), nowIso
    );
    insertAudit.run(
      case4Id, 'dosen_wali', 'Dr. Rika Yunitarini, S.T., MT', 'SEMPRO_ACC_COMPLETE', 'ACC Sempro', 'Simplify',
      'Pengajuan Sempro Salsa Nabila Putri disetujui pembimbing dan masuk antrean penjadwalan Prodi.',
      JSON.stringify({ nim: '240411100142' }), nowIso
    );
  });

  runSeed();
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const db = initDb();
  seedDatabase(db);
  closeDb();
  console.log('SISRI To-Be database seeded successfully.');
}
