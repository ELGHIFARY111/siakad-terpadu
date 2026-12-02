export const ROLES = [
  {
    key: 'mahasiswa',
    label: 'Mahasiswa',
    shortLabel: 'Mahasiswa',
    laneLabel: 'Lane 1: Mahasiswa',
    homeRoute: '/mahasiswa/inisiasi',
  },
  {
    key: 'dosen_wali',
    label: 'Dosen Wali',
    shortLabel: 'Dosen Wali',
    laneLabel: 'Lane 2: Dosen Wali',
    homeRoute: '/dosen/approval',
  },
  {
    key: 'dospem_lain',
    label: 'Dosen Pembimbing Lain',
    shortLabel: 'Dospem Lain',
    laneLabel: 'Lane 3: Dospem Lain',
    homeRoute: '/dosen/approval',
  },
  {
    key: 'prodi',
    label: 'Prodi',
    shortLabel: 'Prodi',
    laneLabel: 'Lane 4: Prodi / Koordinator',
    homeRoute: '/prodi/ekuivalensi',
  },
  {
    key: 'penguji',
    label: 'Penguji Prodi',
    shortLabel: 'Penguji',
    laneLabel: 'Lane 5: Dosen Penguji',
    homeRoute: '/penguji/jadwal',
  },
  {
    key: 'sistem',
    label: 'Sistem',
    shortLabel: 'Sistem',
    laneLabel: 'Lane 6: Sistem SISRI',
    homeRoute: '/sistem/simulator',
  },
];

export const ROLE_MAP = Object.fromEntries(ROLES.map((r) => [r.key, r]));

export const BPMN_STAGES = [
  {
    number: 1,
    key: 'INITIATION',
    label: 'Inisiasi & MBKM',
    shortLabel: 'Inisiasi',
    route: '/mahasiswa/inisiasi',
  },
  {
    number: 2,
    key: 'API_VALIDATION',
    label: 'Validasi API',
    shortLabel: 'Validasi API',
    route: '/mahasiswa/inisiasi',
  },
  {
    number: 3,
    key: 'FORM_APPROVAL',
    label: 'Form & AND1',
    shortLabel: 'Form AND1',
    route: '/mahasiswa/form-terpadu',
  },
  {
    number: 4,
    key: 'BAB13_GUIDANCE',
    label: 'Bimbingan Bab 1-3',
    shortLabel: 'Bab 1-3',
    route: '/mahasiswa/bimbingan',
  },
  {
    number: 5,
    key: 'SEMPRO',
    label: 'Seminar Proposal',
    shortLabel: 'Sempro',
    route: '/mahasiswa/ujian',
  },
  {
    number: 6,
    key: 'BAB45_RESEARCH',
    label: 'Bimbingan Bab 4-5',
    shortLabel: 'Bab 4-5',
    route: '/mahasiswa/bimbingan',
  },
  {
    number: 7,
    key: 'SIDANG',
    label: 'Sidang Skripsi',
    shortLabel: 'Sidang',
    route: '/mahasiswa/ujian',
  },
  {
    number: 8,
    key: 'FINAL_GRADING',
    label: 'QR & Nilai Akhir',
    shortLabel: 'QR & Nilai',
    route: '/mahasiswa/revisi-akhir',
  },
];

export const ROLE_NAVIGATION = {
  mahasiswa: [
    { to: '/mahasiswa/inisiasi', label: 'Inisiasi & Validasi API', icon: 'Compass' },
    { to: '/mahasiswa/form-terpadu', label: 'Form Terpadu (AND1)', icon: 'FileCheck2' },
    { to: '/mahasiswa/bimbingan', label: 'Bimbingan Bab 1-5', icon: 'BookOpenCheck' },
    { to: '/mahasiswa/ujian', label: 'Ujian Sempro & Sidang', icon: 'CalendarClock' },
    { to: '/mahasiswa/revisi-akhir', label: 'Revisi & QR Akhir', icon: 'QrCode' },
  ],
  dosen_wali: [
    { to: '/dosen/majelis', label: 'Ruang Kerja Majelis', icon: 'ClipboardList' },
    { to: '/dosen/approval', label: 'Persetujuan Form (AND1)', icon: 'ClipboardCheck' },
    { to: '/dosen/bimbingan', label: 'Validasi Bimbingan', icon: 'CheckSquare' },
    { to: '/dosen/revisi', label: 'Validasi Revisi Ujian', icon: 'FileCheck2' },
    { to: '/dosen/nilai', label: 'Pengesahan Nilai (AND6)', icon: 'Award' },
  ],
  dospem_lain: [
    { to: '/dosen/majelis', label: 'Ruang Kerja Majelis', icon: 'ClipboardList' },
    { to: '/dosen/approval', label: 'Persetujuan Form (AND1)', icon: 'ClipboardCheck' },
    { to: '/dosen/bimbingan', label: 'Validasi Bimbingan', icon: 'CheckSquare' },
    { to: '/dosen/revisi', label: 'Validasi Revisi Ujian', icon: 'FileCheck2' },
    { to: '/dosen/nilai', label: 'Pengesahan Nilai (AND6)', icon: 'Award' },
  ],
  prodi: [
    { to: '/prodi/ekuivalensi', label: 'Ekuivalensi MBKM', icon: 'GitBranch' },
    { to: '/prodi/penjadwalan', label: 'Penjadwalan Otomatis', icon: 'CalendarClock' },
    { to: '/prodi/sla', label: 'Monitoring SLA & Proses', icon: 'Activity' },
  ],
  penguji: [
    { to: '/penguji/jadwal', label: 'Jadwal Pengujian', icon: 'CalendarClock' },
    { to: '/penguji/berita-acara', label: 'Berita Acara & Nilai', icon: 'ClipboardList' },
    { to: '/penguji/revisi', label: 'Validasi Revisi Ujian', icon: 'FileCheck2' },
  ],
  sistem: [
    { to: '/sistem/simulator', label: 'Simulator API & Gateway', icon: 'Cpu' },
  ],
};

export const STAGE_STATUS_META = {
  ACTIVE: { variant: 'info', label: 'Aktif' },
  WAITING_GATEWAY: { variant: 'waiting', label: 'Menunggu Gateway' },
  REWORK_REQUIRED: { variant: 'waiting', label: 'Perlu Revisi' },
  GATEWAY_BLOCKED: { variant: 'rejected', label: 'Terblokir Gateway' },
  COMPLETED: { variant: 'valid', label: 'Selesai' },
};
