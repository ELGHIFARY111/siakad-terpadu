import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { extractApiError } from '../api/client';
import { PasswordField } from '../components/common/PasswordField';
import { AuthCard } from '../components/layout/AuthCard';
import { ROLE_MAP, ROLES } from '../constants/workflow';
import { useAuth } from '../context/AuthContext';

const ACCOUNT_LABELS = {
  mahasiswa: 'NIM',
  dosen_wali: 'NIP',
  dospem_lain: 'NIP',
  prodi: 'Nama Pengguna',
  penguji: 'NIP',
  sistem: 'Nama Pengguna',
};

export function LoginPage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const { actors, loading, login, quickSwitchRole } = useAuth();
  const registeredNim = state?.registeredNim;

  const [role, setRole] = useState('mahasiswa');
  const [username, setUsername] = useState(registeredNim || '');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittingDemo, setSubmittingDemo] = useState(false);
  const [formError, setFormError] = useState(null);

  const accountLabel = ACCOUNT_LABELS[role];
  const isBusy = submitting || submittingDemo || loading;

  const navigateAfterAuth = (authenticatedUser) => {
    const targetRoute = ROLE_MAP[authenticatedUser?.role]?.homeRoute || '/dashboard';
    navigate(targetRoute, { replace: true });
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    const trimmedUser = username.trim();

    if (!trimmedUser || !password) {
      setFormError(`Isi ${accountLabel} dan kata sandi terlebih dahulu.`);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const authenticated = await login(trimmedUser, password, role);
      toast.success(`Selamat datang, ${authenticated?.name || trimmedUser}`);
      navigateAfterAuth(authenticated);
    } catch (err) {
      const message = extractApiError(
        err,
        'Periksa kembali peran akun dan kredensial yang kamu masukkan.'
      );
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemoLogin = async () => {
    if (isBusy) return;
    const roleLabel = ROLE_MAP[role].label;
    setSubmittingDemo(true);
    setFormError(null);
    try {
      const demoActor = actors.find((actor) => actor.role === role);
      const authenticated = await quickSwitchRole(role, demoActor?.id);
      toast.success(`Masuk sebagai ${roleLabel}`);
      navigateAfterAuth(authenticated);
    } catch (err) {
      const message = extractApiError(err, `Gagal masuk cepat sebagai ${roleLabel}.`);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmittingDemo(false);
    }
  };

  return (
    <AuthCard>
      {registeredNim && (
        <p role="status" className="mb-4 rounded-md bg-semantic-success-bg p-3 text-sm text-semantic-success">
          Akun berhasil dibuat. Masuk dengan NIM dan kata sandi Anda.
        </p>
      )}
      {formError && (
        <p role="alert" className="mb-4 rounded-md bg-semantic-danger-bg p-3 text-sm text-semantic-danger">
          {formError}
        </p>
      )}
      <form onSubmit={handleSubmit} aria-label="Masuk" className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="login-role" className="block text-[13px] font-label font-medium">
            Peran akun
          </label>
          <select
            id="login-role"
            name="role"
            value={role}
            onChange={(event) => {
              setRole(event.target.value);
              setFormError(null);
            }}
            disabled={isBusy}
            className="w-full h-10 rounded-md border border-hairline bg-surface px-3 text-sm focus:outline-none focus:border-utm"
          >
            {ROLES.map((item) => (
              <option key={item.key} value={item.key}>{item.label}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="login-username" className="block text-[13px] font-label font-medium">
            {accountLabel}
          </label>
          <input
            id="login-username"
            name="username"
            inputMode={accountLabel === 'Nama Pengguna' ? 'text' : 'numeric'}
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            disabled={isBusy}
            className="w-full h-10 rounded-md border border-hairline px-3 text-sm focus:outline-none focus:border-utm"
          />
        </div>
        <PasswordField
          id="login-password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          disabled={isBusy}
        />
        <button
          type="submit"
          disabled={isBusy}
          className="w-full h-10 rounded-md bg-utm px-4 text-sm font-label font-medium text-white hover:bg-utm-hover disabled:opacity-60"
        >
          {submitting ? 'Memasukkan akun…' : 'Masuk'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Belum punya akun?{' '}
        <Link to="/register" className="font-semibold text-utm hover:underline">Daftar akun</Link>
      </p>
      <div className="mt-5 border-t border-hairline pt-3 text-center">
        <button
          type="button"
          onClick={handleQuickDemoLogin}
          disabled={isBusy}
          className="min-h-10 rounded-md px-3 text-sm font-medium text-utm hover:bg-utm-soft disabled:opacity-60"
        >
          {submittingDemo ? 'Membuka demo…' : 'Masuk Cepat Demo'}
        </button>
      </div>
    </AuthCard>
  );
}

export default LoginPage;
