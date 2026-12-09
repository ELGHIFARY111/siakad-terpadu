export const ROLES = [
  {
    key: 'mahasiswa',
    label: 'Mahasiswa',
    shortLabel: 'Mahasiswa',
    laneLabel: 'Mahasiswa',
    homeRoute: '/mahasiswa/pengajuan',
  },
  {
    key: 'dosen_wali',
    label: 'Dosen Wali',
    shortLabel: 'Dosen Wali',
    laneLabel: 'Dosen Wali',
    homeRoute: '/dosen/approval',
  },
  {
    key: 'dospem_lain',
    label: 'Dosen Pembimbing Lain',
    shortLabel: 'Dospem Lain',
    laneLabel: 'Dosen Pembimbing',
    homeRoute: '/dosen/approval',
  },
  {
    key: 'prodi',
    label: 'Prodi',
    shortLabel: 'Prodi',
    laneLabel: 'Koordinator Prodi',
    homeRoute: '/prodi/penjadwalan',
  },
  {
    key: 'penguji',
    label: 'Penguji Prodi',
    shortLabel: 'Penguji',
    laneLabel: 'Dosen Penguji',
    homeRoute: '/penguji/jadwal',
  },
  {
    key: 'sistem',
    label: 'Sistem',
    shortLabel: 'Sistem',
    laneLabel: 'Admin Sistem',
    homeRoute: '/sistem/simulator',
  },
];

export const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.key, r]));

export const BPMN_STAGES = [
  {
    number: 1,
    key: 'FORM_APPROVAL',
    matchKeys: ['INITIATION', 'API_VALIDATION', 'FORM_APPROVAL'],
    label: 'Pengajuan Skripsi',
    shortLabel: 'Pengajuan',
    route: '/mahasiswa/pengajuan',
  },
  {
    number: 2,
    key: 'BAB13_GUIDANCE',
    matchKeys: ['BAB13_GUIDANCE'],
    label: 'Bimbingan Bab 1-3',
    shortLabel: 'Bab 1-3',
    route: '/mahasiswa/bimbingan',
  },
  {
    number: 3,
    key: 'SEMPRO',
    matchKeys: ['SEMPRO'],
    label: 'Seminar Proposal',
    shortLabel: 'Sempro',
    route: '/mahasiswa/ujian',
  },
  {
    number: 4,
    key: 'BAB45_RESEARCH',
    matchKeys: ['BAB45_RESEARCH'],
    label: 'Bimbingan Bab 4-5',
    shortLabel: 'Bab 4-5',
    route: '/mahasiswa/bimbingan',
  },
  {
    number: 5,
    key: 'SIDANG',
    matchKeys: ['SIDANG'],
    label: 'Sidang Skripsi',
    shortLabel: 'Sidang',
    route: '/mahasiswa/ujian',
  },
  {
    number: 6,
    key: 'FINAL_GRADING',
    matchKeys: ['FINAL_GRADING'],
    label: 'Dokumen & Nilai',
    shortLabel: 'Nilai Akhir',
    route: '/mahasiswa/revisi-akhir',
  },
];

export function getDisplayStageNumber(currentStage) {
  if (currentStage === 'COMPLETED') return 7;
  const matched = BPMN_STAGES.find(
    (stage) => stage.key === currentStage || stage.matchKeys?.includes(currentStage)
  );
  return matched?.number ?? 1;
}

export const ROLE_NAVIGATION = {
  mahasiswa: [
    { to: '/mahasiswa/pengajuan', label: 'Pengajuan Skripsi', icon: 'FileCheck2' },
    { to: '/mahasiswa/bimbingan', label: 'Bimbingan', icon: 'BookOpenCheck' },
    { to: '/mahasiswa/ujian', label: 'Sempro & Sidang', icon: 'CalendarClock' },
    { to: '/mahasiswa/revisi-akhir', label: 'Dokumen & Nilai', icon: 'QrCode' },
  ],
  dosen_wali: [
    { to: '/dosen/approval', label: 'Persetujuan & ACC', icon: 'ClipboardCheck' },
    { to: '/dosen/bimbingan', label: 'Validasi Bimbingan', icon: 'CheckSquare' },
    { to: '/dosen/majelis', label: 'Ujian, Revisi & Nilai', icon: 'ClipboardList' },
  ],
  dospem_lain: [
    { to: '/dosen/approval', label: 'Persetujuan & ACC', icon: 'ClipboardCheck' },
    { to: '/dosen/bimbingan', label: 'Validasi Bimbingan', icon: 'CheckSquare' },
    { to: '/dosen/majelis', label: 'Ujian, Revisi & Nilai', icon: 'ClipboardList' },
  ],
  prodi: [
    { to: '/prodi/penjadwalan', label: 'Penjadwalan Ujian', icon: 'CalendarClock' },
    { to: '/prodi/ekuivalensi', label: 'Persetujuan MBKM', icon: 'GitBranch' },
    { to: '/prodi/sla', label: 'Pantau Progres', icon: 'Activity' },
  ],
  penguji: [
    { to: '/penguji/jadwal', label: 'Jadwal Ujian', icon: 'CalendarClock' },
    { to: '/penguji/berita-acara', label: 'Penilaian & Revisi', icon: 'ClipboardList' },
  ],
  sistem: [
    { to: '/sistem/simulator', label: 'Aktivitas & Reset', icon: 'Cpu' },
  ],
};

export const STAGE_STATUS_META = {
  ACTIVE: { variant: 'info', label: 'Aktif' },
  WAITING_GATEWAY: { variant: 'waiting', label: 'Menunggu Proses' },
  REWORK_REQUIRED: { variant: 'waiting', label: 'Perlu Perbaikan' },
  GATEWAY_BLOCKED: { variant: 'rejected', label: 'Terkendala' },
  COMPLETED: { variant: 'valid', label: 'Selesai' },
};
