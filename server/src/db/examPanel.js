export const PANEL_ROLES = ['dp1', 'dp2', 'penguji_utama', 'penguji_anggota'];

export function ensureExaminerPool(db) {
  const demo = db.prepare("SELECT password_hash FROM users WHERE username = '197501102002121001' AND role = 'penguji' AND is_demo = 1").get();
  if (!demo) return;
  const insert = db.prepare(`
    INSERT INTO users (username, password_hash, name, role, nidn_or_nim, kuota_maks)
    VALUES (?, ?, ?, 'penguji', ?, 0) ON CONFLICT(username) DO NOTHING
  `);
  for (const [nip, name] of [
    ['197901152005012001', 'Dr. Arik Kurniawati, S.Kom., M.T.'],
    ['198305232009121001', 'Dr. Aditya Pratama, S.Kom., M.Kom.'],
  ]) {
    insert.run(nip, demo.password_hash, name, nip);
  }
}

export function assignCaseExaminers(db, caseId = null) {
  db.prepare(`
    UPDATE skripsi_cases AS c
    SET penguji_id = (
      SELECT id FROM users WHERE role = 'penguji'
        AND id IS NOT c.dp1_id AND id IS NOT c.dp2_id
      ORDER BY id LIMIT 1
    )
    WHERE (? IS NULL OR c.id = ?)
      AND (c.penguji_id IS NULL OR c.penguji_id IN (c.dp1_id, c.dp2_id))
  `).run(caseId, caseId);

  db.prepare(`
    UPDATE skripsi_cases AS c
    SET penguji_anggota_id = (
      SELECT id FROM users WHERE role = 'penguji'
        AND id IS NOT c.penguji_id AND id IS NOT c.dp1_id AND id IS NOT c.dp2_id
      ORDER BY id LIMIT 1
    )
    WHERE (? IS NULL OR c.id = ?)
      AND (c.penguji_anggota_id IS NULL OR c.penguji_anggota_id IN (c.penguji_id, c.dp1_id, c.dp2_id))
  `).run(caseId, caseId);
}

export function backfillExamPanels(db) {
  db.exec(`
    UPDATE ujian_sessions
    SET ketua_penguji_id = (SELECT dp1_id FROM skripsi_cases WHERE id = case_id),
        dp2_id = (SELECT dp2_id FROM skripsi_cases WHERE id = case_id),
        penguji_utama_id = CASE WHEN status IN ('SCHEDULED', 'LULUS', 'REVISI', 'MENGULANG', 'COMPLETED') THEN COALESCE(penguji_utama_id, penguji_id) ELSE penguji_utama_id END,
        rev_dp1_ok = CASE (SELECT posisi_dosen_wali FROM skripsi_cases WHERE id = case_id)
          WHEN 'DP2' THEN dospem_rev_ok ELSE wali_rev_ok END,
        rev_dp2_ok = CASE (SELECT posisi_dosen_wali FROM skripsi_cases WHERE id = case_id)
          WHEN 'DP2' THEN wali_rev_ok ELSE dospem_rev_ok END,
        rev_penguji_utama_ok = penguji_rev_ok,
        nilai_dp1 = CASE (SELECT posisi_dosen_wali FROM skripsi_cases WHERE id = case_id)
          WHEN 'DP2' THEN draft_nilai_dospem ELSE draft_nilai_wali END,
        nilai_dp2 = CASE (SELECT posisi_dosen_wali FROM skripsi_cases WHERE id = case_id)
          WHEN 'DP2' THEN draft_nilai_wali ELSE draft_nilai_dospem END,
        nilai_penguji_utama = draft_nilai_penguji
    WHERE ketua_penguji_id IS NULL;
    UPDATE ujian_sessions AS s
    SET penguji_anggota_id = (
      SELECT id FROM users WHERE role = 'penguji'
        AND id IS NOT s.penguji_utama_id AND id IS NOT s.ketua_penguji_id AND id IS NOT s.dp2_id
      ORDER BY id LIMIT 1
    )
    WHERE penguji_anggota_id IS NULL
      AND status IN ('SCHEDULED', 'LULUS', 'REVISI', 'MENGULANG', 'COMPLETED');
    UPDATE skripsi_cases AS c
    SET penguji_anggota_id = (SELECT penguji_anggota_id FROM ujian_sessions WHERE case_id = c.id AND penguji_anggota_id IS NOT NULL ORDER BY id DESC LIMIT 1)
    WHERE penguji_anggota_id IS NULL;
  `);
  assignCaseExaminers(db);
}

export function migrateExamPanel(db) {
  const caseColumns = [
    ["posisi_dosen_wali", "TEXT GENERATED ALWAYS AS (CASE posisi_wali WHEN 'Dospem 2' THEN 'DP2' ELSE 'DP1' END) VIRTUAL"],
    ["dp1_id", "INTEGER GENERATED ALWAYS AS (CASE posisi_wali WHEN 'Dospem 2' THEN dospem_lain_id ELSE dosen_wali_id END) VIRTUAL"],
    ["dp2_id", "INTEGER GENERATED ALWAYS AS (CASE posisi_wali WHEN 'Dospem 2' THEN dosen_wali_id ELSE dospem_lain_id END) VIRTUAL"],
    ["ketua_penguji_id", "INTEGER GENERATED ALWAYS AS (dp1_id) VIRTUAL"],
    ["penguji_utama_id", "INTEGER GENERATED ALWAYS AS (penguji_id) VIRTUAL"],
    ["penguji_anggota_id", "INTEGER REFERENCES users(id)"],
    ...PANEL_ROLES.map((role) => [`sah_${role}`, "INTEGER NOT NULL DEFAULT 0"]),
  ];
  const sessionColumns = [
    ...['ketua_penguji_id', 'dp2_id', 'penguji_utama_id', 'penguji_anggota_id'].map((column) => [column, "INTEGER REFERENCES users(id)"]),
    ...PANEL_ROLES.flatMap((role) => [[`rev_${role}_ok`, "INTEGER NOT NULL DEFAULT 0"], [`nilai_${role}`, "REAL"]]),
    ["catatan_penguji_utama", "TEXT NOT NULL DEFAULT ''"],
    ["catatan_penguji_anggota", "TEXT NOT NULL DEFAULT ''"],
  ];

  for (const [table, definitions] of [['skripsi_cases', caseColumns], ['ujian_sessions', sessionColumns], ['external_student_records', [
    ['nilai_akhir_angka', 'REAL'], ['nilai_akhir_huruf', 'TEXT'],
  ]]]) {
    const existing = new Set(db.prepare(`PRAGMA table_xinfo(${table})`).all().map(({ name }) => name));
    for (const [column, definition] of definitions) {
      if (!existing.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
    if (table === 'skripsi_cases' && !existing.has('sah_dp1')) {
      db.exec(`UPDATE skripsi_cases SET
        sah_dp1 = CASE posisi_dosen_wali WHEN 'DP2' THEN nilai_dospem_sah ELSE nilai_wali_sah END,
        sah_dp2 = CASE posisi_dosen_wali WHEN 'DP2' THEN nilai_wali_sah ELSE nilai_dospem_sah END,
        sah_penguji_utama = nilai_penguji_sah`);
    }
  }
  ensureExaminerPool(db);
  backfillExamPanels(db);
  db.exec(`UPDATE external_student_records AS e
    SET nilai_akhir_angka = (SELECT nilai_akhir_angka FROM skripsi_cases WHERE mahasiswa_id = e.mahasiswa_id AND synced_siakad = 1 ORDER BY id DESC LIMIT 1),
        nilai_akhir_huruf = (SELECT nilai_akhir_huruf FROM skripsi_cases WHERE mahasiswa_id = e.mahasiswa_id AND synced_siakad = 1 ORDER BY id DESC LIMIT 1)
    WHERE nilai_akhir_angka IS NULL AND EXISTS (
      SELECT 1 FROM skripsi_cases WHERE mahasiswa_id = e.mahasiswa_id AND synced_siakad = 1
    )`);
}
