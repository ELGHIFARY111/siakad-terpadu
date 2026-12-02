import { PANEL_LABELS } from '../../components/common/ExamPanel';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  FileUp,
  Printer,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SLACountdown } from '../../components/common/SLACountdown';
import { FileUploadDropzone } from '../../components/common/FileUploadDropzone';
import { QRCard } from '../../components/common/QRCard';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

function formatSyncTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

export function RevisiAkhir() {
  const { user, activeCase, loading, refreshCases, quickSwitchRole } = useAuth();

  const [finalFile, setFinalFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  useEffect(() => {
    setFinalFile(null);
    setUploadError(null);
  }, [activeCase?.id, activeCase?.finalGrading?.docName]);

  const stageNum = activeCase?.stageNumber ?? 1;
  const isLocked = stageNum < 8;
  const isActiveStage = activeCase?.currentStage === 'FINAL_GRADING';
  const isCompleted =
    activeCase?.currentStage === 'COMPLETED' ||
    Boolean(activeCase?.finalGrading?.syncedSiakad);

  const finalGrading = activeCase?.finalGrading || {};

  const latestSidangWithGrades = useMemo(() => {
    const sessions = (activeCase?.ujianSessions || []).filter(
      (s) =>
        s.jenis === 'SIDANG' &&
        s.draftNilaiWali !== null &&
        s.draftNilaiDospem !== null &&
        s.draftNilaiPenguji !== null
    );
    return sessions[sessions.length - 1] || null;
  }, [activeCase?.ujianSessions]);

  const handleUploadFinal = async (event) => {
    event.preventDefault();
    if (!activeCase) return;

    if (!finalFile) {
      setUploadError('Pilih berkas PDF naskah akhir skripsi terlebih dahulu.');
      return;
    }

    setUploading(true);
    setUploadError(null);
    try {
      const res = await skripsiApi.uploadFinalDoc(activeCase.id, finalFile);
      await refreshCases(activeCase.id);
      setFinalFile(null);
      toast.success(
        res?.message ||
          'Naskah final terunggah. QR pengesahan digital & timer SLA AND6 (72 jam) aktif.'
      );
    } catch (err) {
      const message = extractApiError(err, 'Gagal mengunggah naskah akhir skripsi.');
      setUploadError(message);
      toast.error(message);
    } finally {
      setUploading(false);
    }
  };

  return (
    <AppShell
      title="Dokumen Akhir, QR Pengesahan & Nilai SIAKAD"
      subtitle="Tahap 8 (Prinsip Standardize, Parallelize & Integrate): Penerbitan QR validasi digital, pengesahan paralel empat pihak AND6 (SLA 3 hari PP7), dan sinkronisasi nilai SIAKAD UTM."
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
                Anda masuk sebagai <strong>{user?.role}</strong>. Pengesahan nilai paralel AND6 dapat dilakukan pada ruang kerja Dosen atau Penguji.
              </span>
              <div className="flex items-center gap-2">
                {['dosen_wali', 'dospem_lain'].includes(user?.role) && (
                  <Link
                    to="/dosen/nilai"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Pengesahan Nilai Dosen
                  </Link>
                )}
                {user?.role === 'penguji' && (
                  <Link
                    to="/penguji/jadwal"
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Buka Ruang Penguji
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

          {isLocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
              <span>
                Tahap 8 terkunci. Selesaikan Sidang Skripsi dan validasi revisi AND5 pada Tahap 7 terlebih dahulu.
              </span>
              <Link
                to="/mahasiswa/ujian"
                className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
              >
                Kembali ke Tahap Sidang
              </Link>
            </div>
          )}

          {/* Completed Official SIAKAD Grade Banner */}
          {isCompleted && (
            <section
              aria-label="Status Kelulusan dan Sinkronisasi SIAKAD"
              className="p-5 rounded-lg bg-semantic-success-bg border border-semantic-success/30 text-semantic-success space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-surface border border-semantic-success/30 flex items-center justify-center shrink-0 text-semantic-success">
                    <Award className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-heading font-semibold text-semantic-success">
                        Proses Skripsi Selesai dan Nilai Resmi Tersinkron ke SIAKAD UTM
                      </h2>
                      <StatusBadge variant="valid" label="COMPLETED" />
                    </div>
                    <p className="text-xs text-semantic-success/90">
                      Seluruh pengesahan paralel AND6 telah selesai. Nilai akhir otomatis terhitung dan tersinkron pada{' '}
                      <span className="font-mono">{formatSyncTime(finalGrading.syncedSiakadAt)}</span>.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="px-3.5 py-2 rounded-md bg-surface border border-semantic-success/30 text-center">
                    <p className="text-xs font-label text-muted">Nilai Resmi</p>
                    <p className="text-lg font-heading font-semibold text-ink font-mono tabular-nums">
                      {finalGrading.nilaiAkhirHuruf || '-'} (
                      {finalGrading.nilaiAkhirAngka !== null &&
                      finalGrading.nilaiAkhirAngka !== undefined
                        ? Number(finalGrading.nilaiAkhirAngka).toFixed(2)
                        : '-'}
                      )
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-semantic-success/20">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-surface border border-semantic-success/30 text-semantic-success text-xs font-label font-medium hover:bg-canvas"
                >
                  <Printer className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Cetak Lembar Pengesahan QR</span>
                </button>
              </div>
            </section>
          )}

          {/* Final Thesis PDF Upload */}
          <section
            aria-label="Unggah Naskah Final Skripsi"
            className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <QrCode className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-heading font-semibold text-ink">
                  Unggah Naskah Final Skripsi & Generate QR Pengesahan
                </h2>
              </div>
              <StatusBadge
                variant={
                  isCompleted
                    ? 'valid'
                    : finalGrading.qrHash
                      ? 'info'
                      : isActiveStage
                        ? 'waiting'
                        : 'neutral'
                }
                label={
                  isCompleted
                    ? 'Terverifikasi & Selesai'
                    : finalGrading.qrHash
                      ? 'QR Diterbitkan'
                      : isActiveStage
                        ? 'Menunggu Naskah Final'
                        : 'Terkunci'
                }
              />
            </div>

            {uploadError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleUploadFinal} className="space-y-4">
              <FileUploadDropzone
                id="final-thesis-pdf"
                file={finalFile}
                existingFileName={finalGrading.docName}
                existingFileUrl={finalGrading.docUrl}
                onFileSelect={setFinalFile}
                disabled={!isActiveStage || uploading}
                label="Berkas Skripsi Final Siap Pengesahan Digital (PDF)"
                helperText="Mengunggah berkas ini menghasilkan hash QR unik dan membuka SLA pengesahan nilai 72 jam."
              />

              {!isCompleted && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={!isActiveStage || uploading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
                  >
                    <FileUp className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {uploading
                        ? 'Menerbitkan QR Pengesahan...'
                        : finalGrading.qrHash
                          ? 'Perbarui Naskah Final'
                          : 'Unggah Naskah Final & Terbitkan QR'}
                    </span>
                  </button>
                </div>
              )}
            </form>
          </section>

          {/* QR Verification Card */}
          <QRCard
            majelis={latestSidangWithGrades?.majelis || activeCase.majelis}
            advisorId={activeCase.dosenWali?.id}
            qrHash={finalGrading.qrHash}
            qrGeneratedAt={finalGrading.qrGeneratedAt}
            student={activeCase.mahasiswa}
            judul={activeCase.judul}
            nilaiAkhirAngka={finalGrading.nilaiAkhirAngka}
            nilaiAkhirHuruf={finalGrading.nilaiAkhirHuruf}
            syncedSiakad={finalGrading.syncedSiakad}
            syncedSiakadAt={finalGrading.syncedSiakadAt}
          />

          {/* AND6 Four-Party Grade Ratification + Live 3-Day SLA */}
          <section
            aria-label="Status Pengesahan Nilai Paralel AND6"
            className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h2 className="text-base font-heading font-semibold text-ink">
                    Gate Paralel AND6: Pengesahan Nilai Akhir (SLA 3 Hari / PP7)
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    Jika melewati batas SLA 3 hari, sistem otomatis menerapkan draft nilai dari Berita Acara Sidang agar kelulusan tidak tertunda.
                  </p>
                </div>
              </div>

              {isCompleted ? (
                <StatusBadge variant="valid" label="Nilai Tersinkron" />
              ) : (
                <SLACountdown
                  deadlineIso={finalGrading.slaDeadline}
                  label="SLA Pengesahan Nilai"
                />
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.entries(PANEL_LABELS).map(([role, roleTitle]) => ({
                roleTitle,
                name: (latestSidangWithGrades?.majelis || activeCase.majelis)?.[role]?.name,
                ratified: finalGrading.sah?.[role],
                draftScore: latestSidangWithGrades?.draftNilai?.[role],
              })).map((item) => (
                <div
                  key={item.roleTitle}
                  className="p-3.5 rounded-md bg-canvas space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-label text-muted">{item.roleTitle}</p>
                      <p className="text-sm font-semibold text-ink truncate">
                        {item.name || '-'}
                      </p>
                    </div>
                    <StatusBadge
                      variant={item.ratified ? 'valid' : finalGrading.qrHash ? 'waiting' : 'neutral'}
                      label={
                        item.ratified
                          ? 'Disahkan'
                          : finalGrading.qrHash
                            ? 'Menunggu'
                            : 'Belum Aktif'
                      }
                    />
                  </div>
                  <div className="pt-2 border-t border-hairline flex items-center justify-between text-xs">
                    <span className="text-subtle">Draft Nilai PP7</span>
                    <span className="font-mono tabular-nums font-semibold text-ink">
                      {item.draftScore !== null && item.draftScore !== undefined
                        ? item.draftScore
                        : '-'}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {!isCompleted && finalGrading.qrHash && (
              <div className="flex items-center gap-2 p-3 rounded-md bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  Beralih ke peran Dosen Wali, Dospem Lain, dan Penguji (atau aktifkan simulasi SLA PP7 berakhir pada halaman Dosen Nilai) untuk menyelesaikan sinkronisasi nilai ke SIAKAD.
                </span>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

export default RevisiAkhir;
