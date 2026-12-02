import { ExamPanel } from '../../components/common/ExamPanel';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  ArrowRight,
  Award,
  CalendarClock,
  CheckCircle2,
  Cpu,
  FileCheck2,
  FileText,
  MapPin,
  RotateCcw,
  ShieldAlert,
  UserCheck,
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
    case 'LULUS':
    case 'COMPLETED':
      return { variant: 'valid', label: status === 'COMPLETED' ? 'Revisi Selesai' : 'Lulus' };
    case 'REVISI':
      return { variant: 'waiting', label: 'Lulus dengan Revisi' };
    case 'MENGULANG':
      return { variant: 'rejected', label: 'Mengulang' };
    case 'SCHEDULED':
      return { variant: 'info', label: 'Terjadwal Otomatis' };
    default:
      return { variant: 'neutral', label: status || 'Belum Terdaftar' };
  }
}

function getDecisionLabel(keputusan) {
  if (keputusan === 'lulus') return { variant: 'valid', label: 'Lulus Tanpa Revisi' };
  if (keputusan === 'revisi') return { variant: 'waiting', label: 'Lulus dengan Revisi' };
  if (keputusan === 'mengulang') return { variant: 'rejected', label: 'Mengulang Ujian' };
  return { variant: 'info', label: 'Menunggu Penilaian Penguji' };
}

function ScheduleSummaryCard({ session, title }) {
  if (!session) return null;
  const sessionBadge = getSessionStatusBadge(session.status);

  return (
    <div className="p-4 rounded-md bg-canvas space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
          <h3 className="text-sm font-heading font-semibold text-ink">
            {title} (Percobaan #{session.attemptNo})
          </h3>
        </div>
        <StatusBadge variant={sessionBadge.variant} label={sessionBadge.label} />
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
        <div>
          <dt className="text-subtle">Tanggal Ujian</dt>
          <dd className="font-mono tabular-nums font-semibold text-ink mt-0.5">
            {session.tanggal}
          </dd>
        </div>
        <div>
          <dt className="text-subtle">Slot Waktu</dt>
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

      {session.naskahName && (
        <div className="pt-2 border-t border-hairline flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="flex items-center gap-1.5 text-muted min-w-0">
            <FileText className="w-3.5 h-3.5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span className="truncate">Naskah Terdaftar: {session.naskahName}</span>
          </span>
          {session.naskahUrl && (
            <a
              href={session.naskahUrl}
              target="_blank"
              rel="noreferrer"
              className="text-utm font-label font-medium hover:underline shrink-0"
            >
              Lihat Naskah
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
    isActiveStage && (!latestSempro || latestSempro.status === 'MENGULANG');
  const needsRevisionUpload =
    isActiveStage && latestSempro?.status === 'REVISI';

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
        res?.message || 'Seminar Proposal berhasil dijadwalkan otomatis bebas bentrok.'
      );
    } catch (err) {
      const message = extractApiError(err, 'Gagal mendaftarkan Seminar Proposal.');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUploadRevisi = async (event) => {
    event.preventDefault();
    if (!revisiFile) {
      setRevErrorMsg('Pilih berkas PDF revisi paperless Sempro terlebih dahulu.');
      return;
    }

    setUploadingRev(true);
    setRevErrorMsg(null);
    try {
      const res = await ujianApi.uploadSemproRevisi(activeCase.id, revisiFile);
      await refreshCases(activeCase.id);
      setRevisiFile(null);
      toast.success(
        res?.message || 'Revisi paperless Sempro diunggah untuk validasi paralel AND3.'
      );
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
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
          <span>
            Pendaftaran Seminar Proposal (Tahap 5) terbuka setelah draf Bab 1-3 divalidasi pada Gate AND2.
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
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-success-bg border border-semantic-success/30 text-xs text-semantic-success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Seminar Proposal telah dinyatakan selesai/lulus. Mahasiswa dapat melanjutkan Bimbingan Bab 4-5.
            </span>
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

      {/* Registration Card */}
      <section
        aria-label="Pendaftaran Seminar Proposal"
        className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div>
            <h2 className="text-base font-heading font-semibold text-ink">
              Tahap 5: Pendaftaran & Penjadwalan Otomatis Seminar Proposal
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Mengunggah proposal memicu Service Task auto-scheduler untuk memilih ruang, tanggal, dan slot penguji bebas bentrok.
            </p>
          </div>
          <StatusBadge
            variant={
              isCompletedStage
                ? 'valid'
                : latestSempro?.status === 'MENGULANG'
                  ? 'rejected'
                  : latestSempro
                    ? 'info'
                    : 'neutral'
            }
            label={
              isCompletedStage
                ? 'Sempro Lulus'
                : latestSempro?.status === 'MENGULANG'
                  ? 'Perlu Daftar Ulang'
                  : latestSempro
                    ? 'Sesi Terdaftar'
                    : 'Belum Terdaftar'
            }
          />
        </div>

        {latestSempro?.status === 'MENGULANG' && isActiveStage && (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger space-y-1"
          >
            <div className="flex items-center gap-2 font-label font-semibold text-sm">
              <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Hasil Sempro Sebelumnya: Mengulang (Nilai {latestSempro.nilaiSempro ?? '-'})</span>
            </div>
            {latestSempro.catatanRevisi && (
              <p>Catatan Penguji: {latestSempro.catatanRevisi}</p>
            )}
            <p>
              Silakan unggah naskah proposal perbaikan untuk mendapatkan jadwal otomatis baru pada percobaan berikutnya.
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
              >
                <CalendarClock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Menjadwalkan Otomatis...'
                    : latestSempro?.status === 'MENGULANG'
                      ? 'Daftar Ulang & Jadwalkan Slot Baru'
                      : 'Daftar Sempro & Jadwalkan Otomatis'}
                </span>
              </button>
            </div>
          </form>
        )}

        {latestSempro && (
          <div className="space-y-4">
            <ScheduleSummaryCard
              session={latestSempro}
              title="Jadwal Seminar Proposal Otomatis"
            />

            {/* Examiner Decision Box */}
            <div className="p-4 rounded-md bg-canvas border border-hairline space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-label font-semibold text-muted uppercase tracking-wide">
                  Keputusan Dosen Penguji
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
                  Penguji belum memasukkan berita acara dan keputusan Seminar Proposal.
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Paperless Revision & AND3 Gate */}
      {needsRevisionUpload && (
        <section
          aria-label="Revisi Paperless Sempro dan Gate AND3"
          className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div>
              <h3 className="text-base font-heading font-semibold text-ink">
                Revisi Paperless Sempro & Validasi Paralel AND3
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Tanpa cetak dokumen fisik. Unggah PDF revisi untuk divalidasi oleh Dosen Penguji dan Pembimbing.
              </p>
            </div>
            <StatusBadge
              variant={latestSempro.revisiFileName ? 'waiting' : 'neutral'}
              label={
                latestSempro.revisiFileName
                  ? 'Menunggu Validasi AND3'
                  : 'Menunggu Unggah Revisi'
              }
            />
          </div>

          {latestSempro.revisiCatatanTolak && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning"
            >
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Catatan Penolakan Revisi: <strong>{latestSempro.revisiCatatanTolak}</strong>
              </span>
            </div>
          )}

          {revErrorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{revErrorMsg}</span>
            </div>
          )}

          <ExamPanel members={latestSempro.majelis} approvals={latestSempro.revisiDisetujui} advisorId={activeCase.dosenWali?.id} />

          <form onSubmit={handleUploadRevisi} className="space-y-4">
            <FileUploadDropzone
              id="sempro-revisi-pdf"
              file={revisiFile}
              existingFileName={latestSempro.revisiFileName}
              existingFileUrl={latestSempro.revisiFileUrl}
              onFileSelect={setRevisiFile}
              disabled={uploadingRev}
              label="Unggah Naskah Revisi Paperless Sempro (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploadingRev}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {uploadingRev ? 'Mengunggah Revisi...' : 'Kirim Revisi Paperless Sempro'}
                </span>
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

  const ext = activeCase.external || {};
  const perpusOk = Boolean(ext.bebasPerpus);
  const plagiasiPct = ext.plagiasiPct ?? 0;
  const plagiasiOk = plagiasiPct <= 20;
  const precheckFailed = !perpusOk || !plagiasiOk;

  const sidangSessions = useMemo(
    () => (activeCase.ujianSessions || []).filter((s) => s.jenis === 'SIDANG'),
    [activeCase.ujianSessions]
  );
  const latestSidang = sidangSessions[sidangSessions.length - 1] || null;
  const canRegister =
    isActiveStage && (!latestSidang || latestSidang.status === 'MENGULANG');
  const needsRevisionUpload =
    isActiveStage && latestSidang?.status === 'REVISI';

  const [sidangFile, setSidangFile] = useState(null);
  const [revisiFile, setRevisiFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingRev, setUploadingRev] = useState(false);
  const [sidangError, setSidangError] = useState(null);
  const [blockedReasons, setBlockedReasons] = useState([]);
  const [revErrorMsg, setRevErrorMsg] = useState(null);

  useEffect(() => {
    setSidangFile(null);
    setRevisiFile(null);
    setSidangError(null);
    setBlockedReasons([]);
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
    setBlockedReasons([]);
    try {
      const res = await ujianApi.registerSidang(activeCase.id, sidangFile);
      await refreshCases(activeCase.id);
      setSidangFile(null);
      toast.success(
        res?.message ||
          'Sidang Skripsi lolos prasyarat dan dijadwalkan otomatis bebas bentrok.'
      );
    } catch (err) {
      const reasons = err?.response?.data?.reasons || [];
      const message = extractApiError(
        err,
        'Pendaftaran Sidang Skripsi ditolak oleh gerbang validasi otomatis.'
      );
      setBlockedReasons(Array.isArray(reasons) ? reasons : []);
      setSidangError(message);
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

  const handleUploadSidangRevisi = async (event) => {
    event.preventDefault();
    if (!revisiFile) {
      setRevErrorMsg('Pilih berkas PDF revisi paperless Sidang terlebih dahulu.');
      return;
    }

    setUploadingRev(true);
    setRevErrorMsg(null);
    try {
      const res = await ujianApi.uploadSidangRevisi(activeCase.id, revisiFile);
      await refreshCases(activeCase.id);
      setRevisiFile(null);
      toast.success(
        res?.message || 'Revisi paperless Sidang diunggah untuk validasi empat pihak (AND5).'
      );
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
  const showBlockedAlert =
    Boolean(sidangError) ||
    blockedReasons.length > 0 ||
    (isActiveStage &&
      (activeCase.stageStatus === 'GATEWAY_BLOCKED' || (precheckFailed && !latestSidang)));

  return (
    <div className="space-y-5">
      {isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
          <span>
            Pendaftaran Sidang Skripsi (Tahap 7) terbuka setelah penelitian Bab 4-5 divalidasi pada Gate AND4.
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
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-success-bg border border-semantic-success/30 text-xs text-semantic-success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Sidang Skripsi telah selesai dan draft nilai PP7 tercatat. Lanjutkan ke Tahap 8 untuk menerbitkan QR pengesahan dan nilai final.
            </span>
          </div>
          <Link
            to="/mahasiswa/revisi-akhir"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            <span>Buka Revisi & QR Akhir</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Pre-Check Preview Panel */}
      <section
        aria-label="Pratinjau Prasyarat Sidang Otomatis"
        className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-heading font-semibold text-ink">
              Pratinjau Prasyarat API Sidang (Bebas Perpus & Plagiasi &lt;= 20%)
            </h2>
          </div>
          <StatusBadge
            variant={precheckFailed ? 'rejected' : 'valid'}
            label={precheckFailed ? 'Prasyarat Terblokir' : 'Prasyarat Terpenuhi'}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-label text-muted">Status Perpustakaan UTM</p>
              <p className="text-base font-heading font-semibold text-ink mt-0.5">
                {perpusOk ? 'Bebas Tanggungan' : 'Ada Tunggakan'}
              </p>
            </div>
            <StatusBadge
              variant={perpusOk ? 'valid' : 'rejected'}
              label={perpusOk ? 'Memenuhi' : 'Terblokir'}
            />
          </div>

          <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-label text-muted">
                Cek Plagiasi Naskah (Maks. 20%)
              </p>
              <p
                className={`text-base font-heading font-semibold font-mono tabular-nums mt-0.5 ${
                  plagiasiOk ? 'text-semantic-success' : 'text-semantic-danger'
                }`}
              >
                {plagiasiPct}%
              </p>
            </div>
            <StatusBadge
              variant={plagiasiOk ? 'valid' : 'rejected'}
              label={plagiasiOk ? 'Lolos (<= 20%)' : 'Melebihi 20%'}
            />
          </div>
        </div>

        {showBlockedAlert && (
          <div
            role="alert"
            className="p-4 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-semantic-danger space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <div className="space-y-1 text-xs">
                <p className="font-label font-semibold text-sm">
                  Pendaftaran Sidang Ditolak oleh Gate Kontrol Prasyarat
                </p>
                <p>
                  {sidangError ||
                    'Status bebas perpustakaan atau skor plagiasi (> 20%) belum memenuhi ketentuan pendaftaran Sidang Skripsi.'}
                </p>
                {blockedReasons.length > 0 && (
                  <ul className="list-disc pl-4 space-y-0.5">
                    {blockedReasons.map((reason, idx) => (
                      <li key={idx}>{reason}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <div className="pl-6">
              <Link
                to="/sistem/simulator"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white text-xs font-label font-medium hover:bg-utm-hover"
              >
                <Cpu className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Ubah / Perbaiki di Simulator API (/sistem/simulator)</span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* Sidang Registration & Schedule */}
      <section
        aria-label="Pendaftaran dan Jadwal Sidang Skripsi"
        className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div>
            <h3 className="text-base font-heading font-semibold text-ink">
              Pendaftaran & Jadwal Otomatis Sidang Skripsi
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Unggah naskah akhir Sidang (PDF). Sistem menjadwalkan ruang dan penguji bebas bentrok bila prasyarat terpenuhi.
            </p>
          </div>
          <StatusBadge
            variant={
              isCompletedStage
                ? 'valid'
                : latestSidang?.status === 'MENGULANG'
                  ? 'rejected'
                  : latestSidang
                    ? 'info'
                    : 'neutral'
            }
            label={
              isCompletedStage
                ? 'Sidang Lulus'
                : latestSidang?.status === 'MENGULANG'
                  ? 'Perlu Daftar Ulang'
                  : latestSidang
                    ? 'Terjadwal'
                    : 'Belum Terdaftar'
            }
          />
        </div>

        {latestSidang?.status === 'MENGULANG' && isActiveStage && (
          <div
            role="alert"
            className="p-3.5 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger space-y-1"
          >
            <div className="flex items-center gap-2 font-label font-semibold text-sm">
              <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Hasil Sidang Sebelumnya: Mengulang</span>
            </div>
            {latestSidang.catatanRevisi && (
              <p>Catatan Penguji: {latestSidang.catatanRevisi}</p>
            )}
            <p>
              Unggah ulang naskah akhir Sidang di bawah ini untuk menjadwalkan otomatis slot Sidang baru.
            </p>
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
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
              >
                <CalendarClock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {submitting
                    ? 'Memeriksa Gate & Menjadwalkan...'
                    : latestSidang?.status === 'MENGULANG'
                      ? 'Daftar Ulang Sidang & Jadwalkan Baru'
                      : 'Daftar Sidang & Jadwalkan Otomatis'}
                </span>
              </button>
            </div>
          </form>
        )}

        {latestSidang && (
          <div className="space-y-4">
            <ScheduleSummaryCard
              session={latestSidang}
              title="Jadwal Sidang Skripsi Otomatis"
            />

            <div className="p-4 rounded-md bg-canvas border border-hairline space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-label font-semibold text-muted uppercase tracking-wide">
                  Berita Acara & Draft Nilai PP7
                </span>
                <StatusBadge variant={decisionBadge.variant} label={decisionBadge.label} />
              </div>

              {latestSidang.catatanRevisi && (
                <p className="text-xs text-muted">
                  Catatan Berita Acara:{' '}
                  <strong className="text-ink">{latestSidang.catatanRevisi}</strong>
                </p>
              )}

              {hasDraftGrades ? (
                <div className="overflow-x-auto border border-hairline rounded-md bg-surface">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-elevated border-b border-hairline font-label font-semibold text-muted">
                        <th scope="col" className="px-3.5 py-2">Penilai (Kontrol PP7)</th>
                        <th scope="col" className="px-3.5 py-2">Nama Pejabat</th>
                        <th scope="col" className="px-3.5 py-2 text-right">Draft Nilai</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                      <tr>
                        <td className="px-3.5 py-2 font-medium text-ink">Dosen Wali</td>
                        <td className="px-3.5 py-2 text-muted">{activeCase.dosenWali?.name || '-'}</td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                          {latestSidang.draftNilaiWali ?? '-'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-medium text-ink">Dospem Pendamping</td>
                        <td className="px-3.5 py-2 text-muted">{activeCase.dospemLain?.name || '-'}</td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                          {latestSidang.draftNilaiDospem ?? '-'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3.5 py-2 font-medium text-ink">Dosen Penguji</td>
                        <td className="px-3.5 py-2 text-muted"><ExamPanel members={latestSidang.majelis} approvals={latestSidang.revisiDisetujui} /></td>
                        <td className="px-3.5 py-2 text-right font-mono tabular-nums font-semibold text-ink">
                          {latestSidang.draftNilaiPenguji ?? '-'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-muted flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Draft nilai wajib (PP7) akan tampil setelah Penguji menutup Berita Acara Sidang.
                  </span>
                </p>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Paperless Revision & AND5 3-Way Gate */}
      {needsRevisionUpload && (
        <section
          aria-label="Revisi Paperless Sidang dan Gate AND5"
          className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
            <div>
              <h3 className="text-base font-heading font-semibold text-ink">
                Revisi Paperless Sidang & Validasi Empat Pihak (AND5)
              </h3>
              <p className="text-xs text-muted mt-0.5">
                Unggah PDF revisi Sidang tanpa cetak fisik. Keempat penilai memvalidasi secara paralel.
              </p>
            </div>
            <StatusBadge
              variant={latestSidang.revisiFileName ? 'waiting' : 'neutral'}
              label={
                latestSidang.revisiFileName
                  ? 'Menunggu Gate AND5'
                  : 'Menunggu Unggah Revisi'
              }
            />
          </div>

          {latestSidang.revisiCatatanTolak && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning"
            >
              <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>
                Catatan Penolakan Revisi: <strong>{latestSidang.revisiCatatanTolak}</strong>
              </span>
            </div>
          )}

          {revErrorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{revErrorMsg}</span>
            </div>
          )}

          <ExamPanel members={latestSidang.majelis} approvals={latestSidang.revisiDisetujui} advisorId={activeCase.dosenWali?.id} />

          <form onSubmit={handleUploadSidangRevisi} className="space-y-4">
            <FileUploadDropzone
              id="sidang-revisi-pdf"
              file={revisiFile}
              existingFileName={latestSidang.revisiFileName}
              existingFileUrl={latestSidang.revisiFileUrl}
              onFileSelect={setRevisiFile}
              disabled={uploadingRev}
              label="Unggah Naskah Revisi Paperless Sidang (PDF)"
            />
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={uploadingRev}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
              >
                <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {uploadingRev ? 'Mengunggah Revisi...' : 'Kirim Revisi Paperless Sidang'}
                </span>
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}

export function UjianDaftar() {
  const { user, activeCase, loading, refreshCases, quickSwitchRole } = useAuth();

  const defaultTab = (activeCase?.stageNumber ?? 1) >= 7 ? 'SIDANG' : 'SEMPRO';
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    setActiveTab((activeCase?.stageNumber ?? 1) >= 7 ? 'SIDANG' : 'SEMPRO');
  }, [activeCase?.id, activeCase?.stageNumber]);

  return (
    <AppShell
      title="Pendaftaran Ujian & Revisi Paperless"
      subtitle="Tahap 5 (Seminar Proposal & AND3) serta Tahap 7 (Sidang Skripsi, Kontrol Plagiasi <= 20%, Draft Nilai PP7 & AND5)."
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
                Anda masuk sebagai <strong>{user?.role}</strong>. Untuk menilai ujian atau memvalidasi revisi, gunakan ruang kerja Penguji atau Dosen.
              </span>
              <div className="flex items-center gap-2">
                {user?.role === 'penguji' && (
                  <Link
                    to="/penguji/berita-acara"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Berita Acara Penguji
                  </Link>
                )}
                {['dosen_wali', 'dospem_lain'].includes(user?.role) && (
                  <Link
                    to="/dosen/revisi"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Validasi Revisi Dosen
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

          <Tabs.Root value={activeTab} onValueChange={setActiveTab} className="space-y-4">
            <Tabs.List
              aria-label="Pilih Tahap Ujian"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-lg bg-elevated border border-hairline"
            >
              <Tabs.Trigger
                value="SEMPRO"
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
              >
                <span>Tahap 5: Seminar Proposal (AND3)</span>
                <StatusBadge
                  variant={
                    (activeCase.stageNumber ?? 1) > 5
                      ? 'valid'
                      : activeCase.currentStage === 'SEMPRO'
                        ? 'info'
                        : 'neutral'
                  }
                  label={
                    (activeCase.stageNumber ?? 1) > 5
                      ? 'Selesai'
                      : activeCase.currentStage === 'SEMPRO'
                        ? 'Aktif'
                        : 'Terkunci'
                  }
                />
              </Tabs.Trigger>
              <Tabs.Trigger
                value="SIDANG"
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
              >
                <span>Tahap 7: Sidang Skripsi (PP7 & AND5)</span>
                <StatusBadge
                  variant={
                    (activeCase.stageNumber ?? 1) > 7
                      ? 'valid'
                      : activeCase.currentStage === 'SIDANG'
                        ? 'info'
                        : 'neutral'
                  }
                  label={
                    (activeCase.stageNumber ?? 1) > 7
                      ? 'Selesai'
                      : activeCase.currentStage === 'SIDANG'
                        ? 'Aktif'
                        : 'Terkunci'
                  }
                />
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
