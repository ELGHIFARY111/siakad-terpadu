import { useState } from 'react';
import { CheckCircle2, ClipboardCheck, FileText, ShieldAlert, Users, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SLACountdown } from '../../components/common/SLACountdown';
import { SkeletonCard } from '../../components/common/SkeletonBlock';

function getApprovalMeta(value) {
  if (value === true) return { variant: 'valid', label: 'Disetujui' };
  if (value === false) return { variant: 'rejected', label: 'Ditolak' };
  return { variant: 'waiting', label: 'Menunggu' };
}

export function ApprovalParalel() {
  const { user, cases, activeCaseId, loading, selectCase, refreshCases } = useAuth();
  const [notesByCase, setNotesByCase] = useState({});
  const [errorByCase, setErrorByCase] = useState({});
  const [submittingKey, setSubmittingKey] = useState(null);

  const dosenRole = user?.role === 'dospem_lain' ? 'dospem_lain' : 'dosen_wali';
  const roleLabel = dosenRole === 'dosen_wali' ? 'Dosen Wali' : 'Dospem Lain';

  const queueCases = cases.filter((c) => c.currentStage === 'FORM_APPROVAL');
  const otherCases = cases.filter((c) => c.currentStage !== 'FORM_APPROVAL');

  const handleDecision = async (caseItem, approved) => {
    const note = String(notesByCase[caseItem.id] || '').trim();
    if (!approved && !note) {
      setErrorByCase((prev) => ({
        ...prev,
        [caseItem.id]: 'Catatan penolakan wajib diisi agar mahasiswa dapat memperbaiki usulan.',
      }));
      return;
    }

    setErrorByCase((prev) => ({ ...prev, [caseItem.id]: '' }));
    const actionKey = `${caseItem.id}-${approved ? 'approve' : 'reject'}`;
    setSubmittingKey(actionKey);

    try {
      await selectCase(caseItem.id);
      await skripsiApi.approveForm(caseItem.id, {
        role: dosenRole,
        approved,
        ...(approved ? {} : { catatan: note }),
      });
      await refreshCases(caseItem.id);
      setNotesByCase((prev) => ({ ...prev, [caseItem.id]: '' }));
      if (approved) {
        toast.success(`Usulan ${caseItem.mahasiswa?.name} disetujui (${roleLabel}).`);
      } else {
        toast.warning(`Usulan ${caseItem.mahasiswa?.name} dikembalikan untuk perbaikan.`);
      }
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memproses persetujuan Form Terpadu.');
      setErrorByCase((prev) => ({ ...prev, [caseItem.id]: msg }));
      toast.error(msg);
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <AppShell
      title="Persetujuan Form Terpadu & Judul (AND1)"
      subtitle={`Tinjau kesediaan pembimbingan, kemiripan judul (< 25%), dan SLA 3x24 jam sebagai ${roleLabel}.`}
    >
      <div className="space-y-5">
        {loading && cases.length === 0 ? (
          <div className="space-y-4">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={3} />
          </div>
        ) : queueCases.length === 0 ? (
          <section className="bg-surface border border-hairline rounded-lg p-6 shadow-subtle space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-utm-soft text-utm flex items-center justify-center shrink-0">
                <ClipboardCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-heading font-semibold text-ink">
                  Belum ada antrean aktif pada Tahap 3 (Form Terpadu)
                </h2>
                <p className="text-sm text-muted">
                  Antrean akan muncul secara otomatis setelah mahasiswa lolos Validasi API (Tahap 2) dan mengirimkan 1 Form Terpadu ke gerbang paralel AND1.
                </p>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {queueCases.map((caseItem) => {
              const isSelected = String(activeCaseId) === String(caseItem.id);
              const form = caseItem.formApproval || {};
              const myApproval =
                dosenRole === 'dosen_wali' ? form.waliApproved : form.dospemApproved;
              const waliMeta = getApprovalMeta(form.waliApproved);
              const dospemMeta = getApprovalMeta(form.dospemApproved);
              const statusMeta =
                STAGE_STATUS_META[caseItem.stageStatus] || STAGE_STATUS_META.ACTIVE;
              const isRework = caseItem.stageStatus === 'REWORK_REQUIRED';
              const canAct =
                form.submitted && !isRework && myApproval !== true && submittingKey === null;

              return (
                <section
                  key={caseItem.id}
                  onClick={() => selectCase(caseItem.id)}
                  className={`bg-surface border rounded-lg p-5 shadow-subtle space-y-4 cursor-pointer transition-colors duration-150 ${
                    isSelected ? 'border-utm' : 'border-hairline hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-base font-heading font-semibold text-ink">
                          {caseItem.mahasiswa?.name}
                        </h2>
                        <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                          {caseItem.mahasiswa?.nim}
                        </span>
                        <StatusBadge
                          variant={caseItem.jalur === 'MBKM Riset' ? 'info' : 'neutral'}
                          label={caseItem.jalur}
                        />
                      </div>
                      <p className="text-xs text-muted">
                        Posisi Dosen Wali: <strong className="text-ink">{caseItem.posisiWali}</strong> | Pasangan Dospem: <strong className="text-ink">{caseItem.dospemLain?.name || '-'}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                      <SLACountdown deadlineIso={form.slaDeadline} label="SLA 3x24 Jam" />
                    </div>
                  </div>

                  {!form.submitted ? (
                    <div className="p-3.5 rounded-md bg-canvas border border-hairline text-sm text-muted">
                      Mahasiswa telah masuk Tahap 3, namun belum mengirimkan 1 Form Terpadu (Usulan Judul & Abstrak).
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="md:col-span-2 p-3.5 rounded-md bg-canvas border border-hairline space-y-1.5">
                          <div className="flex items-center gap-1.5 text-xs font-label font-semibold text-muted uppercase tracking-wide">
                            <FileText className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
                            <span>Usulan Judul & Abstrak</span>
                          </div>
                          <p className="text-sm font-heading font-semibold text-ink">
                            {caseItem.judul || '-'}
                          </p>
                          <p className="text-xs text-muted leading-relaxed">
                            {caseItem.abstrak || 'Belum ada ringkasan abstrak.'}
                          </p>
                        </div>

                        <div className="p-3.5 rounded-md bg-canvas border border-hairline space-y-2.5">
                          <p className="text-xs font-label font-semibold text-muted uppercase tracking-wide">
                            Kontrol Otomatis (AND1)
                          </p>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted">Kemiripan Judul</span>
                            <StatusBadge
                              variant={caseItem.similarityPct < 25 ? 'valid' : 'rejected'}
                              label={`${caseItem.similarityPct ?? 0}% (< 25%)`}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-muted">Kuota Dospem</span>
                            <StatusBadge
                              variant={caseItem.kuotaOk ? 'valid' : 'rejected'}
                              label={
                                caseItem.dospemLain
                                  ? `${caseItem.dospemLain.kuotaTerpakai ?? 0}/${caseItem.dospemLain.kuotaMaks ?? 10} Tersedia`
                                  : 'Terpenuhi'
                              }
                            />
                          </div>
                          <div className="pt-2 border-t border-hairline space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-muted">Dosen Wali</span>
                              <StatusBadge variant={waliMeta.variant} label={waliMeta.label} />
                            </div>
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="text-muted">Dospem Lain</span>
                              <StatusBadge variant={dospemMeta.variant} label={dospemMeta.label} />
                            </div>
                          </div>
                        </div>
                      </div>

                      {isRework && (
                        <div
                          role="alert"
                          className="flex items-start gap-2.5 p-3.5 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning"
                        >
                          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                          <div>
                            <p className="font-label font-semibold">
                              Menunggu Perbaikan Mahasiswa
                            </p>
                            <p className="mt-0.5">
                              Catatan penolakan: {form.catatanTolak || 'Perlu perbaikan usulan judul/abstrak.'}
                            </p>
                          </div>
                        </div>
                      )}

                      {myApproval === true && !isRework && (
                        <div className="flex items-center gap-2 p-3 rounded-md bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                          <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            Anda ({roleLabel}) telah menyetujui Form Terpadu ini. Menunggu persetujuan pasangan pembimbing.
                          </span>
                        </div>
                      )}

                      {form.submitted && !isRework && myApproval !== true && (
                        <div
                          className="pt-3 border-t border-hairline space-y-3"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div>
                            <label
                              htmlFor={`catatan-form-${caseItem.id}`}
                              className="block text-xs font-label font-medium text-ink mb-1"
                            >
                              Catatan Penolakan / Revisi Judul (wajib jika menolak)
                            </label>
                            <textarea
                              id={`catatan-form-${caseItem.id}`}
                              rows={2}
                              value={notesByCase[caseItem.id] || ''}
                              onChange={(e) => {
                                setNotesByCase((prev) => ({
                                  ...prev,
                                  [caseItem.id]: e.target.value,
                                }));
                                if (errorByCase[caseItem.id]) {
                                  setErrorByCase((prev) => ({ ...prev, [caseItem.id]: '' }));
                                }
                              }}
                              placeholder="Tuliskan alasan penolakan atau saran perbaikan judul..."
                              className="w-full px-3 py-2 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:border-utm focus:outline-none"
                            />
                            {errorByCase[caseItem.id] && (
                              <p role="alert" className="text-xs text-semantic-danger mt-1">
                                {errorByCase[caseItem.id]}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              type="button"
                              disabled={!canAct}
                              onClick={() => handleDecision(caseItem, true)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors duration-150"
                            >
                              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>
                                {submittingKey === `${caseItem.id}-approve`
                                  ? 'Menyimpan...'
                                  : 'Setujui Usulan (AND1)'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={!canAct}
                              onClick={() => handleDecision(caseItem, false)}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-rose-200 bg-semantic-danger-bg text-semantic-danger hover:bg-rose-100 text-[13px] font-label font-medium disabled:opacity-60 transition-colors duration-150"
                            >
                              <XCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                              <span>
                                {submittingKey === `${caseItem.id}-reject`
                                  ? 'Mengirim...'
                                  : 'Tolak dengan Catatan'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </section>
              );
            })}
          </div>
        )}

        {otherCases.length > 0 && (
          <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-heading font-semibold text-ink">
                Daftar Kasus Mahasiswa Lainnya (Klik untuk Pantau Dossier)
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {otherCases.map((item) => {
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
                      <StatusBadge variant={meta.variant} label={`Tahap ${item.stageNumber}`} />
                    </div>
                    <p className="text-xs font-mono tabular-nums text-muted">
                      {item.mahasiswa?.nim} - {item.currentStage}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

export default ApprovalParalel;
