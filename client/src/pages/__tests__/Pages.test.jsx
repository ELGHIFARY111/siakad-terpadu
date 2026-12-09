import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthContext } from '../../context/AuthContext';
import { authApi, externalApi, ujianApi } from '../../api/client';
import { getNotificationsForUser } from '../../utils/notifications';
import App from '../../App';
import { LoginPage } from '../LoginPage';
import { DashboardPage } from '../DashboardPage';
import { PengajuanSkripsi } from '../mahasiswa/PengajuanSkripsi';
import { ApprovalParalel } from '../dosen/ApprovalParalel';
import { AutoSchedulerMonitor } from '../prodi/AutoSchedulerMonitor';

function buildAuthValue(overrides = {}) {
  return {
    user: null,
    actors: [
      { id: 1, name: 'Mohammad Elghifary', username: '240411100108', role: 'mahasiswa', nim: '240411100108' },
      { id: 4, name: 'Dr. Rika Yunitarini, S.T., MT', username: '198306072006042001', role: 'dosen_wali', nip: '198306072006042001' },
      { id: 5, name: 'Dr. Ir. Budi Santoso, M.Kom', username: '197804122005011002', role: 'dospem_lain', nip: '197804122005011002' },
      { id: 7, name: 'Koordinator Skripsi Prodi IF', username: 'prodi01', role: 'prodi', nip: 'prodi01' },
      { id: 8, name: 'Prof. Dr. Arif Muntasa, S.Si., M.T.', username: '197501102002121001', role: 'penguji', nip: '197501102002121001' },
      { id: 9, name: 'Admin Sistem SISRI UTM', username: 'admin', role: 'sistem', nip: 'admin' },
    ],
    lecturers: [],
    cases: [
      {
        id: 1,
        mahasiswaId: 1,
        mahasiswa: { id: 1, name: 'Mohammad Elghifary', nim: '240411100108', prodi: 'Teknik Informatika' },
        jalur: 'MBKM Riset',
        currentStage: 'INITIATION',
        stageNumber: 1,
        stageStatus: 'ACTIVE',
        dosenWali: { id: 4, name: 'Dr. Rika Yunitarini, S.T., MT' },
        posisiWali: 'Dospem 1',
        dospemLain: { id: 5, name: 'Dr. Ir. Budi Santoso, M.Kom', kuotaTerpakai: 4, kuotaMaks: 10 },
        penguji: { id: 8, name: 'Prof. Dr. Arif Muntasa, S.Si., M.T.' },
        external: { sksTotal: 132, krsSkripsiAktif: true, bebasPerpus: true, plagiasiPct: 11 },
        mbkm: { rubrikAutoOk: false, prodiApproved: false },
        apiValidation: { validated: false, failReason: null },
        formApproval: { submitted: false },
        bab13: {},
        bab45: {},
        bimbinganLogs: [],
        ujianSessions: [],
        finalGrading: {},
        auditLogs: [],
      },
    ],
    activeCaseId: 1,
    activeCase: null,
    notifications: [],
    loading: false,
    error: null,
    login: vi.fn().mockResolvedValue({ id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary' }),
    quickSwitchRole: vi.fn().mockResolvedValue({ id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary' }),
    logout: vi.fn(),
    refreshCases: vi.fn().mockResolvedValue([]),
    selectCase: vi.fn(),
    resetDemo: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

describe('SISRI To-Be Pages & Routing', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('redirects unauthenticated root to a single login form with all six roles', () => {
    const auth = buildAuthValue({ user: null });
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthContext.Provider value={auth}>
          <App />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'SISRI' })).toBeInTheDocument();
    expect(screen.queryByText(/Alur Utama Layanan/i)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Daftar akun' })).toHaveAttribute('href', '/register');
    const roleSelect = screen.getByRole('combobox', { name: 'Peran akun' });
    expect(roleSelect).toHaveValue('mahasiswa');
    expect(Array.from(roleSelect.options, (option) => option.textContent)).toEqual([
      'Mahasiswa', 'Dosen Wali', 'Dosen Pembimbing Lain', 'Prodi', 'Penguji Prodi', 'Sistem',
    ]);
    expect(screen.getByRole('button', { name: 'Masuk Cepat Demo' })).toBeInTheDocument();
  });

  it.each([
    ['mahasiswa', 'NIM', '240411100108'],
    ['dosen_wali', 'NIP', '198306072006042001'],
    ['dospem_lain', 'NIP', '197804122005011002'],
    ['penguji', 'NIP', '197501102002121001'],
    ['prodi', 'Nama Pengguna', 'prodi01'],
  ])('submits credentials with the selected %s role', async (role, label, username) => {
    const loginMock = vi.fn().mockResolvedValue({ role });
    const auth = buildAuthValue({ login: loginMock });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthContext.Provider value={auth}>
          <LoginPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Peran akun' }), {
      target: { value: role },
    });
    expect(auth.quickSwitchRole).not.toHaveBeenCalled();
    expect(loginMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(label), {
      target: { value: username },
    });
    fireEvent.change(screen.getByLabelText(/^Kata Sandi$/i), {
      target: { value: 'sisri2026' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith(username, 'sisri2026', role);
    });
  });

  it('registers a student from the login page and returns with the NIM filled', async () => {
    const nim = '240411109901';
    const register = vi.spyOn(authApi, 'register').mockRejectedValueOnce({
      response: { data: { error: 'NIM sudah terdaftar.' } },
    }).mockResolvedValueOnce({ user: { nim } });
    const auth = buildAuthValue();

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthContext.Provider value={auth}>
          <App />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('link', { name: 'Daftar akun' }));
    await screen.findByRole('heading', { name: 'Daftar Akun Mahasiswa' });
    fireEvent.change(screen.getByLabelText('Nama lengkap'), { target: { value: 'Mahasiswa Uji' } });
    fireEvent.change(screen.getByLabelText('NIM'), { target: { value: nim } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'kata-sandi-uji' } });
    fireEvent.click(screen.getByRole('button', { name: 'Daftar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('NIM sudah terdaftar.');
    expect(screen.getByLabelText('NIM')).toHaveValue(nim);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar' }));

    expect(await screen.findByRole('status')).toHaveTextContent('Akun berhasil dibuat.');
    expect(register).toHaveBeenLastCalledWith({
      name: 'Mahasiswa Uji', nim, password: 'kata-sandi-uji',
    });
    expect(screen.getByLabelText('NIM')).toHaveValue(nim);
    expect(screen.getByLabelText('Kata sandi')).toHaveValue('');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('allows selecting any demo actor from Login Cepat options on LoginPage', async () => {
    const quickSwitchMock = vi.fn().mockResolvedValue({ id: 7, role: 'prodi', name: 'Koordinator Skripsi Prodi IF' });
    const auth = buildAuthValue({ quickSwitchRole: quickSwitchMock });

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AuthContext.Provider value={auth}>
          <LoginPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const quickSelect = screen.getByRole('combobox', { name: 'Pilih akun login cepat' });
    expect(quickSelect).toBeInTheDocument();
    fireEvent.change(quickSelect, { target: { value: 'prodi:7' } });
    fireEvent.click(screen.getByRole('button', { name: 'Masuk Cepat Demo' }));

    await waitFor(() => expect(quickSwitchMock).toHaveBeenCalledWith('prodi', 7));
  });

  it('hides WorkflowStepper for non-mahasiswa roles and removes navbar quick role switch', () => {
    const auth = buildAuthValue({
      user: { id: 4, role: 'dosen_wali', name: 'Dr. Rika Yunitarini, S.T., MT', nip: '198306072006042001' },
    });
    auth.activeCase = auth.cases[0];

    const { rerender } = render(
      <MemoryRouter initialEntries={['/dosen/approval']}>
        <AuthContext.Provider value={auth}>
          <ApprovalParalel />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.queryByRole('navigation', { name: 'Tahapan Alur Skripsi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Pilih kasus mahasiswa atau peran demo/i })).not.toBeInTheDocument();

    const mhsAuth = buildAuthValue({
      user: { id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary', nim: '240411100108' },
    });
    mhsAuth.activeCase = mhsAuth.cases[0];

    rerender(
      <MemoryRouter initialEntries={['/mahasiswa/pengajuan']}>
        <AuthContext.Provider value={mhsAuth}>
          <PengajuanSkripsi />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: 'Tahapan Alur Skripsi' })).toBeInTheDocument();
  });

  it('renders restricted route notice without quick-switch buttons when actor visits another role route', () => {
    const auth = buildAuthValue({
      user: { id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary', nim: '240411100108' },
    });
    auth.activeCase = auth.cases[0];

    render(
      <MemoryRouter initialEntries={['/prodi/ekuivalensi']}>
        <AuthContext.Provider value={auth}>
          <App />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByText(/Rute Memerlukan Peran Prodi/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Beralih ke Prodi/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ganti Akun di Login/i })).toBeInTheDocument();
  });

  it('renders simplified DashboardPage without KPI links and allows minimizing/expanding the sidebar', () => {
    const auth = buildAuthValue({
      user: { id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary', nim: '240411100108' },
    });
    auth.activeCase = auth.cases[0];

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={auth}>
          <DashboardPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Ringkasan Portal' })).toBeInTheDocument();
    expect(screen.getByText('Total Kasus')).toBeInTheDocument();
    expect(screen.getByText('Menunggu Gate')).toBeInTheDocument();
    expect(screen.queryByText(/Analitik KPI/i)).not.toBeInTheDocument();

    const sidebar = screen.getByLabelText('Sidebar navigasi');
    expect(sidebar).toHaveAttribute('data-collapsed', 'false');

    const collapseBtn = screen.getByRole('button', { name: 'Perkecil sidebar' });
    expect(collapseBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(collapseBtn);

    expect(sidebar).toHaveAttribute('data-collapsed', 'true');
    expect(window.localStorage.getItem('sisri_sidebar_collapsed')).toBe('true');

    const expandBtn = screen.getByRole('button', { name: 'Perluas sidebar' });
    expect(expandBtn).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(expandBtn);

    expect(sidebar).toHaveAttribute('data-collapsed', 'false');
    expect(window.localStorage.getItem('sisri_sidebar_collapsed')).toBe('false');
  });

  it('displays live notifications for pending student Sempro submissions and opens popover list', async () => {
    const semproCase = {
      id: 2,
      mahasiswaId: 2,
      mahasiswa: { id: 2, name: 'RB. Ainul Yakin', nim: '240411100129' },
      jalur: 'Skripsi Reguler',
      currentStage: 'SEMPRO',
      stageNumber: 5,
      stageStatus: 'WAITING_GATEWAY',
      dosenWali: { id: 4, name: 'Dr. Rika Yunitarini, S.T., MT' },
      posisiWali: 'Dospem 1',
      posisiDosenWali: 'DP1',
      dospemLain: { id: 5, name: 'Dr. Ir. Budi Santoso, M.Kom', kuotaTerpakai: 4, kuotaMaks: 10 },
      majelis: { dp1: { id: 4, name: 'Dr. Rika Yunitarini, S.T., MT' }, dp2: { id: 5, name: 'Dr. Ir. Budi Santoso, M.Kom' } },
      ujianSessions: [
        {
          id: 10,
          jenis: 'SEMPRO',
          attemptNo: 1,
          status: 'PENDING_ACC',
          accDp1: null,
          accDp2: null,
          naskahName: 'proposal_ainul.pdf',
          naskahUrl: '/uploads/proposal_ainul.pdf',
        },
      ],
      bimbinganLogs: [],
      auditLogs: [],
      finalGrading: {},
    };
    const dosenUser = { id: 4, role: 'dosen_wali', name: 'Dr. Rika Yunitarini, S.T., MT', nip: '198306072006042001' };
    const notifications = getNotificationsForUser([semproCase], dosenUser);
    expect(notifications).toHaveLength(1);
    expect(notifications[0].title).toBe('Mahasiswa Mengajukan Sempro');

    const auth = buildAuthValue({
      user: dosenUser,
      cases: [semproCase],
      activeCaseId: 2,
      activeCase: semproCase,
      notifications,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={auth}>
          <DashboardPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const bellBtn = screen.getByRole('button', { name: /Notifikasi pengajuan \(1\)/i });
    expect(bellBtn).toBeInTheDocument();
    expect(screen.getAllByText(/Mahasiswa Mengajukan Sempro/i).length).toBeGreaterThanOrEqual(1);

    fireEvent.click(bellBtn);
    expect(screen.getByRole('region', { name: 'Daftar notifikasi pengajuan' })).toBeInTheDocument();
    expect(screen.getAllByText(/RB\. Ainul Yakin \(240411100129\) mengajukan Seminar Proposal/i).length).toBeGreaterThanOrEqual(1);
  });

  it('renders unified PengajuanSkripsi without SKS/KRS/Perpus validation panels', () => {
    const auth = buildAuthValue({
      user: { id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary', nim: '240411100108' },
    });
    auth.activeCase = auth.cases[0];

    render(
      <MemoryRouter initialEntries={['/mahasiswa/pengajuan']}>
        <AuthContext.Provider value={auth}>
          <PengajuanSkripsi />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { name: 'Pengajuan Skripsi' })).toBeInTheDocument();
    expect(screen.getByLabelText('Judul Skripsi')).toBeInTheDocument();
    expect(screen.queryByText(/Validasi Otomatis API SIAKAD/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Total SKS/i)).not.toBeInTheDocument();
  });

  it('allows advisors to ACC Sempro on ApprovalParalel and Prodi to batch schedule ready registrants', async () => {
    const accMock = vi.spyOn(ujianApi, 'accSempro').mockResolvedValue({ message: 'OK' });
    const batchMock = vi.spyOn(ujianApi, 'scheduleBatch').mockResolvedValue({ scheduledCount: 1, message: '1 sesi dijadwalkan' });
    vi.spyOn(externalApi, 'getSchedules').mockResolvedValue({
      schedules: [
        {
          id: 20,
          caseId: 4,
          mahasiswaName: 'Salsa Nabila Putri',
          mahasiswaNim: '240411100142',
          jenis: 'SEMPRO',
          attemptNo: 1,
          status: 'READY_TO_SCHEDULE',
          dosenWaliName: 'Dr. Rika Yunitarini, S.T., MT',
          dospemLainName: 'Siti Aminah, S.Kom., M.T.',
        },
      ],
    });

    const semproPendingCase = {
      id: 2,
      mahasiswaId: 2,
      mahasiswa: { id: 2, name: 'RB. Ainul Yakin', nim: '240411100129' },
      jalur: 'Skripsi Reguler',
      currentStage: 'SEMPRO',
      stageNumber: 5,
      stageStatus: 'WAITING_GATEWAY',
      dosenWali: { id: 4, name: 'Dr. Rika Yunitarini, S.T., MT' },
      posisiDosenWali: 'DP1',
      dospemLain: { id: 5, name: 'Dr. Ir. Budi Santoso, M.Kom' },
      ujianSessions: [
        {
          id: 10,
          jenis: 'SEMPRO',
          attemptNo: 1,
          status: 'PENDING_ACC',
          accDp1: null,
          accDp2: null,
          accProdi: null,
          naskahName: 'prop.pdf',
        },
      ],
      bimbinganLogs: [],
      auditLogs: [],
      finalGrading: {},
    };

    const prodiUser = { id: 7, role: 'prodi', name: 'Koordinator Skripsi Prodi IF' };
    const prodiNotifs = getNotificationsForUser([semproPendingCase], prodiUser);
    expect(prodiNotifs.some((n) => n.badge === 'ACC Sempro' && n.route === '/prodi/penjadwalan')).toBe(true);

    const dosenAuth = buildAuthValue({
      user: { id: 4, role: 'dosen_wali', name: 'Dr. Rika Yunitarini, S.T., MT' },
      cases: [semproPendingCase],
      activeCaseId: 2,
      activeCase: semproPendingCase,
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/dosen/approval']}>
        <AuthContext.Provider value={dosenAuth}>
          <ApprovalParalel />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    expect(screen.getByText('ACC Koorprodi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ACC Sempro' }));
    await waitFor(() => expect(accMock).toHaveBeenCalledWith(2, { role: 'dp1', approved: true }));
    unmount();

    const prodiAuth = buildAuthValue({
      user: prodiUser,
      cases: [semproPendingCase],
      activeCaseId: 2,
      activeCase: semproPendingCase,
    });

    vi.spyOn(externalApi, 'getSchedules').mockResolvedValue({
      examiners: [
        { id: 8, name: 'Prof. Dr. Arif Muntasa, S.Si., M.T.', nip: '197501102002121001' },
        { id: 10, name: 'Dr. Arik Kurniawati, S.Kom., M.T.', nip: '197901152005012001' },
      ],
      rooms: ['Ruang Seminar IF-204', 'Ruang Sidang R.302 FT UTM'],
      slots: ['09:00 WIB', '11:00 WIB'],
      schedules: [
        {
          id: 10,
          caseId: 2,
          mahasiswaName: 'RB. Ainul Yakin',
          mahasiswaNim: '240411100129',
          judul: 'Deteksi Anomali',
          jenis: 'SEMPRO',
          attemptNo: 1,
          status: 'PENDING_ACC',
          accDp1: true,
          accDp2: true,
          accProdi: null,
          naskahName: 'prop.pdf',
          dosenWaliName: 'Dr. Rika Yunitarini, S.T., MT',
          dospemLainName: 'Dr. Ir. Budi Santoso, M.Kom',
        },
        {
          id: 20,
          caseId: 4,
          mahasiswaName: 'Salsa Nabila Putri',
          mahasiswaNim: '240411100142',
          jenis: 'SEMPRO',
          attemptNo: 1,
          status: 'READY_TO_SCHEDULE',
          dp1Id: 4,
          dp2Id: 6,
          dosenWaliName: 'Dr. Rika Yunitarini, S.T., MT',
          dospemLainName: 'Siti Aminah, S.Kom., M.T.',
        },
      ],
    });

    render(
      <MemoryRouter initialEntries={['/prodi/penjadwalan']}>
        <AuthContext.Provider value={prodiAuth}>
          <AutoSchedulerMonitor />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const prodiAccBtn = await screen.findByRole('button', { name: /ACC Sempro \(Koorprodi\)/i });
    fireEvent.click(prodiAccBtn);
    await waitFor(() => expect(accMock).toHaveBeenCalledWith(2, { role: 'prodi', approved: true }));

    // Clicking schedule without filling manual inputs does not auto-generate
    const scheduleBtn = await screen.findByRole('button', { name: /Jadwalkan Ruang & Penguji/i });
    fireEvent.click(scheduleBtn);
    expect(batchMock).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Tanggal Ujian Salsa Nabila Putri/i), {
      target: { value: '2026-12-21' },
    });
    fireEvent.change(screen.getByLabelText(/Jam Ujian Salsa Nabila Putri/i), {
      target: { value: '09:00 WIB' },
    });
    fireEvent.change(screen.getByLabelText(/Ruangan Ujian Salsa Nabila Putri/i), {
      target: { value: 'Ruang Seminar IF-204' },
    });
    fireEvent.change(screen.getByLabelText(/Penguji Utama Salsa Nabila Putri/i), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText(/Penguji Anggota Salsa Nabila Putri/i), {
      target: { value: '10' },
    });

    fireEvent.click(scheduleBtn);
    await waitFor(() =>
      expect(batchMock).toHaveBeenCalledWith({
        assignments: [
          {
            sessionId: 20,
            tanggal: '2026-12-21',
            jamSlot: '09:00 WIB',
            ruang: 'Ruang Seminar IF-204',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      })
    );

    // Supports custom typed hour & custom room when "__custom__" is chosen
    fireEvent.change(screen.getByLabelText(/Tanggal Ujian Salsa Nabila Putri/i), {
      target: { value: '2026-12-22' },
    });
    fireEvent.change(screen.getByLabelText(/Jam Ujian Salsa Nabila Putri/i), {
      target: { value: '__custom__' },
    });
    fireEvent.change(screen.getByLabelText(/Jam Manual Salsa Nabila Putri/i), {
      target: { value: '14:15 WIB' },
    });
    fireEvent.change(screen.getByLabelText(/Ruangan Ujian Salsa Nabila Putri/i), {
      target: { value: '__custom__' },
    });
    fireEvent.change(screen.getByLabelText(/Ruang Manual Salsa Nabila Putri/i), {
      target: { value: 'Lab AI FT-UTM' },
    });
    fireEvent.change(screen.getByLabelText(/Penguji Utama Salsa Nabila Putri/i), {
      target: { value: '8' },
    });
    fireEvent.change(screen.getByLabelText(/Penguji Anggota Salsa Nabila Putri/i), {
      target: { value: '10' },
    });

    fireEvent.click(screen.getByRole('button', { name: /Simpan Jadwal Ini/i }));
    await waitFor(() =>
      expect(batchMock).toHaveBeenCalledWith({
        assignments: [
          {
            sessionId: 20,
            tanggal: '2026-12-22',
            jamSlot: '14:15 WIB',
            ruang: 'Lab AI FT-UTM',
            pengujiUtamaId: 8,
            pengujiAnggotaId: 10,
          },
        ],
      })
    );
  });
});
