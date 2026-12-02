import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as Tabs from '@radix-ui/react-tabs';
import {
  AlertCircle,
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardPlus,
  FileUp,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import { bimbinganApi, extractApiError } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileUploadDropzone } from '../../components/common/FileUploadDropzone';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

function getTodayIso() {
  return new Date().toISOString().slice(0, 10);
}

function computeDaysDiff(startDate, endDate) {
  if (!startDate || !endDate) return null;
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T00:00:00Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  return Math.max(0, Math.round((endMs - startMs) / (1000 * 60 * 60 * 24)));
}

function TahapBimbinganWorkspace({
  tahap,
  activeCase,
  onSuccessRefresh,
}) {
  const isBab13 = tahap === 'BAB13';
  const stageNum = activeCase.stageNumber ?? 1;
  const requiredStageNum = isBab13 ? 4 : 6;
  const expectedStageKey = isBab13 ? 'BAB13_GUIDANCE' : 'BAB45_RESEARCH';
  const gatewayName = isBab13 ? 'AND2' : 'AND4';
  const stageTitle = isBab13 ? 'Bab 1-3 (Persiapan Sempro)' : 'Bab 4-5 (Penelitian & Hasil)';

  const tahapData = isBab13 ? activeCase.bab13 || {} : activeCase.bab45 || {};
  const isLocked = stageNum < requiredStageNum;
  const isActiveStage = activeCase.currentStage === expectedStageKey;
  const isCompletedStage = stageNum > requiredStageNum;

  const [draftFile, setDraftFile] = useState(null);
  const [uploadingDraft, setUploadingDraft] = useState(false);
  const [draftError, setDraftError] = useState(null);

  const [tanggalBimbingan, setTanggalBimbingan] = useState(getTodayIso);
  const [tanggalInput, setTanggalInput] = useState(getTodayIso);
  const [materi, setMateri] = useState('');
  const [savingLog, setSavingLog] = useState(false);
  const [logError, setLogError] = useState(null);

  useEffect(() => {
    setDraftFile(null);
    setDraftError(null);
    setLogError(null);
    setMateri('');
    const today = getTodayIso();
    setTanggalBimbingan(today);
    setTanggalInput(today);
  }, [activeCase.id, tahap]);

  const logs = useMemo(
    () => (activeCase.bimbinganLogs || []).filter((item) => item.tahap === tahap),
    [activeCase.bimbinganLogs, tahap]
  );

  const previewDelta = computeDaysDiff(tanggalBimbingan, tanggalInput);
  const hasDraft = Boolean(tahapData.draftName);
  const isRework =
    isActiveStage &&
    (activeCase.stageStatus === 'REWORK_REQUIRED' || Boolean(tahapData.revisiCatatan));

  const handleUploadDraft = async (event) => {
    event.preventDefault();
    if (!draftFile) {
      setDraftError(`Pilih berkas PDF draf ${stageTitle} terlebih dahulu.`);
      return;
    }

    setUploadingDraft(true);
    setDraftError(null);
    try {
      const res = await bimbinganApi.uploadDraft(activeCase.id, {
        tahap,
        file: draftFile,
      });
      await onSuccessRefresh(activeCase.id);
      setDraftFile(null);
      toast.success(
        res?.message || `Draf ${tahap} berhasil diunggah untuk validasi ${gatewayName}.`
      );
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengunggah draf bimbingan.');
      setDraftError(message);
      toast.error(message);
    } finally {
      setUploadingDraft(false);
    }
  };

  const handleAddLog = async (event) => {
    event.preventDefault();
    if (!tanggalBimbingan || !materi.trim()) {
      setLogError('Tanggal bimbingan dan materi pembahasan wajib diisi.');
      return;
    }

    setSavingLog(true);
    setLogError(null);
    try {
      const res = await bimbinganApi.addLog(activeCase.id, {
        tahap,
        tanggalBimbingan,
        tanggalInput: tanggalInput || getTodayIso(),
        materi: materi.trim(),
      });
      await onSuccessRefresh(activeCase.id);
      setMateri('');
      toast.success(res?.message || 'Log bimbingan digital berhasil dicatat.');
    } catch (err) {
      const message = extractApiError(err, 'Gagal menyimpan log bimbingan.');
      setLogError(message);
      toast.error(message);
    } finally {
      setSavingLog(false);
    }
  };

  return (
    <div className="space-y-5">
      {isLocked && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
          <span>
            {isBab13
              ? 'Bimbingan Bab 1-3 terbuka setelah Gate AND1 (1 Form Terpadu) disetujui.'
              : 'Bimbingan Bab 4-5 terbuka setelah dinyatakan lulus atau selesai revisi Seminar Proposal (Tahap 5).'}
          </span>
          <Link
            to={isBab13 ? '/mahasiswa/form-terpadu' : '/mahasiswa/ujian'}
            className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            {isBab13 ? 'Buka 1 Form Terpadu' : 'Buka Seminar Proposal'}
          </Link>
        </div>
      )}

      {isCompletedStage && (
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-success-bg border border-semantic-success/30 text-xs text-semantic-success">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>
              Validasi paralel {gatewayName} untuk {stageTitle} telah selesai disetujui kedua dosen pembimbing.
            </span>
          </div>
          <Link
            to="/mahasiswa/ujian"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
          >
            <span>{isBab13 ? 'Daftar Seminar Proposal' : 'Daftar Sidang Skripsi'}</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      )}

      {isRework && (
        <div
          role="alert"
          className="p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-semantic-warning space-y-1"
        >
          <div className="flex items-center gap-2 text-sm font-label font-semibold">
            <RotateCcw className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Revisi Draf Diperlukan ({gatewayName})</span>
          </div>
          <p className="text-xs leading-relaxed">
            Catatan Pembimbing:{' '}
            <strong>
              {tahapData.revisiCatatan || 'Perbaiki bagian draf sesuai arahan dosen pembimbing.'}
            </strong>
          </p>
          <p className="text-xs">
            Unggah ulang PDF draf perbaikan di bawah ini untuk memicu ulang One-Click Validation dosen.
          </p>
        </div>
      )}

      {/* Parallel One-Click Validation Status */}
      <section
        aria-label={`Status Validasi Paralel ${gatewayName}`}
        className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-base font-heading font-semibold text-ink">
              Status One-Click Validation ({gatewayName}) - {stageTitle}
            </h2>
          </div>
          <StatusBadge
            variant={
              isCompletedStage
                ? 'valid'
                : isRework
                  ? 'rejected'
                  : hasDraft
                    ? 'waiting'
                    : 'neutral'
            }
            label={
              isCompletedStage
                ? `${gatewayName} Lengkap`
                : isRework
                  ? 'Perlu Revisi Draf'
                  : hasDraft
                    ? 'Menunggu Validasi Dosen'
                    : 'Belum Unggah Draf'
            }
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-label text-muted">
                Dosen Wali ({activeCase.posisiWali})
              </p>
              <p className="text-sm font-semibold text-ink truncate">
                {activeCase.dosenWali?.name || '-'}
              </p>
            </div>
            <StatusBadge
              variant={
                tahapData.waliValid ? 'valid' : hasDraft ? 'waiting' : 'neutral'
              }
              label={
                tahapData.waliValid
                  ? 'Tervalidasi'
                  : hasDraft
                    ? 'Menunggu'
                    : 'Belum Ada Draf'
              }
            />
          </div>

          <div className="p-3.5 rounded-md bg-canvas border border-hairline flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-label text-muted">Dospem Pendamping</p>
              <p className="text-sm font-semibold text-ink truncate">
                {activeCase.dospemLain?.name || '-'}
              </p>
            </div>
            <StatusBadge
              variant={
                tahapData.dospemValid ? 'valid' : hasDraft ? 'waiting' : 'neutral'
              }
              label={
                tahapData.dospemValid
                  ? 'Tervalidasi'
                  : hasDraft
                    ? 'Menunggu'
                    : 'Belum Ada Draf'
              }
            />
          </div>
        </div>
      </section>

      {/* Draft Upload + Digital Log Form */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <section
          aria-label={`Unggah Draf ${stageTitle}`}
          className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
        >
          <div className="pb-3 border-b border-hairline">
            <h3 className="text-[15px] font-heading font-semibold text-ink flex items-center gap-2">
              <FileUp className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Unggah Draf Naskah {isBab13 ? 'Bab 1-3' : 'Bab 4-5'}</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Mengunggah draf membuka antrean One-Click Validation bagi kedua pembimbing.
            </p>
          </div>

          {draftError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{draftError}</span>
            </div>
          )}

          <form onSubmit={handleUploadDraft} className="space-y-4">
            <FileUploadDropzone
              id={`draft-upload-${tahap}`}
              file={draftFile}
              existingFileName={tahapData.draftName}
              existingFileUrl={tahapData.draftUrl}
              onFileSelect={setDraftFile}
              disabled={!isActiveStage || uploadingDraft}
              label={`Berkas Draf ${isBab13 ? 'Bab 1-3' : 'Bab 4-5'} (PDF)`}
            />

            <button
              type="submit"
              disabled={!isActiveStage || uploadingDraft}
              className="w-full h-10 px-4 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60"
            >
              <FileUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {uploadingDraft
                  ? 'Mengunggah Draf...'
                  : hasDraft
                    ? `Unggah Ulang Draf ${isBab13 ? 'Bab 1-3' : 'Bab 4-5'}`
                    : `Unggah Draf ${isBab13 ? 'Bab 1-3' : 'Bab 4-5'}`}
              </span>
            </button>
          </form>
        </section>

        {/* Digital Guidance Log Form */}
        <section
          aria-label={`Catat Log Bimbingan ${stageTitle}`}
          className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
        >
          <div className="pb-3 border-b border-hairline">
            <h3 className="text-[15px] font-heading font-semibold text-ink flex items-center gap-2">
              <ClipboardPlus className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Log Bimbingan Digital (Kontrol SLA &lt;= 3 Hari)</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              Selisih antara tanggal bimbingan dan tanggal input &lt;= 3 hari dicatat Tepat Waktu.
            </p>
          </div>

          {logError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{logError}</span>
            </div>
          )}

          <form onSubmit={handleAddLog} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor={`tgl-bimbingan-${tahap}`}
                  className="block text-xs font-label font-medium text-ink"
                >
                  Tanggal Bimbingan
                </label>
                <input
                  id={`tgl-bimbingan-${tahap}`}
                  type="date"
                  value={tanggalBimbingan}
                  onChange={(e) => setTanggalBimbingan(e.target.value)}
                  disabled={!isActiveStage || savingLog}
                  className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-utm disabled:bg-elevated"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`tgl-input-${tahap}`}
                  className="block text-xs font-label font-medium text-ink"
                >
                  Tanggal Input Sistem
                </label>
                <input
                  id={`tgl-input-${tahap}`}
                  type="date"
                  value={tanggalInput}
                  onChange={(e) => setTanggalInput(e.target.value)}
                  disabled={!isActiveStage || savingLog}
                  className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-mono text-ink focus:outline-none focus:border-utm disabled:bg-elevated"
                />
              </div>
            </div>

            {previewDelta !== null && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-sm bg-canvas border border-hairline text-xs">
                <span className="text-muted flex items-center gap-1.5">
                  <CalendarDays className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <span>Selisih hitung: <strong className="font-mono tabular-nums text-ink">{previewDelta} hari</strong></span>
                </span>
                <StatusBadge
                  variant={previewDelta <= 3 ? 'valid' : 'rejected'}
                  label={previewDelta <= 3 ? 'Tepat Waktu <= 3 hari' : 'Melebihi Batas > 3 hari'}
                />
              </div>
            )}

            <div className="space-y-1">
              <label
                htmlFor={`materi-${tahap}`}
                className="block text-xs font-label font-medium text-ink"
              >
                Materi / Arahan Bimbingan
              </label>
              <textarea
                id={`materi-${tahap}`}
                rows={3}
                value={materi}
                onChange={(e) => setMateri(e.target.value)}
                disabled={!isActiveStage || savingLog}
                placeholder="Ringkasan hasil diskusi, revisi metode, atau target bab berikutnya..."
                className="w-full p-2.5 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm disabled:bg-elevated"
              />
            </div>

            <button
              type="submit"
              disabled={!isActiveStage || savingLog}
              className="w-full h-10 px-4 rounded-md border border-utm text-utm bg-surface hover:bg-utm-soft text-[13px] font-label font-medium inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60"
            >
              <ClipboardPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{savingLog ? 'Menyimpan Log...' : 'Simpan Log Bimbingan Digital'}</span>
            </button>
          </form>
        </section>
      </div>

      {/* Guidance Logs Table */}
      <section
        aria-label={`Riwayat Log Bimbingan ${stageTitle}`}
        className="bg-surface border border-hairline rounded-lg overflow-hidden shadow-subtle"
      >
        <div className="px-5 py-3.5 border-b border-hairline flex items-center justify-between gap-2">
          <h3 className="text-[15px] font-heading font-semibold text-ink">
            Riwayat Log Bimbingan {isBab13 ? 'Bab 1-3' : 'Bab 4-5'}
          </h3>
          <span className="text-xs font-mono tabular-nums text-muted">
            {logs.length} entri tercatat
          </span>
        </div>

        {logs.length === 0 ? (
          <div className="p-6 text-center text-xs text-muted">
            Belum ada catatan log bimbingan untuk tahap {isBab13 ? 'Bab 1-3' : 'Bab 4-5'}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-elevated border-b border-hairline text-xs font-label font-semibold text-muted">
                  <th scope="col" className="px-4 py-2.5">Tgl Bimbingan</th>
                  <th scope="col" className="px-4 py-2.5">Tgl Input</th>
                  <th scope="col" className="px-4 py-2.5">Selisih</th>
                  <th scope="col" className="px-4 py-2.5">Status Ketepatan</th>
                  <th scope="col" className="px-4 py-2.5">Materi & Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-sm">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-canvas">
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-ink whitespace-nowrap">
                      {log.tanggalBimbingan}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs text-muted whitespace-nowrap">
                      {log.tanggalInput}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-xs font-semibold text-ink whitespace-nowrap">
                      {log.selisihHari} hari
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge
                        variant={log.tepatWaktu ? 'valid' : 'rejected'}
                        label={
                          log.tepatWaktu
                            ? 'Tepat Waktu <= 3 hari'
                            : 'Melebihi Batas > 3 hari'
                        }
                      />
                    </td>
                    <td className="px-4 py-3 text-xs text-ink">
                      <p className="font-medium">{log.materi}</p>
                      {log.catatanDosen && (
                        <p className="text-muted mt-0.5">
                          Catatan dosen: {log.catatanDosen}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export function BimbinganLog() {
  const { user, activeCase, loading, refreshCases, quickSwitchRole } = useAuth();

  const defaultTab =
    (activeCase?.stageNumber ?? 1) >= 6 ? 'BAB45' : 'BAB13';
  const [activeTab, setActiveTab] = useState(defaultTab);

  useEffect(() => {
    setActiveTab((activeCase?.stageNumber ?? 1) >= 6 ? 'BAB45' : 'BAB13');
  }, [activeCase?.id, activeCase?.stageNumber]);

  return (
    <AppShell
      title="Bimbingan Draf & Log Digital"
      subtitle="Tahap 4 (Bab 1-3, Gate AND2) dan Tahap 6 (Bab 4-5, Gate AND4) dengan kontrol ketepatan pengisian log <= 3 hari dan One-Click Validation dosen."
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
                Anda masuk sebagai <strong>{user?.role}</strong>. Untuk melakukan One-Click Validation draf bimbingan, buka menu Validasi Bimbingan.
              </span>
              <div className="flex items-center gap-2">
                {['dosen_wali', 'dospem_lain'].includes(user?.role) && (
                  <Link
                    to="/dosen/bimbingan"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Validasi Dosen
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
              aria-label="Pilih Tahap Bimbingan"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 rounded-lg bg-elevated border border-hairline"
            >
              <Tabs.Trigger
                value="BAB13"
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
              >
                <span>Tahap 4: Bimbingan Bab 1-3 (AND2)</span>
                <StatusBadge
                  variant={
                    (activeCase.stageNumber ?? 1) > 4
                      ? 'valid'
                      : activeCase.currentStage === 'BAB13_GUIDANCE'
                        ? 'info'
                        : 'neutral'
                  }
                  label={
                    (activeCase.stageNumber ?? 1) > 4
                      ? 'Selesai'
                      : activeCase.currentStage === 'BAB13_GUIDANCE'
                        ? 'Aktif'
                        : 'Terkunci'
                  }
                />
              </Tabs.Trigger>
              <Tabs.Trigger
                value="BAB45"
                className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-md text-xs font-label font-semibold text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
              >
                <span>Tahap 6: Penelitian Bab 4-5 (AND4)</span>
                <StatusBadge
                  variant={
                    (activeCase.stageNumber ?? 1) > 6
                      ? 'valid'
                      : activeCase.currentStage === 'BAB45_RESEARCH'
                        ? 'info'
                        : 'neutral'
                  }
                  label={
                    (activeCase.stageNumber ?? 1) > 6
                      ? 'Selesai'
                      : activeCase.currentStage === 'BAB45_RESEARCH'
                        ? 'Aktif'
                        : 'Terkunci'
                  }
                />
              </Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="BAB13">
              <TahapBimbinganWorkspace
                tahap="BAB13"
                activeCase={activeCase}
                onSuccessRefresh={refreshCases}
              />
            </Tabs.Content>
            <Tabs.Content value="BAB45">
              <TahapBimbinganWorkspace
                tahap="BAB45"
                activeCase={activeCase}
                onSuccessRefresh={refreshCases}
              />
            </Tabs.Content>
          </Tabs.Root>
        </div>
      )}
    </AppShell>
  );
}

export default BimbinganLog;
