import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  RotateCcw,
  Send,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileUploadDropzone } from '../../components/common/FileUploadDropzone';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

function getApprovalBadge(value, submitted) {
  if (value === true) return { variant: 'valid', label: 'Disetujui' };
  if (value === false) return { variant: 'rejected', label: 'Perlu Perbaikan' };
  if (submitted) return { variant: 'waiting', label: 'Menunggu ACC' };
  return { variant: 'neutral', label: 'Belum Diajukan' };
}

export function PengajuanSkripsi() {
  const { user, lecturers, activeCase, loading, refreshCases } = useAuth();

  const coAdvisors = useMemo(() => {
    const filtered = (lecturers || []).filter((item) => item.role === 'dospem_lain');
    if (filtered.length > 0) return filtered;
    if ((lecturers || []).length > 0) return lecturers;
    return activeCase?.dospemLain ? [activeCase.dospemLain] : [];
  }, [lecturers, activeCase]);

  const [jalur, setJalur] = useState('Skripsi Reguler');
  const [posisiWali, setPosisiWali] = useState('Dospem 1');
  const [dospemLainId, setDospemLainId] = useState('');
  const [judul, setJudul] = useState('');
  const [abstrak, setAbstrak] = useState('');
  const [mbkmFile, setMbkmFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState(null);

  useEffect(() => {
    if (!activeCase) return;
    setJalur(activeCase.jalur === 'MBKM Riset' ? 'MBKM Riset' : 'Skripsi Reguler');
    setPosisiWali(activeCase.posisiWali || 'Dospem 1');
    const resolvedId = activeCase.dospemLain?.id || coAdvisors[0]?.id || '';
    setDospemLainId(resolvedId ? String(resolvedId) : '');
    setJudul(activeCase.judul || activeCase.topik || '');
    setAbstrak(activeCase.abstrak || '');
    setMbkmFile(null);
    setFormError(null);
  }, [
    activeCase?.id,
    activeCase?.jalur,
    activeCase?.posisiWali,
    activeCase?.dospemLain?.id,
    activeCase?.judul,
    activeCase?.topik,
    activeCase?.abstrak,
    coAdvisors,
  ]);

  const stageNum = activeCase?.stageNumber ?? 1;
  const isCompleted = stageNum >= 4;
  const isWaitingMbkmProdi =
    activeCase?.currentStage === 'INITIATION' &&
    activeCase?.jalur === 'MBKM Riset' &&
    activeCase?.mbkm?.rubrikAutoOk &&
    !activeCase?.mbkm?.prodiApproved;
  const isFormPhase = activeCase?.currentStage === 'FORM_APPROVAL';
  const formApproval = activeCase?.formApproval || {};
  const isRework =
    isFormPhase &&
    (activeCase?.stageStatus === 'REWORK_REQUIRED' || Boolean(formApproval.catatanTolak));

  const waliBadge = getApprovalBadge(formApproval.waliApproved, formApproval.submitted);
  const dospemBadge = getApprovalBadge(formApproval.dospemApproved, formApproval.submitted);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!activeCase) return;

    const cleanJudul = judul.trim();
    const cleanAbstrak = abstrak.trim();
    if (!cleanJudul || !cleanAbstrak) {
      setFormError('Judul skripsi dan ringkasan abstrak wajib diisi.');
      return;
    }
    if (!dospemLainId) {
      setFormError('Pilih dosen pembimbing pendamping terlebih dahulu.');
      return;
    }
    if (
      activeCase.currentStage === 'INITIATION' &&
      jalur === 'MBKM Riset' &&
      !mbkmFile &&
      !activeCase.mbkm?.fileName
    ) {
      setFormError('Untuk jalur MBKM Riset, unggah berkas PDF laporan konversi terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const posisiCode = posisiWali === 'Dospem 2' ? 'DP2' : 'DP1';
      let res;
      if (activeCase.currentStage === 'INITIATION') {
        const payload = {
          jalur,
          posisi_dosen_wali: posisiCode,
          dospemLainId: Number(dospemLainId),
          topik: cleanJudul,
          judul: cleanJudul,
          abstrak: cleanAbstrak,
        };
        if (jalur === 'MBKM Riset' && mbkmFile) {
          payload.file = mbkmFile;
        }
        res = await skripsiApi.initiate(activeCase.id, payload);
      } else {
        res = await skripsiApi.submitFormTerpadu(activeCase.id, {
          judul: cleanJudul,
          abstrak: cleanAbstrak,
          posisi_dosen_wali: posisiCode,
          dospemLainId: Number(dospemLainId),
        });
      }

      await refreshCases(activeCase.id);
      setMbkmFile(null);
      toast.success(
        res?.message ||
          (jalur === 'MBKM Riset' && activeCase.currentStage === 'INITIATION'
            ? 'Pengajuan MBKM dikirim ke Prodi untuk pengesahan.'
            : 'Pengajuan skripsi dikirim untuk persetujuan pembimbing.')
      );
    } catch (err) {
      const msg = extractApiError(err, 'Gagal mengirim pengajuan skripsi.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell
      title="Pengajuan Skripsi"
      subtitle="Pilih jalur, pembimbing, dan ajukan judul skripsi langsung tanpa pengecekan SKS atau prasyarat manual."
    >
      {loading && !activeCase ? (
        <SkeletonCard lines={6} />
      ) : !activeCase ? (
        <div className="bg-surface border border-hairline rounded-lg p-6 text-center space-y-2">
          <p className="text-sm font-heading font-semibold text-ink">
            Belum ada berkas mahasiswa aktif
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-md bg-utm text-white text-xs font-label font-medium"
          >
            Kembali ke Ringkasan
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {user?.role !== 'mahasiswa' && (
            <div className="px-4 py-3 rounded-lg bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
              Anda sedang masuk sebagai <strong>{user?.role}</strong>. Halaman ini adalah formulir pengajuan mahasiswa.
            </div>
          )}

          {isWaitingMbkmProdi && (
            <div className="p-4 rounded-lg bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning">
              Laporan MBKM Riset ({activeCase.mbkm?.fileName}) sedang menunggu pengesahan 1-klik dari Koordinator Prodi.
            </div>
          )}

          {isRework && (
            <div
              role="alert"
              className="p-4 rounded-lg bg-semantic-warning-bg border border-amber-200 text-semantic-warning space-y-1"
            >
              <div className="flex items-center gap-2 font-label font-semibold text-sm">
                <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Pengajuan Perlu Perbaikan</span>
              </div>
              <p className="text-xs">
                Catatan pembimbing: <strong>{formApproval.catatanTolak || 'Mohon perbaiki judul atau abstrak.'}</strong>
              </p>
            </div>
          )}

          {(isFormPhase || isCompleted) && (
            <section
              aria-label="Status Persetujuan Pembimbing"
              className="bg-surface border border-hairline rounded-lg p-4 grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted">{activeCase.posisiWali || 'Dospem 1'}</p>
                  <p className="text-sm font-semibold text-ink truncate">
                    {activeCase.dosenWali?.name || '-'}
                  </p>
                </div>
                <StatusBadge variant={waliBadge.variant} label={waliBadge.label} />
              </div>

              <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-muted">
                    {activeCase.posisiWali === 'Dospem 2' ? 'Dospem 1' : 'Dospem 2'}
                  </p>
                  <p className="text-sm font-semibold text-ink truncate">
                    {activeCase.dospemLain?.name || '-'}
                  </p>
                </div>
                <StatusBadge variant={dospemBadge.variant} label={dospemBadge.label} />
              </div>
            </section>
          )}

          <section className="bg-surface border border-hairline rounded-lg p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-heading font-semibold text-ink">
                  Formulir Pengajuan Skripsi
                </h2>
              </div>
              <StatusBadge
                variant={isCompleted ? 'valid' : formApproval.submitted ? 'waiting' : 'info'}
                label={
                  isCompleted
                    ? 'Disetujui Pembimbing'
                    : formApproval.submitted
                      ? 'Menunggu Persetujuan'
                      : 'Siap Diajukan'
                }
              />
            </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{formError}</span>
              </div>
            )}

            {isCompleted ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Pengajuan judul telah disetujui kedua dosen pembimbing.</span>
                  </div>
                  <Link
                    to="/mahasiswa/bimbingan"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    <span>Lanjut ke Bimbingan</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>

                <dl className="space-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-label text-muted">Jalur</dt>
                    <dd className="font-medium text-ink mt-0.5">{activeCase.jalur}</dd>
                  </div>
                  <div>
                    <dt className="text-xs font-label text-muted">Judul Skripsi</dt>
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
                {activeCase.currentStage === 'INITIATION' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        value: 'Skripsi Reguler',
                        title: 'Skripsi Reguler',
                        desc: 'Langsung dikirim ke dosen pembimbing untuk persetujuan judul.',
                      },
                      {
                        value: 'MBKM Riset',
                        title: 'MBKM Riset',
                        desc: 'Lampirkan PDF laporan konversi MBKM untuk persetujuan Prodi.',
                      },
                    ].map((opt) => {
                      const active = jalur === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors ${
                            active ? 'bg-utm-soft/60 border-utm' : 'bg-canvas border-hairline hover:border-utm/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="jalur"
                            value={opt.value}
                            checked={active}
                            onChange={(e) => setJalur(e.target.value)}
                            disabled={submitting || isWaitingMbkmProdi}
                            className="mt-1 accent-[#0F3D6E]"
                          />
                          <div>
                            <span className="block text-sm font-heading font-semibold text-ink">
                              {opt.title}
                            </span>
                            <span className="block text-xs text-muted mt-0.5">{opt.desc}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                )}

                <div className="p-3 rounded-md bg-canvas flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-2 text-muted">
                    <UserCheck className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      Dosen Wali: <strong className="text-ink">{activeCase.dosenWali?.name || '-'}</strong>
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-muted">
                    NIP {activeCase.dosenWali?.nip || '-'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="pengajuan-posisi-wali" className="block text-[13px] font-label font-medium text-ink">
                      Posisi Dosen Wali
                    </label>
                    <select
                      id="pengajuan-posisi-wali"
                      value={posisiWali}
                      onChange={(e) => setPosisiWali(e.target.value)}
                      disabled={submitting || isWaitingMbkmProdi}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm"
                    >
                      <option value="Dospem 1">Jadikan Dospem 1 (Ketua Penguji)</option>
                      <option value="Dospem 2">Jadikan Dospem 2</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="pengajuan-dospem-lain" className="block text-[13px] font-label font-medium text-ink">
                      Dosen Pembimbing Pendamping
                    </label>
                    <select
                      id="pengajuan-dospem-lain"
                      value={dospemLainId}
                      onChange={(e) => setDospemLainId(e.target.value)}
                      disabled={submitting || isWaitingMbkmProdi}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm"
                    >
                      <option value="">Pilih Dosen Pembimbing</option>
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

                <div className="space-y-1.5">
                  <label htmlFor="pengajuan-judul" className="block text-[13px] font-label font-medium text-ink">
                    Judul Skripsi
                  </label>
                  <input
                    id="pengajuan-judul"
                    type="text"
                    value={judul}
                    onChange={(e) => setJudul(e.target.value)}
                    disabled={submitting || isWaitingMbkmProdi}
                    placeholder="Masukkan usulan judul skripsi..."
                    className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="pengajuan-abstrak" className="block text-[13px] font-label font-medium text-ink">
                    Ringkasan Latar Belakang & Metode
                  </label>
                  <textarea
                    id="pengajuan-abstrak"
                    rows={3}
                    value={abstrak}
                    onChange={(e) => setAbstrak(e.target.value)}
                    disabled={submitting || isWaitingMbkmProdi}
                    placeholder="Jelaskan singkat latar belakang masalah dan metode penelitian..."
                    className="w-full p-3 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm"
                  />
                </div>

                {activeCase.currentStage === 'INITIATION' && jalur === 'MBKM Riset' && (
                  <FileUploadDropzone
                    id="mbkm-report-pdf"
                    file={mbkmFile}
                    existingFileName={activeCase.mbkm?.fileName}
                    existingFileUrl={activeCase.mbkm?.fileUrl}
                    onFileSelect={setMbkmFile}
                    disabled={submitting || isWaitingMbkmProdi}
                    label="Laporan Konversi MBKM Riset (PDF)"
                  />
                )}

                <div className="flex justify-end pt-2 border-t border-hairline">
                  <button
                    type="submit"
                    disabled={submitting || isWaitingMbkmProdi}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors disabled:opacity-60"
                  >
                    <Send className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {submitting
                        ? 'Mengirim Pengajuan...'
                        : isRework || formApproval.submitted
                          ? 'Kirim Ulang Pengajuan'
                          : activeCase.currentStage === 'INITIATION' && jalur === 'MBKM Riset'
                            ? 'Ajukan MBKM & Judul'
                            : 'Ajukan Skripsi'}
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

export default PengajuanSkripsi;
