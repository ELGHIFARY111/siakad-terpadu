import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  GitFork,
  RotateCcw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SLACountdown } from '../../components/common/SLACountdown';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

function getApprovalBadge(value, submitted) {
  if (value === true) return { variant: 'valid', label: 'Disetujui' };
  if (value === false) return { variant: 'rejected', label: 'Ditolak / Revisi' };
  if (submitted) return { variant: 'waiting', label: 'Menunggu Persetujuan' };
  return { variant: 'neutral', label: 'Belum Diajukan' };
}

export function FormTerpadu() {
  const { user, lecturers, activeCase, loading, refreshCases, quickSwitchRole } = useAuth();

  const coAdvisors = useMemo(() => {
    const filtered = (lecturers || []).filter((item) => item.role === 'dospem_lain');
    if (filtered.length > 0) return filtered;
    if ((lecturers || []).length > 0) return lecturers;
    return activeCase?.dospemLain ? [activeCase.dospemLain] : [];
  }, [lecturers, activeCase]);

  const [judul, setJudul] = useState('');
  const [abstrak, setAbstrak] = useState('');
  const [posisiWali, setPosisiWali] = useState('Dospem 1');
  const [dospemLainId, setDospemLainId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!activeCase) return;
    setJudul(activeCase.judul || '');
    setAbstrak(activeCase.abstrak || '');
    setPosisiWali(activeCase.posisiWali || 'Dospem 1');
    const resolvedId = activeCase.dospemLain?.id || coAdvisors[0]?.id || '';
    setDospemLainId(resolvedId ? String(resolvedId) : '');
    setFormError(null);
  }, [
    activeCase?.id,
    activeCase?.judul,
    activeCase?.abstrak,
    activeCase?.posisiWali,
    activeCase?.dospemLain?.id,
    coAdvisors,
  ]);

  const stageNum = activeCase?.stageNumber ?? 1;
  const isBeforeStage = stageNum < 3;
  const isActiveStage = activeCase?.currentStage === 'FORM_APPROVAL';
  const isCompletedStage = stageNum >= 4;

  const formApproval = activeCase?.formApproval || {};
  const isRework =
    isActiveStage &&
    (activeCase?.stageStatus === 'REWORK_REQUIRED' ||
      Boolean(formApproval.catatanTolak));

  const selectedCoAdvisor = useMemo(() => {
    return (
      coAdvisors.find((d) => String(d.id) === String(dospemLainId)) ||
      activeCase?.dospemLain ||
      null
    );
  }, [coAdvisors, dospemLainId, activeCase]);

  const usedQuota =
    selectedCoAdvisor?.kuotaTerpakai ?? selectedCoAdvisor?.kuota_terpakai ?? 0;
  const maxQuota =
    selectedCoAdvisor?.kuotaMaks ?? selectedCoAdvisor?.kuota_maks ?? 10;
  const quotaAvailable =
    activeCase?.kuotaOk !== false && usedQuota < maxQuota;

  const similarityPct = activeCase?.similarityPct ?? 0;
  const similaritySafe = similarityPct < 25;

  const waliBadge = getApprovalBadge(
    formApproval.waliApproved,
    formApproval.submitted
  );
  const dospemBadge = getApprovalBadge(
    formApproval.dospemApproved,
    formApproval.submitted
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!activeCase) return;

    if (!judul.trim() || !abstrak.trim()) {
      setFormError('Judul skripsi dan abstrak singkat wajib diisi.');
      return;
    }
    if (!dospemLainId) {
      setFormError('Pilih Dosen Pembimbing pasangan terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const res = await skripsiApi.submitFormTerpadu(activeCase.id, {
        judul: judul.trim(),
        abstrak: abstrak.trim(),
        posisi_dosen_wali: posisiWali === 'Dospem 2' ? 'DP2' : 'DP1',
        dospemLainId: Number(dospemLainId),
      });
      await refreshCases(activeCase.id);
      toast.success(
        res?.message ||
          '1 Form Terpadu dikirim. Gateway paralel AND1 & timer SLA 72 jam aktif.'
      );
    } catch (err) {
      const message = extractApiError(
        err,
        'Pengajuan 1 Form Terpadu ditolak oleh validasi otomatis.'
      );
      setFormError(message);
      try {
        await refreshCases(activeCase.id);
      } catch {
        // Ignore secondary refresh error
      }
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="1 Form Terpadu & Parallel Gateway AND1"
      subtitle="Tahap 3 (Prinsip Simplify & Parallelize): Penyatuan usulan judul, abstrak, dan pasangan pembimbing dengan pengecekan kemiripan < 25% serta SLA paralel 3x24 jam."
    >
      {loading && !activeCase ? (
        <div className="space-y-4">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={5} />
        </div>
      ) : !activeCase ? (
        <div className="bg-surface border border-hairline rounded-lg p-6 text-center space-y-2">
          <p className="text-sm font-heading font-semibold text-ink">
            Belum ada berkas mahasiswa aktif
          </p>
          <p className="text-xs text-muted">
            Pilih mahasiswa melalui pemilih kasus di bilah atas.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {user?.role !== 'mahasiswa' && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
              <span>
                Anda masuk sebagai <strong>{user?.role}</strong>. Untuk menyetujui pengajuan mahasiswa sebagai dosen, buka halaman Persetujuan Form (AND1).
              </span>
              <div className="flex items-center gap-2">
                {['dosen_wali', 'dospem_lain'].includes(user?.role) && (
                  <Link
                    to="/dosen/approval"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Persetujuan Dosen
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => quickSwitchRole('mahasiswa', activeCase.mahasiswaId)}
                  className="px-2.5 py-1 rounded-sm border border-utm text-utm bg-surface font-label font-medium hover:bg-utm-soft"
                >
                  Masuk sebagai Mahasiswa
                </button>
              </div>
            </div>
          )}

          {isBeforeStage && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
              <span>
                Tahap 3 terkunci. Selesaikan Tahap 1 (Inisiasi) dan Tahap 2 (Validasi API SIAKAD & Perpustakaan) terlebih dahulu.
              </span>
              <Link
                to="/mahasiswa/inisiasi"
                className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
              >
                Kembali ke Tahap 1 & 2
              </Link>
            </div>
          )}

          {/* AND1 Parallel Gateway Status Matrix */}
          <section
            aria-labelledby="and1-matrix-heading"
            className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <GitFork className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 id="and1-matrix-heading" className="text-base font-heading font-semibold text-ink">
                  Matriks Gate Paralel (AND1) & Kontrol Otomatis
                </h2>
              </div>
              <StatusBadge
                variant={
                  isCompletedStage
                    ? 'valid'
                    : isRework
                      ? 'rejected'
                      : formApproval.submitted
                        ? 'waiting'
                        : 'neutral'
                }
                label={
                  isCompletedStage
                    ? 'AND1 Terpenuhi'
                    : isRework
                      ? 'Loop Perbaikan (Rework)'
                      : formApproval.submitted
                        ? 'Menunggu AND1 Join'
                        : 'Siap Diajukan'
                }
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {/* Track 1: Dosen Wali */}
              <div className="p-3.5 rounded-md bg-canvas border border-hairline space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-label text-muted">
                      Jalur Paralel 1: Dosen Wali ({activeCase.posisiWali})
                    </p>
                    <p className="text-sm font-heading font-semibold text-ink truncate">
                      {activeCase.dosenWali?.name || '-'}
                    </p>
                  </div>
                  <StatusBadge variant={waliBadge.variant} label={waliBadge.label} />
                </div>
                <div className="pt-1 border-t border-hairline flex items-center justify-between gap-2">
                  <span className="text-xs text-subtle">Timer SLA Persetujuan (3x24 Jam)</span>
                  {formApproval.waliApproved === true ? (
                    <StatusBadge variant="valid" label="Tercapai" />
                  ) : (
                    <SLACountdown
                      deadlineIso={formApproval.submitted ? formApproval.slaDeadline : null}
                      label="SLA Wali"
                      compact
                    />
                  )}
                </div>
              </div>

              {/* Track 2: Dospem Lain */}
              <div className="p-3.5 rounded-md bg-canvas border border-hairline space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-label text-muted">
                      Jalur Paralel 2: Dospem Pendamping
                    </p>
                    <p className="text-sm font-heading font-semibold text-ink truncate">
                      {selectedCoAdvisor?.name || '-'}
                    </p>
                  </div>
                  <StatusBadge variant={dospemBadge.variant} label={dospemBadge.label} />
                </div>
                <div className="pt-1 border-t border-hairline flex items-center justify-between gap-2">
                  <span className="text-xs text-subtle">Timer SLA Persetujuan (3x24 Jam)</span>
                  {formApproval.dospemApproved === true ? (
                    <StatusBadge variant="valid" label="Tercapai" />
                  ) : (
                    <SLACountdown
                      deadlineIso={formApproval.submitted ? formApproval.slaDeadline : null}
                      label="SLA Dospem"
                      compact
                    />
                  )}
                </div>
              </div>

              {/* Automated Title Similarity */}
              <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-label text-muted">
                    Kemiripan Judul Otomatis (Batas &lt; 25%)
                  </p>
                  <p
                    className={`text-lg font-heading font-semibold font-mono tabular-nums mt-0.5 ${
                      formApproval.submitted || similarityPct > 0
                        ? similaritySafe
                          ? 'text-semantic-success'
                          : 'text-semantic-danger'
                        : 'text-ink'
                    }`}
                  >
                    {similarityPct}%
                  </p>
                </div>
                <StatusBadge
                  variant={
                    !formApproval.submitted && similarityPct === 0
                      ? 'neutral'
                      : similaritySafe
                        ? 'valid'
                        : 'rejected'
                  }
                  label={
                    !formApproval.submitted && similarityPct === 0
                      ? 'Dicek Saat Kirim'
                      : similaritySafe
                        ? 'Aman (< 25%)'
                        : 'Peringatan (>= 25%)'
                  }
                />
              </div>

              {/* Automated Quota Check */}
              <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-label text-muted">
                    Cek Kuota Dospem Pendamping
                  </p>
                  <p className="text-lg font-heading font-semibold font-mono tabular-nums text-ink mt-0.5">
                    {usedQuota}/{maxQuota} Mahasiswa
                  </p>
                </div>
                <StatusBadge
                  variant={quotaAvailable ? 'valid' : 'rejected'}
                  label={quotaAvailable ? 'Kuota Tersedia' : 'Kuota Penuh'}
                />
              </div>
            </div>
          </section>

          {/* Rework Notice Banner */}
          {isRework && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-semantic-warning space-y-1.5"
            >
              <div className="flex items-center gap-2 font-label font-semibold text-sm">
                <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Pengajuan Dikembalikan untuk Perbaikan (Rework Loop)</span>
              </div>
              <p className="text-xs leading-relaxed">
                Catatan Penolakan: <strong>{formApproval.catatanTolak || 'Mohon perbaiki judul atau abstrak usulan.'}</strong>
              </p>
              <p className="text-xs">
                Silakan perbarui judul, abstrak, atau pasangan pembimbing pada formulir di bawah lalu kirim ulang.
              </p>
            </div>
          )}

          {/* Form Terpadu Section */}
          <section
            aria-labelledby="form-terpadu-heading"
            className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 id="form-terpadu-heading" className="text-base font-heading font-semibold text-ink">
                  Formulir Pengajuan Terpadu
                </h2>
              </div>
              <span className="text-xs text-muted">
                1 kali kirim untuk 2 persetujuan paralel
              </span>
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {isCompletedStage ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md bg-semantic-success-bg border border-semantic-success/30 text-xs text-semantic-success">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      1 Form Terpadu telah disetujui paralel oleh Dosen Wali dan Dospem Pendamping.
                    </span>
                  </div>
                  <Link
                    to="/mahasiswa/bimbingan"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    <span>Lanjut ke Bimbingan Bab 1-5</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>

                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-label text-muted">Judul Skripsi Disetujui</dt>
                    <dd className="font-semibold text-ink mt-0.5">{activeCase.judul}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-label text-muted">Abstrak Singkat</dt>
                    <dd className="text-muted leading-relaxed mt-0.5">{activeCase.abstrak}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="form-judul"
                    className="block text-[13px] font-label font-medium text-ink"
                  >
                    Usulan Judul Skripsi
                  </label>
                  <input
                    id="form-judul"
                    type="text"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    disabled={!isActiveStage || submitting}
                    placeholder="Contoh: Implementasi Arsitektur Otomasi Workflow Tugas Akhir Berbasis BPMN 2.0"
                    className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm disabled:bg-elevated"
                  />
                  <p className="text-xs text-muted">
                    Sistem memblokir otomatis jika tingkat kemiripan judul mencapai &gt;= 25% terhadap arsip repositori.
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="form-abstrak"
                    className="block text-[13px] font-label font-medium text-ink"
                  >
                    Abstrak Singkat & Rumusan Masalah
                  </label>
                  <textarea
                    id="form-abstrak"
                    rows={4}
                    value={abstrak}
                    onChange={(e) => setAbstrak(e.target.value)}
                    disabled={!isActiveStage || submitting}
                    placeholder="Jelaskan latar belakang masalah, metode yang diusulkan, dan luaran penelitian..."
                    className="w-full p-3 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm disabled:bg-elevated"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="form-posisi-wali"
                      className="block text-[13px] font-label font-medium text-ink"
                    >
                      Posisi Dosen Wali
                    </label>
                    <select
                      id="form-posisi-wali"
                      value={posisiWali}
                      onChange={(e) => setPosisiWali(e.target.value)}
                      disabled={!isActiveStage || submitting}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm disabled:bg-elevated"
                    >
                      <option value="Dospem 1">Jadikan DP 1 ({activeCase.dosenWali?.name})</option>
                      <option value="Dospem 2">Jadikan DP 2 ({activeCase.dosenWali?.name})</option>
                    </select>
                    <p className="text-xs text-muted">
                      DP 1 terpilih ({(posisiWali === 'Dospem 1'
                        ? activeCase.dosenWali?.name
                        : coAdvisors.find((item) => String(item.id) === String(dospemLainId))?.name) || 'belum dipilih'})
                      {' '}akan menjadi Ketua Penguji Sempro dan Sidang.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="form-dospem-lain"
                      className="block text-[13px] font-label font-medium text-ink"
                    >
                      Pasangan pembimbing ({posisiWali === 'Dospem 1' ? 'DP 2' : 'DP 1'})
                    </label>
                    <select
                      id="form-dospem-lain"
                      value={dospemLainId}
                      onChange={(e) => setDospemLainId(e.target.value)}
                      disabled={!isActiveStage || submitting}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm disabled:bg-elevated"
                    >
                      <option value="">Pilih pasangan pembimbing</option>
                      {coAdvisors.map((dosen) => {
                        const used = dosen.kuotaTerpakai ?? dosen.kuota_terpakai ?? 0;
                        const max = dosen.kuotaMaks ?? dosen.kuota_maks ?? 10;
                        return (
                          <option key={dosen.id} value={String(dosen.id)}>
                            {dosen.name} ({used}/{max})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                {isActiveStage && formApproval.submitted && activeCase.stageStatus === 'WAITING_GATEWAY' && (
                  <div className="flex items-start gap-2 p-3 rounded-md bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
                    <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      Formulir sedang menunggu persetujuan paralel AND1. Mengirim ulang formulir akan memperbarui usulan dan memulai ulang timer SLA 72 jam.
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-hairline">
                  <button
                    type="submit"
                    disabled={!isActiveStage || submitting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {submitting
                        ? 'Memvalidasi & Mengirim...'
                        : isRework || formApproval.submitted
                          ? 'Kirim Ulang 1 Form Terpadu'
                          : 'Ajukan 1 Form Terpadu'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

export default FormTerpadu;
