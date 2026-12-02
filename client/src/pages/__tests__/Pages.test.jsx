import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { AuthContext } from '../../context/AuthContext';
import { authApi } from '../../api/client';
import App from '../../App';
import { LoginPage } from '../LoginPage';
import { DashboardPage } from '../DashboardPage';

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

  it('keeps the portal session until the selected demo role is confirmed', async () => {
    const auth = buildAuthValue({
      user: { id: 1, role: 'mahasiswa', name: 'Mohammad Elghifary' },
    });
    auth.activeCase = auth.cases[0];

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <AuthContext.Provider value={auth}>
          <DashboardPage />
        </AuthContext.Provider>
      </MemoryRouter>
    );

    const selector = screen.getByRole('combobox', { name: 'Pilih kasus mahasiswa atau peran demo' });
    fireEvent.keyDown(selector, { key: 'Enter' });
    const student = screen.getByRole('option', { name: /Mohammad Elghifary/ });
    const examiner = screen.getByRole('option', { name: 'Penguji Utama' });
    expect(student).toBeInTheDocument();
    fireEvent.click(examiner);

    const dialog = await screen.findByRole('dialog', { name: 'Beralih ke Penguji Utama?' });
    expect(auth.quickSwitchRole).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(dialog).not.toBeInTheDocument();
    expect(auth.quickSwitchRole).not.toHaveBeenCalled();

    fireEvent.keyDown(selector, { key: 'Enter' });
    const reopenedExaminer = screen.getByRole('option', { name: 'Penguji Utama' });
    expect(fireEvent.keyDown(reopenedExaminer, { key: 'Enter' })).toBe(false);
    fireEvent.click(await screen.findByRole('button', { name: 'Beralih Peran' }));
    await waitFor(() => expect(auth.quickSwitchRole).toHaveBeenCalledWith('penguji', undefined));
  });

  it('renders role mismatch quick-switch prompt when actor visits another role route', () => {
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
    expect(screen.getByRole('button', { name: /Beralih ke Prodi/i })).toBeInTheDocument();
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
});
