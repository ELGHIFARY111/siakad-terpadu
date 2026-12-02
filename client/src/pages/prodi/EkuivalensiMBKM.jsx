import { useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, GitBranch, ShieldCheck, Users } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonCard } from '../../components/common/SkeletonBlock';

export function EkuivalensiMBKM() {
  const { user, cases, activeCaseId, loading, selectCase, refreshCases } = useAuth();
  const [submittingId, setSubmittingId] = useState(null);

  const mbkmCases = cases.filter((c) => c.jalur === 'MBKM Riset');
  const awaitingApproval = mbkmCases.filter(
    (c) => c.currentStage === 'INITIATION' && c.mbkm?.rubrikAutoOk && !c.mbkm?.prodiApproved
  );
  const awaitingUpload = mbkmCases.filter(
    (c) => c.currentStage === 'INITIATION' && !c.mbkm?.rubrikAutoOk
  );
  const approvedHistory = mbkmCases.filter((c) => c.mbkm?.prodiApproved);

  const handleApprove = async (caseItem) => {
    setSubmittingId(caseItem.id);
    try {
      await selectCase(caseItem.id);
      await skripsiApi.approveMbkm(caseItem.id, user?.name);
      await refreshCases(caseItem.id);
      toast.success(
        `Ekuivalensi MBKM Riset untuk ${caseItem.mahasiswa?.name} disahkan dalam 1 klik.`
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal mengesahkan ekuivalensi MBKM Riset.'));
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <AppShell
      title="Ekuivalensi Jalur MBKM Riset (1-Klik Prodi)"
      subtitle="Validasi konversi luaran riset MBKM berbasis template terstandar Bab 1-5 (Prinsip Standardize & Simplify)."
    >
      <div className="space-y-5">
        {loading && cases.length === 0 ? (
          <div className="space-y-4">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={3} />
          </div>
        ) : awaitingApproval.length === 0 ? (
          <section className="bg-surface border border-hairline rounded-lg p-6 shadow-subtle space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-utm-soft text-utm flex items-center justify-center shrink-0">
                <GitBranch className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-heading font-semibold text-ink">
                  Belum ada antrean aktif pengesahan MBKM Riset
                </h2>
                <p className="text-sm text-muted">
                  Pengajuan akan tampil di sini segera setelah mahasiswa jalur MBKM Riset mengunggah laporan konversi dan lolos pengecekan rubrik otomatis pada Tahap 1.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {awaitingApproval.map((caseItem) => {
              const isSelected = String(activeCaseId) === String(caseItem.id);
              const mbkm = caseItem.mbkm || {};
              const statusMeta =
                STAGE_STATUS_META[caseItem.stageStatus] || STAGE_STATUS_META.WAITING_GATEWAY;

              return (
                <section
                  key={caseItem.id}
                  onClick={() => selectCase(caseItem.id)}
                  className={`bg-surface border rounded-lg p-5 shadow-subtle space-y-4 cursor-pointer transition-colors duration-150 ${
                    isSelected ? 'border-utm' : 'border-hairline hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-heading font-semibold text-ink">
                          {caseItem.mahasiswa?.name}
                        </h2>
                        <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                          {caseItem.mahasiswa?.nim}
                        </span>
                        <StatusBadge variant="info" label="MBKM Riset" />
                      </div>
                      <p className="text-xs text-muted">
                        Topik: {caseItem.topik || '-'}
                      </p>
                    </div>
                    <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-md bg-canvas space-y-2">
                      <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                        Laporan Konversi Terstandar
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="text-xs font-mono text-ink truncate">
                            {mbkm.fileName || 'Laporan_MBKM.pdf'}
                          </span>
                        </div>
                        {mbkm.fileUrl && (
                          <a
                            href={mbkm.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-hairline bg-surface text-xs font-label font-medium text-utm hover:border-utm shrink-0"
                          >
                            <span>Lihat PDF</span>
                            <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="p-3.5 rounded-md bg-canvas space-y-2">
                      <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                        Verifikasi Rubrik Otomatis (Service Task)
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge
                          variant={mbkm.rubrikAutoOk ? 'valid' : 'waiting'}
                          label={
                            mbkm.rubrikAutoOk
                              ? 'Rubrik Bab 1-5 Terpenuhi'
                              : 'Belum Dicek'
                          }
                        />
                        <span className="text-xs text-muted">
                          Dosen Wali: {caseItem.dosenWali?.name || '-'} ({caseItem.posisiWali})
                        </span>
                      </div>
                    </div>
                  </div>

                  <div
                    className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-3"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <p className="text-xs text-muted flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-semantic-success shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        Pengesahan ini langsung memindahkan kasus ke Tahap 2 (Validasi API SIAKAD & Perpustakaan).
                      </span>
                    </p>
                    <button
                      type="button"
                      disabled={submittingId !== null}
                      onClick={() => handleApprove(caseItem)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors duration-150"
                    >
                      <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        {submittingId === caseItem.id
                          ? 'Mengesahkan...'
                          : 'Sahkan Ekuivalensi MBKM (1-Klik)'}
                      </span>
                    </button>
                  </div>
                </section>
              );
            })}
          </div>
        )}

        {awaitingUpload.length > 0 && (
          <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
            <h2 className="text-sm font-heading font-semibold text-ink">
              Mahasiswa MBKM Riset Belum Mengunggah Laporan Konversi ({awaitingUpload.length})
            </h2>
            <div className="divide-y divide-hairline border border-hairline rounded-md">
              {awaitingUpload.map((item) => (
                <div
                  key={item.id}
                  onClick={() => selectCase(item.id)}
                  className="p-3.5 bg-canvas flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-elevated/60 transition-colors"
                >
                  <div>
                    <p className="text-sm font-heading font-semibold text-ink">
                      {item.mahasiswa?.name}{' '}
                      <span className="font-mono text-xs font-normal text-muted">
                        ({item.mahasiswa?.nim})
                      </span>
                    </p>
                    <p className="text-xs text-muted">{item.topik || '-'}</p>
                  </div>
                  <StatusBadge variant="waiting" label="Menunggu Unggah PDF di Tahap 1" />
                </div>
              ))}
            </div>
          </section>
        )}

        {approvedHistory.length > 0 && (
          <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
            <h2 className="text-sm font-heading font-semibold text-ink">
              Riwayat Ekuivalensi MBKM Riset Disahkan ({approvedHistory.length})
            </h2>
            <div className="divide-y divide-hairline border border-hairline rounded-md">
              {approvedHistory.map((item) => (
                <div
                  key={item.id}
                  onClick={() => selectCase(item.id)}
                  className="p-3.5 bg-canvas flex flex-wrap items-center justify-between gap-2 cursor-pointer hover:bg-elevated/60 transition-colors"
                >
                  <div>
                    <p className="text-sm font-heading font-semibold text-ink">
                      {item.mahasiswa?.name}
                    </p>
                    <p className="text-xs font-mono text-muted">
                      {item.mbkm?.fileName} - Tahap {item.stageNumber} ({item.currentStage})
                    </p>
                  </div>
                  <StatusBadge variant="valid" label="Ekuivalensi Disahkan" />
                </div>
              ))}
            </div>
          </section>
        )}

        <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-sm font-heading font-semibold text-ink">
              Semua Kasus Mahasiswa ({cases.length})
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {cases.map((item) => {
              const isSelected = String(activeCaseId) === String(item.id);
              const meta = STAGE_STATUS_META[item.stageStatus] || STAGE_STATUS_META.ACTIVE;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectCase(item.id)}
                  className={`p-3 rounded-md border text-left transition-colors duration-150 space-y-1.5 ${
                    isSelected
                      ? 'bg-utm-soft border-utm'
                      : 'bg-canvas border-hairline hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-label font-semibold text-ink truncate">
                      {item.mahasiswa?.name}
                    </span>
                    <StatusBadge variant={meta.variant} label={item.jalur} />
                  </div>
                  <p className="text-xs font-mono tabular-nums text-muted">
                    {item.mahasiswa?.nim} - Tahap {item.stageNumber} ({item.currentStage})
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default EkuivalensiMBKM;
