import { useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ArrowRight, LayoutDashboard, ShieldAlert, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError } from './api/client';
import { useAuth } from './context/AuthContext';
import { ROLE_MAP } from './constants/workflow';
import { AppShell } from './components/layout/AppShell';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { DashboardPage } from './pages/DashboardPage';
import { InisiasiMBKM } from './pages/mahasiswa/InisiasiMBKM';
import { FormTerpadu } from './pages/mahasiswa/FormTerpadu';
import { BimbinganLog } from './pages/mahasiswa/BimbinganLog';
import { UjianDaftar } from './pages/mahasiswa/UjianDaftar';
import { RevisiAkhir } from './pages/mahasiswa/RevisiAkhir';
import { ApprovalParalel } from './pages/dosen/ApprovalParalel';
import { ValidasiBimbingan } from './pages/dosen/ValidasiBimbingan';
import { ValidasiRevisi } from './pages/dosen/ValidasiRevisi';
import { PengesahanNilai } from './pages/dosen/PengesahanNilai';
import { EkuivalensiMBKM } from './pages/prodi/EkuivalensiMBKM';
import { AutoSchedulerMonitor } from './pages/prodi/AutoSchedulerMonitor';
import { MonitoringSLA } from './pages/prodi/MonitoringSLA';
import { JadwalUjian } from './pages/penguji/JadwalUjian';
import { ExamPanelWorkspace } from './pages/penguji/ExamPanelWorkspace';
import { InputBeritaAcaraNilai } from './pages/penguji/InputBeritaAcaraNilai';
import { ValidasiRevisiPenguji } from './pages/penguji/ValidasiRevisiPenguji';
import { APISimulatorPage } from './pages/sistem/APISimulatorPage';

const ALL_ROLES = [
  'mahasiswa',
  'dosen_wali',
  'dospem_lain',
  'prodi',
  'penguji',
  'sistem',
];

function RoleMismatchPrompt({ allowedRoles, pathname }) {
  const { user, quickSwitchRole } = useAuth();
  const [switchingTo, setSwitchingTo] = useState(null);

  const currentRoleMeta = ROLE_MAP[user?.role] || ROLE_MAP.mahasiswa;
  const targetRoleLabels = allowedRoles
    .map((key) => ROLE_MAP[key]?.label || key)
    .join(' atau ');

  const handleQuickSwitch = async (targetRole) => {
    setSwitchingTo(targetRole);
    try {
      await quickSwitchRole(targetRole);
      const targetMeta = ROLE_MAP[targetRole];
      toast.success(`Beralih ke peran ${targetMeta?.label || targetRole}`);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal beralih peran aktor.'));
    } finally {
      setSwitchingTo(null);
    }
  };

  return (
    <AppShell
      title="Penyesuaian Peran Aktor BPMN"
      subtitle="Halaman yang Anda buka dimiliki oleh lane aktor lain. Gunakan tombol alih peran cepat di bawah untuk melanjutkan demonstrasi."
      hideStepper
      hideAuditRail
    >
      <section
        aria-labelledby="role-switch-prompt-heading"
        className="max-w-2xl mx-auto bg-surface border border-hairline rounded-lg p-6 shadow-subtle space-y-5"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-md bg-semantic-warning-bg border border-amber-200 text-semantic-warning flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2
              id="role-switch-prompt-heading"
              className="text-base font-heading font-semibold text-ink"
            >
              Rute Memerlukan Peran {targetRoleLabels}
            </h2>
            <p className="text-sm text-muted leading-relaxed">
              Anda saat ini masuk sebagai{' '}
              <strong className="text-ink">{currentRoleMeta.label}</strong> (
              {currentRoleMeta.laneLabel}), sedangkan halaman{' '}
              <code className="font-mono text-xs px-1.5 py-0.5 rounded-sm bg-elevated text-ink">
                {pathname}
              </code>{' '}
              dikhususkan untuk peran <strong className="text-ink">{targetRoleLabels}</strong>.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-md bg-canvas border border-hairline space-y-3">
          <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
            Alih Peran Cepat (1-Klik Tanpa Keluar)
          </p>
          <div className="flex flex-wrap gap-2.5">
            {allowedRoles.map((roleKey) => {
              const meta = ROLE_MAP[roleKey] || { label: roleKey, laneLabel: roleKey };
              const busy = switchingTo === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  disabled={switchingTo !== null}
                  onClick={() => handleQuickSwitch(roleKey)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors"
                >
                  <UserCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {busy ? 'Mengalihkan...' : `Beralih ke ${meta.label}`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="pt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-label font-medium text-muted hover:text-ink"
          >
            <LayoutDashboard className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Kembali ke Ringkasan Portal</span>
          </Link>

          {currentRoleMeta.homeRoute && (
            <Link
              to={currentRoleMeta.homeRoute}
              className="inline-flex items-center gap-1.5 text-xs font-label font-medium text-utm hover:underline"
            >
              <span>Buka Ruang Kerja {currentRoleMeta.label}</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Link>
          )}
        </div>
      </section>
    </AppShell>
  );
}

function ProtectedRoute({ allowedRoles, children }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (
    Array.isArray(allowedRoles) &&
    allowedRoles.length > 0 &&
    !allowedRoles.includes(user.role)
  ) {
    return (
      <RoleMismatchPrompt
        allowedRoles={allowedRoles}
        pathname={location.pathname}
      />
    );
  }

  return children;
}

function NotFoundView() {
  const { user } = useAuth();

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <AppShell
      title="Halaman Tidak Ditemukan"
      subtitle="Rute yang Anda tuju tidak tersedia dalam alur portal SISRI Terintegrasi."
      hideStepper
      hideAuditRail
    >
      <section className="max-w-lg mx-auto bg-surface border border-hairline rounded-lg p-6 shadow-subtle space-y-4">
        <h2 className="text-base font-heading font-semibold text-ink">
          Rute Portal Tidak Dikenal
        </h2>
        <p className="text-sm text-muted">
          Silakan kembali ke Ringkasan Portal untuk memilih tahap skripsi atau ruang kerja sesuai peran aktif Anda.
        </p>
        <Link
          to="/dashboard"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium"
        >
          <LayoutDashboard className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Kembali ke Ringkasan Portal</span>
        </Link>
      </section>
    </AppShell>
  );
}

export function App() {
  const { user } = useAuth();

  return (
    <Routes>
      <Route
        path="/"
        element={<Navigate to={user ? '/dashboard' : '/login'} replace />}
      />
      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />}
      />
      <Route
        path="/register"
        element={user ? <Navigate to="/dashboard" replace /> : <RegisterPage />}
      />

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute allowedRoles={ALL_ROLES}>
            <DashboardPage />
          </ProtectedRoute>
        }
      />

      {/* Lane 1: Mahasiswa */}
      <Route
        path="/mahasiswa/inisiasi"
        element={
          <ProtectedRoute allowedRoles={['mahasiswa']}>
            <InisiasiMBKM />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mahasiswa/form-terpadu"
        element={
          <ProtectedRoute allowedRoles={['mahasiswa']}>
            <FormTerpadu />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mahasiswa/bimbingan"
        element={
          <ProtectedRoute allowedRoles={['mahasiswa']}>
            <BimbinganLog />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mahasiswa/ujian"
        element={
          <ProtectedRoute allowedRoles={['mahasiswa']}>
            <UjianDaftar />
          </ProtectedRoute>
        }
      />
      <Route
        path="/mahasiswa/revisi-akhir"
        element={
          <ProtectedRoute allowedRoles={['mahasiswa']}>
            <RevisiAkhir />
          </ProtectedRoute>
        }
      />

      {/* Lane 2 & 3: Dosen Wali & Dospem Lain */}
      <Route
        path="/dosen/approval"
        element={
          <ProtectedRoute allowedRoles={['dosen_wali', 'dospem_lain']}>
            <ApprovalParalel />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dosen/bimbingan"
        element={
          <ProtectedRoute allowedRoles={['dosen_wali', 'dospem_lain']}>
            <ValidasiBimbingan />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dosen/revisi"
        element={
          <ProtectedRoute allowedRoles={['dosen_wali', 'dospem_lain']}>
            <ValidasiRevisi />
          </ProtectedRoute>
        }
      />
      <Route
        path="/dosen/nilai"
        element={
          <ProtectedRoute allowedRoles={['dosen_wali', 'dospem_lain']}>
            <PengesahanNilai />
          </ProtectedRoute>
        }
      />

      <Route path="/dosen/majelis" element={
        <ProtectedRoute allowedRoles={['dosen_wali', 'dospem_lain']}>
          <ExamPanelWorkspace />
        </ProtectedRoute>
      } />

      {/* Lane 4: Prodi */}
      <Route
        path="/prodi/ekuivalensi"
        element={
          <ProtectedRoute allowedRoles={['prodi']}>
            <EkuivalensiMBKM />
          </ProtectedRoute>
        }
      />
      <Route
        path="/prodi/penjadwalan"
        element={
          <ProtectedRoute allowedRoles={['prodi']}>
            <AutoSchedulerMonitor />
          </ProtectedRoute>
        }
      />
      <Route
        path="/prodi/sla"
        element={
          <ProtectedRoute allowedRoles={['prodi']}>
            <MonitoringSLA />
          </ProtectedRoute>
        }
      />

      {/* Lane 5: Penguji */}
      <Route
        path="/penguji/jadwal"
        element={
          <ProtectedRoute allowedRoles={['penguji']}>
            <JadwalUjian />
          </ProtectedRoute>
        }
      />
      <Route
        path="/penguji/berita-acara"
        element={
          <ProtectedRoute allowedRoles={['penguji']}>
            <InputBeritaAcaraNilai />
          </ProtectedRoute>
        }
      />
      <Route
        path="/penguji/revisi"
        element={
          <ProtectedRoute allowedRoles={['penguji']}>
            <ValidasiRevisiPenguji />
          </ProtectedRoute>
        }
      />

      {/* Lane 6: Sistem */}
      <Route
        path="/sistem/simulator"
        element={
          <ProtectedRoute allowedRoles={['sistem']}>
            <APISimulatorPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<NotFoundView />} />
    </Routes>
  );
}

export default App;
