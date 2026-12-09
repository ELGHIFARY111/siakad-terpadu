import { ExamPanel } from '../../components/common/ExamPanel';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, ujianApi } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileUploadDropzone } from '../../components/common/FileUploadDropzone';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

function getSessionStatusBadge(status) {
  switch (status) {
    case 'PENDING_ACC':
      return { variant: 'waiting', label: 'Menunggu ACC Pembimbing' };
    case 'REJECTED_ACC':
      return { variant: 'rejected', label: 'Perlu Perbaikan Pengajuan' };
    case 'READY_TO_SCHEDULE':
      return { variant: 'info', label: 'Menunggu Jadwal Prodi' };
    case 'SCHEDULED':
      return { variant: 'info', label: 'Terjadwal' };
    case 'LULUS':
    case 'COMPLETED':
      return { variant: 'valid', label: status === 'COMPLETED' ? 'Revisi Selesai' : 'Lulus' };
    case 'REVISI':
      return { variant: 'waiting', label: 'Lulus dengan Revisi' };
    case 'MENGULANG':
      return { variant: 'rejected', label: 'Mengulang' };
    default:
      return { variant: 'neutral', label: status || 'Belum Terdaftar' };
  }
}

function getDecisionLabel(keputusan) {
  if (keputusan === 'lulus') return { variant: 'valid', label: 'Lulus Tanpa Revisi' };
  if (keputusan === 'revisi') return { variant: 'waiting', label: 'Lulus dengan Revisi' };
  if (keputusan === 'mengulang') return { variant: 'rejected', label: 'Mengulang Ujian' };
  return { variant: 'info', label: 'Menunggu Penilaian' };
}

function accLabel(val) {
  if (val === true) return { variant: 'valid', label: 'Sudah ACC' };
  if (val === false) return { variant: 'rejected', label: 'Ditolak' };
  return { variant: 'waiting', label: 'Menunggu ACC' };
}

function SessionStatusCard({ session, title }) {
  if (!session) return null;
  const sessionBadge = getSessionStatusBadge(session.status);
  const hasSchedule = Boolean(session.tanggal && session.ruang);

  return (
    <div className="p-4 rounded-md bg-canvas space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-sm font-heading font-semibold text-ink">
            {title} (Sesi #{session.attemptNo})
          </h3>
        </div>
        <StatusBadge variant={sessionBadge.variant} label={sessionBadge.label} />
      </div>

      {session.jenis === 'SEMPRO' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
            <span className="text-muted">ACC Dospem 1</span>
            <StatusBadge {...accLabel(session.accDp1)} />
          </div>
          <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
            <span className="text-muted">ACC Dospem 2</span>
            <StatusBadge {...accLabel(session.accDp2)} />
          </div>
          <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
            <span className="text-muted">ACC Koorprodi</span>
            <StatusBadge {...accLabel(session.accProdi)} />
          </div>
        </div>
      )}

      {session.status === 'PENDING_ACC' && (
        <div className="flex items-center gap-2 p-3 rounded-sm bg-semantic-warning-bg text-xs text-semantic-warning">
          <Clock className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Pengajuan telah dikirim. Penjadwalan ruang dilakukan Prodi setelah Dospem 1, Dospem 2, dan Koordinator Prodi memberikan ACC.
          </span>
        </div>
      )}

      {session.status === 'READY_TO_SCHEDULE' && (
        <div className="flex items-center gap-2 p-3 rounded-sm bg-semantic-info-bg text-xs text-semantic-info">
          <Clock className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Berkas masuk antrean Prodi. Ruangan, jam, dan penguji akan ditetapkan Prodi setelah data pendaftar terkumpul.
          </span>
        </div>
      )}

      {hasSchedule && (
        <>
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <dt className="text-subtle">Tanggal</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink mt-0.5">
                {session.tanggal}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Waktu</dt>
              <dd className="font-mono tabular-nums font-semibold text-ink mt-0.5">
                {session.jamSlot}
              </dd>
            </div>
            <div>
              <dt className="text-subtle">Ruang</dt>
              <dd className="font-semibold text-ink mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{session.ruang}</span>
              </dd>
            </div>
          </dl>
          <ExamPanel members={session.majelis} />
        </>
      )}

      {session.naskahName && (
        <div className="pt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 text-muted min-w-0">
            <FileText className="w-3.5 h-3.5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">Naskah: {session.naskahName}</span>
          </span>
          {session.naskahUrl && (
            <a
              href={session.naskahUrl}
              target="_blank"
              rel="noreferrer"
              className="text-utm font-label font-medium hover:underline shrink-0"
            >
              Lihat PDF
            </a>
          )}
        </div>
      )}
    </div>
  );
}

function SemproPanel({ activeCase, refreshCases }) {
  const stageNum = activeCase.stageNumber ?? 1;
  const isLocked = stageNum < 5;
  const isActiveStage = activeCase.currentStage === 'SEMPRO';
  const isCompletedStage = stageNum > 5;

  const semproSessions = useMemo(
    () => (activeCase.ujianSessions || []).filter((s) => s.jenis === 'SEMPRO'),
    [activeCase.ujianSessions]
  );
  const latestSempro = semproSessions[semproSessions.length - 1] || null;
  const canRegister =
    isActiveStage &&
    (!latestSempro ||
      latestSempro.status === 'MENGULANG' ||
      latestSempro.status === 'REJECTED_ACC');
  const needsRevisionUpload = isActiveStage && latestSempro?.status === 'REVISI';

  const [semproFile, setSemproFile] = useState(null);
  const [revisiFile, setRevisiFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingRev, setUploadingRev] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [revErrorMsg, setRevErrorMsg] = useState(null);

  useEffect(() => {
    setSemproFile(null);
    setRevisiFile(null);
    setErrorMsg(null);
    setRevErrorMsg(null);
  }, [activeCase.id, latestSempro?.id, latestSempro?.status]);

  const handleRegister = async (event) => {
    event.preventDefault();
    if (!semproFile) {
      setErrorMsg('Unggah naskah proposal Sempro (PDF) terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await ujianApi.registerSempro(activeCase.id, semproFile);
      await refreshCases(activeCase.id);
      setSemproFile(null);
      toast.success(
        res?.message || 'Pengajuan Sempro dikirim dan menunggu ACC pembimbing.'
      );
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengajukan Seminar Proposal.');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadRevisi = async (event) => {
    event.preventDefault();
    if (!revisiFile) {
      setRevErrorMsg('Pilih berkas PDF revisi Sempro terlebih dahulu.');
      return;
    }

    setUploadingRev(true);
    setRevErrorMsg(null);
    try {
      const res = await ujianApi.uploadSemproRevisi(activeCase.id, revisiFile);
      await refreshCases(activeCase.id);
      setRevisiFile(null);
      toast.success(res?.message || 'Revisi Sempro berhasil diunggah.');
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengunggah revisi Sempro.');
      setRevErrorMsg(message);
      toast.error(message);
    } finally {
      setUploadingRev(false);
    }
  };

  const decisionBadge = getDecisionLabel(latestSempro?.hasilKeputusan);

  return (
    <div className="space-y-5">
      {isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning">
          <span>
            Pengajuan Seminar Proposal terbuka setelah draf Bab 1-3 divalidasi pembimbing.
          </span>
          <Link
            to="/mahasiswa/bimbingan"
            className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            Buka Bimbingan Bab 1-3
          </Link>
        </div>
      )}

      {isCompletedStage && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Seminar Proposal selesai. Lanjutkan Bimbingan Bab 4-5.</span>
          </div>
          <Link
            to="/mahasiswa/bimbingan"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            <span>Buka Bimbingan Bab 4-5</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}

      <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div>
            <h2 className="text-base font-heading font-semibold text-ink">
              Pengajuan Seminar Proposal
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Unggah proposal untuk mendapatkan ACC pembimbing sebelum dijadwalkan ruang oleh Prodi.
            </p>
          </div>
          <StatusBadge
            variant={
              isCompletedStage
                ? 'valid'
                : getSessionStatusBadge(latestSempro?.status).variant
            }
            label={
              isCompletedStage
                ? 'Sempro Selesai'
                : getSessionStatusBadge(latestSempro?.status).label
            }
          />
        </div>

        {latestSempro?.status === 'REJECTED_ACC' && isActiveStage && (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger space-y-1"
          >
            <div className="flex items-center gap-2 font-label font-semibold text-sm">
              <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Pengajuan Sempro Dikembalikan Pembimbing</span>
            </div>
            {latestSempro.accCatatan && <p>Catatan: {latestSempro.accCatatan}</p>}
            <p>Unggah kembali proposal yang sudah diperbaiki untuk diajukan ulang.</p>
          </div>
        )}

        {latestSempro?.status === 'MENGULANG' && isActiveStage && (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger space-y-1"
          >
            <div className="flex items-center gap-2 font-label font-semibold text-sm">
              <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Hasil Sempro Sebelumnya: Mengulang (Nilai {latestSempro.nilaiSempro ?? '-'})</span>
            </div>
            {latestSempro.catatanRevisi && <p>Catatan: {latestSempro.catatanRevisi}</p>}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {canRegister && (
          <form onSubmit={handleRegister} className="space-y-4">
            <FileUploadDropzone
              id="sempro-proposal-pdf"
              file={semproFile}
              onFileSelect={setSemproFile}
              disabled={submitting}
              label="Unggah Naskah Proposal Sempro (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Mengirim Pengajuan...'
                    : latestSempro?.status === 'REJECTED_ACC' || latestSempro?.status === 'MENGULANG'
                      ? 'Ajukan Ulang Sempro'
                      : 'Ajukan Sempro (Minta ACC)'}
                </span>
              </button>
            </div>
          </form>
        )}

        {latestSempro && (
          <div className="space-y-4">
            <SessionStatusCard session={latestSempro} title="Status Pengajuan & Jadwal Sempro" />

            {latestSempro.status !== 'PENDING_ACC' &&
              latestSempro.status !== 'REJECTED_ACC' &&
              latestSempro.status !== 'READY_TO_SCHEDULE' && (
                <div className="p-4 rounded-md bg-canvas border border-hairline space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-label font-semibold text-muted uppercase tracking-wide">
                      Keputusan Ujian
                    </span>
                    <StatusBadge variant={decisionBadge.variant} label={decisionBadge.label} />
                  </div>
                  {latestSempro.hasilKeputusan ? (
                    <div className="flex flex-wrap items-baseline gap-4 text-sm">
                      <span>
                        Nilai Sempro:{' '}
                        <strong className="font-mono tabular-nums text-ink">
                          {latestSempro.nilaiSempro ?? '-'}
                        </strong>
                      </span>
                      {latestSempro.catatanRevisi && (
                        <span className="text-xs text-muted">
                          Catatan: <strong className="text-ink">{latestSempro.catatanRevisi}</strong>
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-muted">
                      Menunggu berita acara dan keputusan setelah pelaksanaan Sempro.
                    </p>
                  )}
                </div>
              )}
          </div>
        )}
      </section>

      {needsRevisionUpload && (
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div>
              <h3 className="text-base font-heading font-semibold text-ink">
                Unggah Revisi Seminar Proposal
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Unggah naskah revisi PDF untuk diperiksa pembimbing dan penguji.
              </p>
            </div>
            <StatusBadge
              variant={latestSempro.revisiFileName ? 'waiting' : 'neutral'}
              label={
                latestSempro.revisiFileName ? 'Menunggu Validasi Revisi' : 'Belum Unggah Revisi'
              }
            />
          </div>

          {latestSempro.revisiCatatanTolak && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning"
            >
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Catatan Penolakan: <strong>{latestSempro.revisiCatatanTolak}</strong></span>
            </div>
          )}

          {revErrorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{revErrorMsg}</span>
            </div>
          )}

          <ExamPanel
            members={latestSempro.majelis}
            approvals={latestSempro.revisiDisetujui}
            advisorId={activeCase.dosenWali?.id}
          />

          <form onSubmit={handleUploadRevisi} className="space-y-4">
            <FileUploadDropzone
              id="sempro-revisi-pdf"
              file={revisiFile}
              existingFileName={latestSempro.revisiFileName}
              existingFileUrl={latestSempro.revisiFileUrl}
              onFileSelect={setRevisiFile}
              disabled={uploadingRev}
              label="Berkas Revisi Sempro (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploadingRev}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadingRev ? 'Mengunggah...' : 'Kirim Revisi Sempro'}</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

function SidangPanel({ activeCase, refreshCases }) {
  const stageNum = activeCase.stageNumber ?? 1;
  const isLocked = stageNum < 7;
  const isActiveStage = activeCase.currentStage === 'SIDANG';
  const isCompletedStage = stageNum > 7;

  const sidangSessions = useMemo(
    () => (activeCase.ujianSessions || []).filter((s) => s.jenis === 'SIDANG'),
    [activeCase.ujianSessions]
  );
  const latestSidang = sidangSessions[sidangSessions.length - 1] || null;
  const canRegister =
    isActiveStage && (!latestSidang || latestSidang.status === 'MENGULANG');
  const needsRevisionUpload = isActiveStage && latestSidang?.status === 'REVISI';

  const [sidangFile, setSidangFile] = useState(null);
  const [revisiFile, setRevisiFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingRev, setUploadingRev] = useState(false);
  const [sidangError, setSidangError] = useState(null);
  const [revErrorMsg, setRevErrorMsg] = useState(null);

  useEffect(() => {
    setSidangFile(null);
    setRevisiFile(null);
    setSidangError(null);
    setRevErrorMsg(null);
  }, [activeCase.id, latestSidang?.id, latestSidang?.status]);

  const handleRegisterSidang = async (event) => {
    event.preventDefault();
    if (!sidangFile) {
      setSidangError('Unggah naskah akhir Sidang Skripsi (PDF) terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setSidangError(null);
    try {
      const res = await ujianApi.registerSidang(activeCase.id, sidangFile);
      await refreshCases(activeCase.id);
      setSidangFile(null);
      toast.success(
        res?.message || 'Pendaftaran Sidang Skripsi dikirim ke antrean penjadwalan Prodi.'
      );
    } catch (err) {
      const message = extractApiError(err, 'Gagal mendaftarkan Sidang Skripsi.');
      setSidangError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadSidangRevisi = async (event) => {
    event.preventDefault();
    if (!revisiFile) {
      setRevErrorMsg('Pilih berkas PDF revisi Sidang terlebih dahulu.');
      return;
    }

    setUploadingRev(true);
    setRevErrorMsg(null);
    try {
      const res = await ujianApi.uploadSidangRevisi(activeCase.id, revisiFile);
      await refreshCases(activeCase.id);
      setRevisiFile(null);
      toast.success(res?.message || 'Revisi Sidang berhasil diunggah.');
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengunggah revisi Sidang.');
      setRevErrorMsg(message);
      toast.error(message);
    } finally {
      setUploadingRev(false);
    }
  };

  const hasDraftGrades =
    latestSidang &&
    (latestSidang.draftNilaiWali !== null ||
      latestSidang.draftNilaiDospem !== null ||
      latestSidang.draftNilaiPenguji !== null);
  const decisionBadge = getDecisionLabel(latestSidang?.hasilKeputusan);

  return (
    <div className="space-y-5">
      {isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning">
          <span>
            Pendaftaran Sidang Skripsi terbuka setelah Bimbingan Bab 4-5 divalidasi pembimbing.
          </span>
          <Link
            to="/mahasiswa/bimbingan"
            className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            Buka Bimbingan Bab 4-5
          </Link>
        </div>
      )}

      {isCompletedStage && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Sidang Skripsi selesai. Lanjutkan ke unggah dokumen final & nilai akhir.</span>
          </div>
          <Link
            to="/mahasiswa/revisi-akhir"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            <span>Buka Dokumen Final</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}

      <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div>
            <h2 className="text-base font-heading font-semibold text-ink">
              Pendaftaran Sidang Skripsi
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Unggah naskah akhir Sidang. Prodi menjadwalkan ruang & penguji setelah data pendaftar terkumpul.
            </p>
          </div>
          <StatusBadge
            variant={
              isCompletedStage
                ? 'valid'
                : getSessionStatusBadge(latestSidang?.status).variant
            }
            label={
              isCompletedStage
                ? 'Sidang Selesai'
                : getSessionStatusBadge(latestSidang?.status).label
            }
          />
        </div>

        {latestSidang?.status === 'MENGULANG' && isActiveStage && (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger space-y-1"
          >
            <div className="flex items-center gap-2 font-label font-semibold text-sm">
              <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Hasil Sidang Sebelumnya: Mengulang</span>
            </div>
            {latestSidang.catatanRevisi && <p>Catatan: {latestSidang.catatanRevisi}</p>}
          </div>
        )}

        {sidangError && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{sidangError}</span>
          </div>
        )}

        {canRegister && (
          <form onSubmit={handleRegisterSidang} className="space-y-4">
            <FileUploadDropzone
              id="sidang-manuscript-pdf"
              file={sidangFile}
              onFileSelect={setSidangFile}
              disabled={submitting}
              label="Unggah Naskah Akhir Sidang Skripsi (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors disabled:opacity-60"
              >
                <CalendarClock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Mendaftarkan...'
                    : latestSidang?.status === 'MENGULANG'
                      ? 'Daftar Ulang Sidang'
                      : 'Daftar Sidang Skripsi'}
                </span>
              </button>
            </div>
          </form>
        )}

        {latestSidang && (
          <div className="space-y-4">
            <SessionStatusCard session={latestSidang} title="Status Pendaftaran & Jadwal Sidang" />

            {latestSidang.status !== 'READY_TO_SCHEDULE' && (
              <div className="p-4 rounded-md bg-canvas border border-hairline space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-label font-semibold text-muted uppercase tracking-wide">
                    Berita Acara & Nilai
                  </span>
                  <StatusBadge variant={decisionBadge.variant} label={decisionBadge.label} />
                </div>

                {latestSidang.catatanRevisi && (
                  <p className="text-xs text-muted">
                    Catatan: <strong className="text-ink">{latestSidang.catatanRevisi}</strong>
                  </p>
                )}

                {hasDraftGrades && (
                  <div className="overflow-x-auto border border-hairline rounded-md bg-surface">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-elevated border-b border-hairline font-label font-semibold text-muted">
                          <th scope="col" className="px-3.5 py-2">Penilai</th>
                          <th scope="col" className="px-3.5 py-2 text-right">Nilai</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-hairline">
                        <tr>
                          <td className="px-3.5 py-2 text-ink">Dosen Wali ({activeCase.dosenWali?.name || '-'})</td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                            {latestSidang.draftNilaiWali ?? '-'}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2 text-ink">Dospem Pendamping ({activeCase.dospemLain?.name || '-'})</td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                            {latestSidang.draftNilaiDospem ?? '-'}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2 text-ink">Penguji Utama ({latestSidang.majelis?.penguji_utama?.name || '-'})</td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                            {latestSidang.draftNilai?.penguji_utama ?? latestSidang.draftNilaiPenguji ?? '-'}
                          </td>
                        </tr>
                        <tr>
                          <td className="px-3.5 py-2 text-ink">Penguji Anggota ({latestSidang.majelis?.penguji_anggota?.name || '-'})</td>
                          <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                            {latestSidang.draftNilai?.penguji_anggota ?? '-'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {needsRevisionUpload && (
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div>
              <h3 className="text-base font-heading font-semibold text-ink">
                Unggah Revisi Sidang Skripsi
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Unggah berkas revisi PDF untuk diperiksa majelis penguji.
              </p>
            </div>
            <StatusBadge
              variant={latestSidang.revisiFileName ? 'waiting' : 'neutral'}
              label={
                latestSidang.revisiFileName ? 'Menunggu Validasi Revisi' : 'Belum Unggah Revisi'
              }
            />
          </div>

          {latestSidang.revisiCatatanTolak && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning"
            >
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Catatan Penolakan: <strong>{latestSidang.revisiCatatanTolak}</strong></span>
            </div>
          )}

          {revErrorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{revErrorMsg}</span>
            </div>
          )}

          <ExamPanel
            members={latestSidang.majelis}
            approvals={latestSidang.revisiDisetujui}
            advisorId={activeCase.dosenWali?.id}
          />

          <form onSubmit={handleUploadSidangRevisi} className="space-y-4">
            <FileUploadDropzone
              id="sidang-revisi-pdf"
              file={revisiFile}
              existingFileName={latestSidang.revisiFileName}
              existingFileUrl={latestSidang.revisiFileUrl}
              onFileSelect={setRevisiFile}
              disabled={uploadingRev}
              label="Berkas Revisi Sidang (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploadingRev}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadingRev ? 'Mengunggah...' : 'Kirim Revisi Sidang'}</span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

export function UjianDaftar() {
  const { user, activeCase, loading, refreshCases } = useAuth();
  const defaultTab = (activeCase?.stageNumber ?? 1) >= 7 ? 'SIDANG' : 'SEMPRO';
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    setActiveTab((activeCase?.stageNumber ?? 1) >= 7 ? 'SIDANG' : 'SEMPRO');
  }, [activeCase?.id, activeCase?.stageNumber]);

  return (
    <AppShell
      title="Seminar Proposal & Sidang Skripsi"
      subtitle="Ajukan Sempro untuk ACC pembimbing atau daftar Sidang, lalu pantau jadwal ruang yang ditetapkan Prodi."
    >
      {loading && !activeCase ? (
        <SkeletonCard lines={6} />
      ) : !activeCase ? (
        <div className="bg-surface border border-hairline rounded-lg p-6 text-center space-y-2">
          <p className="text-sm font-heading font-semibold text-ink">
            Belum ada berkas mahasiswa aktif
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {user?.role !== 'mahasiswa' && (
            <div className="px-4 py-3 rounded-lg bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
              Anda sedang masuk sebagai <strong>{user?.role}</strong>.
            </div>
          )}

          <Tabs.Root value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <Tabs.List
              aria-label="Pilih Tahap Ujian"
              className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-elevated border border-hairline"
            >
              <Tabs.Trigger
                value="SEMPRO"
                className="px-4 py-2 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors"
              >
                Seminar Proposal
              </Tabs.Trigger>
              <Tabs.Trigger
                value="SIDANG"
                className="px-4 py-2 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors"
              >
                Sidang Skripsi
              </Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="SEMPRO">
              <SemproPanel activeCase={activeCase} refreshCases={refreshCases} />
            </Tabs.Content>
            <Tabs.Content value="SIDANG">
              <SidangPanel activeCase={activeCase} refreshCases={refreshCases} />
            </Tabs.Content>
          </Tabs.Root>
        </div>
      )}
    </AppShell>
  );
}

export default UjianDaftar;
