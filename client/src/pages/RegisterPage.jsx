import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, extractApiError } from '../api/client';
import { PasswordField } from '../components/common/PasswordField';
import { AuthCard } from '../components/layout/AuthCard';

export function RegisterPage() {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setFormError('');
    setSaving(true);
    try {
      const { user } = await authApi.register({
        name: fields.get('name').trim(),
        nim: fields.get('nim').trim(),
        password: fields.get('password'),
      });
      navigate('/login', { replace: true, state: { registeredNim: user.nim } });
    } catch (error) {
      setFormError(extractApiError(error, 'Pendaftaran gagal. Silakan coba lagi.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AuthCard>
      <h2 className="mb-4 text-center font-heading text-base font-semibold">Daftar Akun Mahasiswa</h2>
      {formError && (
        <p role="alert" className="mb-4 rounded-md bg-semantic-danger-bg p-3 text-sm text-semantic-danger">
          {formError}
        </p>
      )}
      <form onSubmit={handleSubmit} aria-label="Daftar akun mahasiswa">
        <fieldset disabled={saving} className="m-0 min-w-0 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="register-name" className="block text-[13px] font-label font-medium">
              Nama lengkap
            </label>
            <input
              id="register-name"
              name="name"
              autoComplete="name"
              minLength={2}
              maxLength={120}
              required
              className="w-full h-10 rounded-md border border-hairline px-3 text-sm focus:outline-none focus:border-utm"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="register-nim" className="block text-[13px] font-label font-medium">
              NIM
            </label>
            <input
              id="register-nim"
              name="nim"
              autoComplete="username"
              inputMode="numeric"
              pattern="[0-9]{12}"
              title="12 angka"
              aria-describedby="register-nim-hint"
              required
              className="w-full h-10 rounded-md border border-hairline px-3 text-sm focus:outline-none focus:border-utm"
            />
            <p id="register-nim-hint" className="text-xs text-muted">12 angka</p>
          </div>
          <div className="space-y-1.5">
            <PasswordField
              id="register-password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              aria-describedby="register-password-hint"
              required
            />
            <p id="register-password-hint" className="text-xs text-muted">Minimal 8 karakter</p>
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-md bg-utm px-4 text-sm font-label font-medium text-white hover:bg-utm-hover disabled:opacity-60"
          >
            {saving ? 'Mendaftarkan akun…' : 'Daftar'}
          </button>
        </fieldset>
      </form>
      <p className="mt-5 text-center text-sm text-muted">
        Sudah punya akun?{' '}
        <Link to="/login" className="font-semibold text-utm hover:underline">Masuk</Link>
      </p>
    </AuthCard>
  );
}
