function findLatestSession(caseItem, jenis) {
  const list = (caseItem?.ujianSessions || []).filter((s) => s.jenis === jenis);
  return list[list.length - 1] || null;
}

function resolveAdvisorPanelRole(caseItem, role, userId) {
  if (userId != null) {
    if (caseItem?.majelis?.dp1?.id === userId) return 'dp1';
    if (caseItem?.majelis?.dp2?.id === userId) return 'dp2';
  }
  const waliIsDp2 = caseItem?.posisiDosenWali === 'DP2' || caseItem?.posisiWali === 'Dospem 2';
  if (role === 'dosen_wali') return waliIsDp2 ? 'dp2' : 'dp1';
  return waliIsDp2 ? 'dp1' : 'dp2';
}

function isAdvisorForCase(caseItem, role, userId) {
  if (userId == null) return true;
  if (role === 'dosen_wali') {
    return !caseItem?.dosenWali?.id || caseItem.dosenWali.id === userId;
  }
  if (role === 'dospem_lain') {
    return !caseItem?.dospemLain?.id || caseItem.dospemLain.id === userId;
  }
  return false;
}

function getExaminerPanelRole(session, userId) {
  if (!session?.majelis) return null;
  if (userId == null) return 'penguji_utama';
  if (session.majelis.penguji_utama?.id === userId) return 'penguji_utama';
  if (session.majelis.penguji_anggota?.id === userId) return 'penguji_anggota';
  return null;
}

/**
 * Build live actionable notifications for student submissions and pending approvals.
 */
export function getNotificationsForUser(cases = [], user) {
  if (!user?.role || !Array.isArray(cases)) return [];

  const role = user.role;
  const userId = user.id;
  const items = [];

  if (role === 'dosen_wali' || role === 'dospem_lain') {
    const isWali = role === 'dosen_wali';
    for (const c of cases) {
      if (!isAdvisorForCase(c, role, userId)) continue;
      const name = c.mahasiswa?.name || 'Mahasiswa';
      const nim = c.mahasiswa?.nim || '-';

      if (
        c.currentStage === 'FORM_APPROVAL' &&
        c.formApproval?.submitted &&
        c.stageStatus !== 'REWORK_REQUIRED' &&
        (isWali ? c.formApproval.waliApproved === null : c.formApproval.dospemApproved === null)
      ) {
        items.push({
          id: `form-${c.id}-${role}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Pengajuan Judul Baru',
          message: `${name} (${nim}) mengajukan judul "${c.judul || c.topik || '-'}"`,
          route: '/dosen/approval',
          badge: 'Persetujuan Judul',
        });
      }

      if (
        c.currentStage === 'BAB13_GUIDANCE' &&
        c.bab13?.draftName &&
        c.stageStatus !== 'REWORK_REQUIRED' &&
        (isWali ? !c.bab13.waliValid : !c.bab13.dospemValid)
      ) {
        items.push({
          id: `bab13-${c.id}-${role}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Draf Bimbingan Bab 1-3',
          message: `${name} mengunggah draf Bab 1-3 untuk divalidasi.`,
          route: '/dosen/bimbingan',
          badge: 'Bimbingan',
        });
      }

      if (
        c.currentStage === 'BAB45_RESEARCH' &&
        c.bab45?.draftName &&
        c.stageStatus !== 'REWORK_REQUIRED' &&
        (isWali ? !c.bab45.waliValid : !c.bab45.dospemValid)
      ) {
        items.push({
          id: `bab45-${c.id}-${role}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Draf Bimbingan Bab 4-5',
          message: `${name} mengunggah draf Bab 4-5 untuk divalidasi.`,
          route: '/dosen/bimbingan',
          badge: 'Bimbingan',
        });
      }

      const sempro = findLatestSession(c, 'SEMPRO');
      const panelRole = resolveAdvisorPanelRole(c, role, userId);
      if (c.currentStage === 'SEMPRO' && sempro?.status === 'PENDING_ACC') {
        const alreadyAcc = panelRole === 'dp1' ? sempro.accDp1 === true : sempro.accDp2 === true;
        if (!alreadyAcc) {
          items.push({
            id: `sempro-acc-${c.id}-${sempro.id}-${panelRole}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: 'Mahasiswa Mengajukan Sempro',
            message: `${name} (${nim}) mengajukan Seminar Proposal — menunggu ACC Anda.`,
            route: '/dosen/approval',
            badge: 'ACC Sempro',
          });
        }
      }

      const activeExamJenis = c.currentStage === 'SEMPRO' ? 'SEMPRO' : c.currentStage === 'SIDANG' ? 'SIDANG' : null;
      if (activeExamJenis) {
        const activeSession = findLatestSession(c, activeExamJenis);
        if (activeSession?.status === 'SCHEDULED' && panelRole === 'dp1') {
          items.push({
            id: `acara-${c.id}-${activeSession.id}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: `Input Berita Acara ${activeExamJenis}`,
            message: `${name} terjadwal ${activeSession.tanggal} (${activeSession.jamSlot}).`,
            route: '/dosen/majelis',
            badge: 'Ujian',
          });
        }
        if (
          activeSession?.status === 'REVISI' &&
          activeSession.revisiFileName &&
          c.stageStatus !== 'REWORK_REQUIRED' &&
          !activeSession.revisiDisetujui?.[panelRole]
        ) {
          items.push({
            id: `revisi-${c.id}-${activeSession.id}-${panelRole}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: `Validasi Revisi ${activeExamJenis}`,
            message: `${name} mengunggah revisi pasca-${activeExamJenis.toLowerCase()}.`,
            route: '/dosen/revisi',
            badge: 'Revisi',
          });
        }
      }

      if (
        c.currentStage === 'FINAL_GRADING' &&
        c.finalGrading?.qrHash &&
        !c.finalGrading?.sah?.[panelRole]
      ) {
        items.push({
          id: `nilai-${c.id}-${panelRole}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Pengesahan Nilai Akhir',
          message: `${name} menunggu pengesahan nilai akhir Anda.`,
          route: '/dosen/nilai',
          badge: 'Nilai',
        });
      }
    }
  } else if (role === 'prodi') {
    for (const c of cases) {
      const name = c.mahasiswa?.name || 'Mahasiswa';
      const nim = c.mahasiswa?.nim || '-';
      const sempro = findLatestSession(c, 'SEMPRO');
      if (
        c.currentStage === 'INITIATION' &&
        c.jalur === 'MBKM Riset' &&
        c.mbkm?.rubrikAutoOk &&
        !c.mbkm?.prodiApproved
      ) {
        items.push({
          id: `mbkm-${c.id}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Pengajuan MBKM Riset',
          message: `${name} (${nim}) mengajukan konversi MBKM Riset.`,
          route: '/prodi/ekuivalensi',
          badge: 'MBKM',
        });
      }

      if (
        c.currentStage === 'SEMPRO' &&
        sempro?.status === 'PENDING_ACC' &&
        sempro?.accProdi !== true
      ) {
        items.push({
          id: `sempro-acc-prodi-${c.id}-${sempro.id}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Pengajuan Sempro Menunggu ACC Koorprodi',
          message: `${name} (${nim}) mengajukan Seminar Proposal — menunggu ACC Koorprodi.`,
          route: '/prodi/penjadwalan',
          badge: 'ACC Sempro',
        });
      }

      for (const s of c.ujianSessions || []) {
        if (s.status === 'READY_TO_SCHEDULE') {
          items.push({
            id: `schedule-${c.id}-${s.id}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: `Pendaftar ${s.jenis} Siap Dijadwalkan`,
            message: `${name} (${nim}) sudah siap untuk penjadwalan ruang & waktu.`,
            route: '/prodi/penjadwalan',
            badge: 'Penjadwalan',
          });
        }
      }
    }
  } else if (role === 'penguji') {
    for (const c of cases) {
      const name = c.mahasiswa?.name || 'Mahasiswa';
      const nim = c.mahasiswa?.nim || '-';

      if (
        c.currentStage === 'SEMPRO' &&
        sempro?.status === 'PENDING_ACC' &&
        sempro?.accProdi !== true
      ) {
        items.push({
          id: `sempro-acc-prodi-${c.id}-${sempro.id}`,
          caseId: c.id,
          studentName: name,
          studentNim: nim,
          title: 'Pengajuan Sempro Menunggu ACC Koorprodi',
          message: `${name} (${nim}) mengajukan Seminar Proposal — menunggu ACC Koorprodi.`,
          route: '/prodi/penjadwalan',
          badge: 'ACC Sempro',
        });
      }

      for (const s of c.ujianSessions || []) {
        const panelRole = getExaminerPanelRole(s, userId);
        if (!panelRole) continue;

        if (s.status === 'SCHEDULED' && s.draftNilai?.[panelRole] == null) {
          items.push({
            id: `eval-${c.id}-${s.id}-${panelRole}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: `Evaluasi ${s.jenis} Terjadwal`,
            message: `${name} · ${s.tanggal} ${s.jamSlot} di ${s.ruang}`,
            route: '/penguji/berita-acara',
            badge: s.jenis,
          });
        }

        if (
          s.status === 'REVISI' &&
          s.revisiFileName &&
          c.stageStatus !== 'REWORK_REQUIRED' &&
          !s.revisiDisetujui?.[panelRole]
        ) {
          items.push({
            id: `rev-penguji-${c.id}-${s.id}-${panelRole}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: `Validasi Revisi ${s.jenis}`,
            message: `${name} mengunggah berkas revisi untuk diperiksa.`,
            route: '/penguji/revisi',
            badge: 'Revisi',
          });
        }
      }

      if (c.currentStage === 'FINAL_GRADING' && c.finalGrading?.qrHash) {
        const sidang = findLatestSession(c, 'SIDANG');
        const panelRole = getExaminerPanelRole(sidang, userId);
        if (panelRole && !c.finalGrading?.sah?.[panelRole]) {
          items.push({
            id: `nilai-penguji-${c.id}-${panelRole}`,
            caseId: c.id,
            studentName: name,
            studentNim: nim,
            title: 'Pengesahan Nilai Akhir',
            message: `${name} menunggu pengesahan nilai oleh penguji.`,
            route: '/penguji/berita-acara',
            badge: 'Nilai',
          });
        }
      }
    }
  } else if (role === 'mahasiswa') {
    const myCases = userId != null
      ? cases.filter((c) => String(c.mahasiswaId) === String(userId) || String(c.mahasiswa?.id) === String(userId))
      : cases;
    for (const c of myCases) {
      const sempro = findLatestSession(c, 'SEMPRO');
      const sidang = findLatestSession(c, 'SIDANG');
      if (sempro?.status === 'REJECTED_ACC') {
        items.push({
          id: `mhs-sempro-rej-${c.id}`,
          caseId: c.id,
          studentName: c.mahasiswa?.name || 'Mahasiswa',
          studentNim: c.mahasiswa?.nim || '-',
          title: 'Pengajuan Sempro Dikembalikan',
          message: sempro.accCatatan || 'Pembimbing meminta perbaikan proposal Sempro.',
          route: '/mahasiswa/ujian',
          badge: 'Perbaikan',
        });
      } else if (c.stageStatus === 'REWORK_REQUIRED') {
        items.push({
          id: `mhs-rework-${c.id}-${c.currentStage}`,
          caseId: c.id,
          studentName: c.mahasiswa?.name || 'Mahasiswa',
          studentNim: c.mahasiswa?.nim || '-',
          title: 'Berkas Perlu Perbaikan',
          message: 'Pembimbing atau penguji meminta revisi berkas Anda.',
          route: c.currentStage === 'FORM_APPROVAL' ? '/mahasiswa/pengajuan' : '/mahasiswa/bimbingan',
          badge: 'Revisi',
        });
      }

      const activeScheduled = [sempro, sidang].find((s) => s?.status === 'SCHEDULED');
      if (activeScheduled) {
        items.push({
          id: `mhs-sched-${c.id}-${activeScheduled.id}`,
          caseId: c.id,
          studentName: c.mahasiswa?.name || 'Mahasiswa',
          studentNim: c.mahasiswa?.nim || '-',
          title: `Jadwal ${activeScheduled.jenis} Diterbitkan`,
          message: `${activeScheduled.tanggal} · ${activeScheduled.jamSlot} (${activeScheduled.ruang})`,
          route: '/mahasiswa/ujian',
          badge: 'Terjadwal',
        });
      }
    }
  }

  return items;
}

export function getNavBadgeCount(navTo, notifications = []) {
  const aliases = {
    '/dosen/majelis': new Set(['/dosen/majelis', '/dosen/revisi', '/dosen/nilai']),
    '/penguji/berita-acara': new Set(['/penguji/berita-acara', '/penguji/revisi']),
  };
  const targets = aliases[navTo] || new Set([navTo]);
  return notifications.filter((item) => targets.has(item.route)).length;
}
