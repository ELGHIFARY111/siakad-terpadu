import { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  ShieldAlert,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi, ujianApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonCard } from '../../components/common/SkeletonBlock';

function getApprovalMeta(value) {
  if (value === true) return { variant: 'valid', label: 'Disetujui' };
  if (value === false) return { variant: 'rejected', label: 'Ditolak' };
  return { variant: 'waiting', label: 'Menunggu' };
}

function getLatestSempro(caseItem) {
  const list = (caseItem?.ujianSessions || []).filter((s) => s.jenis === 'SEMPRO');
  return list[list.length - 1] || null;
}

function resolveAdvisorSlot(caseItem, user) {
  if (!user) return { panelRole: 'dp1', matchesUser: false, expectedUserId: null, expectedName: '-' };
  if (user.role === 'dosen_wali') {
    const waliIsDp2 = caseItem.posisiDosenWali === 'DP2' || caseItem.posisiWali === 'Dospem 2';
    return {
      panelRole: waliIsDp2 ? 'dp2' : 'dp1',
      matchesUser: !caseItem.dosenWali?.id || caseItem.dosenWali.id === user.id,
      expectedUserId: caseItem.dosenWali?.id,
      expectedName: caseItem.dosenWali?.name || 'Dosen Wali',
    };
  }
  const waliIsDp2 = caseItem.posisiDosenWali === 'DP2' || caseItem.posisiWali === 'Dospem 2';
  return {
    panelRole: waliIsDp2 ? 'dp1' : 'dp2',
    matchesUser: !caseItem.dospemLain?.id || caseItem.dospemLain.id === user.id,
    expectedUserId: caseItem.dospemLain?.id,
    expectedName: caseItem.dospemLain?.name || 'Dospem Pendamping',
  };
}

export function ApprovalParalel() {
  const { user, cases, activeCaseId, loading, selectCase, refreshCases } = useAuth();
  const [notesByKey, setNotesByKey] = useState({});
  const [errorByKey, setErrorByKey] = useState({});
  const [submittingKey, setSubmittingKey] = useState(null);

  const dosenRole = user?.role === 'dospem_lain' ? 'dospem_lain' : 'dosen_wali';
  const roleLabel = dosenRole === 'dosen_wali' ? 'Dosen Wali' : 'Dospem Pendamping';

  const semproAccQueue = cases.filter((c) => {
    if (c.currentStage !== 'SEMPRO') return false;
    const sempro = getLatestSempro(c);
    return sempro && ['PENDING_ACC', 'REJECTED_ACC', 'READY_TO_SCHEDULE'].includes(sempro.status);
  });

  const formQueue = cases.filter((c) => c.currentStage === 'FORM_APPROVAL');

  const handleFormDecision = async (caseItem, approved) => {
    const key = `form-${caseItem.id}`;
    const note = String(notesByKey[key] || '').trim();
    if (!approved && !note) {
      setErrorByKey((prev) => ({
        ...prev,
        [key]: 'Catatan perbaikan wajib diisi saat menolak pengajuan.',
      }));
      return;
    }

    setErrorByKey((prev) => ({ ...prev, [key]: '' }));
    setSubmittingKey(`${key}-${approved ? 'ok' : 'no'}`);
    try {
      await selectCase(caseItem.id);
      await skripsiApi.approveForm(caseItem.id, {
        role: dosenRole,
        approved,
        ...(approved ? {} : { catatan: note }),
      });
      await refreshCases(caseItem.id);
      setNotesByKey((prev) => ({ ...prev, [key]: '' }));
      toast.success(
        approved
          ? `Judul ${caseItem.mahasiswa?.name} disetujui.`
          : `Pengajuan ${caseItem.mahasiswa?.name} dikembalikan untuk perbaikan.`
      );
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memproses persetujuan judul.');
      setErrorByKey((prev) => ({ ...prev, [key]: msg }));
      toast.error(msg);
    } finally {
      setSubmittingKey(null);
    }
  };

  const handleSemproAcc = async (caseItem, approved) => {
    const key = `sempro-${caseItem.id}`;
    const note = String(notesByKey[key] || '').trim();
    if (!approved && !note) {
      setErrorByKey((prev) => ({
        ...prev,
        [key]: 'Catatan perbaikan wajib diisi jika menolak ACC Sempro.',
      }));
      return;
    }

    const slot = resolveAdvisorSlot(caseItem, user);
    setErrorByKey((prev) => ({ ...prev, [key]: '' }));
    setSubmittingKey(`${key}-${approved ? 'ok' : 'no'}`);
    try {
      await selectCase(caseItem.id);
      const res = await ujianApi.accSempro(caseItem.id, {
        role: slot.panelRole,
        approved,
        ...(approved ? {} : { catatan: note }),
      });
      await refreshCases(caseItem.id);
      setNotesByKey((prev) => ({ ...prev, [key]: '' }));
      toast.success(
        res?.message ||
          (approved
            ? `ACC Sempro untuk ${caseItem.mahasiswa?.name} dicatat.`
            : `Pengajuan Sempro ${caseItem.mahasiswa?.name} dikembalikan.`)
      );
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memproses ACC Sempro.');
      setErrorByKey((prev) => ({ ...prev, [key]: msg }));
      toast.error(msg);
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <AppShell
      title="Persetujuan Judul & ACC Sempro"
      subtitle={`Tinjau usulan judul skripsi dan berikan ACC pengajuan Seminar Proposal sebagai ${roleLabel}.`}
    >
      <div className="space-y-6">
        {loading && cases.length === 0 ? (
          <SkeletonCard lines={5} />
        ) : (
          <>
            {/* Section 1: ACC Pengajuan Sempro */}
            <section className="space-y-3" aria-labelledby="sempro-acc-heading">
              <div className="flex items-center justify-between gap-2">
                <h2 id="sempro-acc-heading" className="text-base font-heading font-semibold text-ink">
                  Pengajuan Seminar Proposal ({semproAccQueue.length})
                </h2>
              </div>

              {semproAccQueue.length === 0 ? (
                <div className="bg-surface border border-hairline rounded-lg p-5 text-sm text-muted flex items-center gap-3">
                  <ClipboardCheck className="w-5 h-5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tidak ada pengajuan Sempro yang menunggu ACC saat ini.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {semproAccQueue.map((caseItem) => {
                    const sempro = getLatestSempro(caseItem);
                    const slot = resolveAdvisorSlot(caseItem, user);
                    const myAcc = slot.panelRole === 'dp1' ? sempro.accDp1 : sempro.accDp2;
                    const key = `sempro-${caseItem.id}`;
                    const isPending = sempro.status === 'PENDING_ACC';
                    const isSelected = String(activeCaseId) === String(caseItem.id);

                    return (
                      <article
                        key={key}
                        onClick={() => selectCase(caseItem.id)}
                        className={`bg-surface border rounded-lg p-5 space-y-4 cursor-pointer transition-colors ${
                          isSelected ? 'border-utm' : 'border-hairline hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-heading font-semibold text-ink">
                                {caseItem.mahasiswa?.name}
                              </h3>
                              <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                                {caseItem.mahasiswa?.nim}
                              </span>
                            </div>
                            <p className="text-xs text-muted">
                              Judul: <strong className="text-ink">{caseItem.judul || caseItem.topik || '-'}</strong>
                            </p>
                          </div>

                          <StatusBadge
                            variant={
                              sempro.status === 'READY_TO_SCHEDULE'
                                ? 'valid'
                                : sempro.status === 'REJECTED_ACC'
                                  ? 'rejected'
                                  : 'waiting'
                            }
                            label={
                              sempro.status === 'READY_TO_SCHEDULE'
                                ? 'Sudah Di-ACC (Menunggu Prodi)'
                                : sempro.status === 'REJECTED_ACC'
                                  ? 'Dikembalikan ke Mahasiswa'
                                  : 'Menunggu ACC'
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                          <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-ink min-w-0">
                              <FileText className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span className="truncate">{sempro.naskahName || 'Proposal.pdf'}</span>
                            </span>
                            {sempro.naskahUrl && (
                              <a
                                href={sempro.naskahUrl}
                                target="_blank"
                                rel="noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 text-utm font-label font-medium hover:underline shrink-0"
                              >
                                <span>Lihat</span>
                                <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                              </a>
                            )}
                          </div>

                          <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                            <span className="text-muted">ACC Dospem 1</span>
                            <StatusBadge {...getApprovalMeta(sempro.accDp1)} />
                          </div>

                          <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                            <span className="text-muted">ACC Dospem 2</span>
                            <StatusBadge {...getApprovalMeta(sempro.accDp2)} />
                          </div>

                          <div className="p-3 rounded-md bg-canvas flex items-center justify-between gap-2">
                            <span className="text-muted">ACC Koorprodi</span>
                            <StatusBadge {...getApprovalMeta(sempro.accProdi)} />
                          </div>
                        </div>

                        {!slot.matchesUser && isPending ? (
                          <div
                            className="flex items-center gap-2 p-3 rounded-md bg-canvas text-xs text-muted"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <UserCheck className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>
                              Slot pembimbing mahasiswa ini dipegang oleh <strong className="text-ink">{slot.expectedName}</strong>.
                            </span>
                          </div>
                        ) : isPending && myAcc === true ? (
                          <div className="flex items-center gap-2 p-3 rounded-md bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                            <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span>Anda sudah memberikan ACC. Menunggu ACC pembimbing / Koorprodi lainnya.</span>
                          </div>
                        ) : isPending ? (
                          <div
                            className="pt-3 border-t border-hairline space-y-3"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div>
                              <label htmlFor={`note-${key}`} className="block text-xs font-label font-medium text-ink mb-1">
                                Catatan (wajib jika menolak ACC)
                              </label>
                              <textarea
                                id={`note-${key}`}
                                rows={2}
                                value={notesByKey[key] || ''}
                                onChange={(e) => {
                                  setNotesByKey((prev) => ({ ...prev, [key]: e.target.value }));
                                  if (errorByKey[key]) setErrorByKey((prev) => ({ ...prev, [key]: '' }));
                                }}
                                placeholder="Tuliskan catatan perbaikan proposal jika perlu revisi..."
                                className="w-full px-3 py-2 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:border-utm focus:outline-none"
                              />
                              {errorByKey[key] && (
                                <p role="alert" className="text-xs text-semantic-danger mt-1">{errorByKey[key]}</p>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2.5">
                              <button
                                type="button"
                                disabled={submittingKey !== null}
                                onClick={() => handleSemproAcc(caseItem, true)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                <span>{submittingKey === `${key}-ok` ? 'Menyimpan...' : 'ACC Sempro'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={submittingKey !== null}
                                onClick={() => handleSemproAcc(caseItem, false)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-rose-200 bg-semantic-danger-bg text-semantic-danger hover:bg-rose-100 text-[13px] font-label font-medium disabled:opacity-60"
                              >
                                <XCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                <span>{submittingKey === `${key}-no` ? 'Mengirim...' : 'Tolak / Minta Revisi'}</span>
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 2: Persetujuan Judul Skripsi */}
            <section className="space-y-3" aria-labelledby="judul-acc-heading">
              <h2 id="judul-acc-heading" className="text-base font-heading font-semibold text-ink">
                Pengajuan Judul Skripsi ({formQueue.length})
              </h2>

              {formQueue.length === 0 ? (
                <div className="bg-surface border border-hairline rounded-lg p-5 text-sm text-muted flex items-center gap-3">
                  <ClipboardCheck className="w-5 h-5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Tidak ada pengajuan judul baru saat ini.</span>
                </div>
              ) : (
                <div className="space-y-3">
                  {formQueue.map((caseItem) => {
                    const key = `form-${caseItem.id}`;
                    const form = caseItem.formApproval || {};
                    const myApproval =
                      dosenRole === 'dosen_wali' ? form.waliApproved : form.dospemApproved;
                    const waliMeta = getApprovalMeta(form.waliApproved);
                    const dospemMeta = getApprovalMeta(form.dospemApproved);
                    const statusMeta =
                      STAGE_STATUS_META[caseItem.stageStatus] || STAGE_STATUS_META.ACTIVE;
                    const isRework = caseItem.stageStatus === 'REWORK_REQUIRED';
                    const canAct = form.submitted && !isRework && myApproval !== true && submittingKey === null;

                    return (
                      <article
                        key={key}
                        onClick={() => selectCase(caseItem.id)}
                        className={`bg-surface border rounded-lg p-5 space-y-4 cursor-pointer transition-colors ${
                          String(activeCaseId) === String(caseItem.id)
                            ? 'border-utm'
                            : 'border-hairline hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-hairline">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-heading font-semibold text-ink">
                                {caseItem.mahasiswa?.name}
                              </h3>
                              <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                                {caseItem.mahasiswa?.nim}
                              </span>
                              <StatusBadge
                                variant={caseItem.jalur === 'MBKM Riset' ? 'info' : 'neutral'}
                                label={caseItem.jalur}
                              />
                            </div>
                            <p className="text-xs text-muted">
                              {caseItem.posisiWali} ({caseItem.dosenWali?.name}) · Pasangan: {caseItem.dospemLain?.name || '-'}
                            </p>
                          </div>
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </div>

                        {!form.submitted ? (
                          <p className="text-xs text-muted">
                            Mahasiswa belum mengirimkan rincian judul dan abstrak.
                          </p>
                        ) : (
                          <>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div className="md:col-span-2 p-3.5 rounded-md bg-canvas space-y-1.5">
                                <p className="text-sm font-heading font-semibold text-ink">
                                  {caseItem.judul || '-'}
                                </p>
                                <p className="text-xs text-muted leading-relaxed">
                                  {caseItem.abstrak || '-'}
                                </p>
                              </div>
                              <div className="p-3.5 rounded-md bg-canvas space-y-2 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-muted">Dosen Wali</span>
                                  <StatusBadge variant={waliMeta.variant} label={waliMeta.label} />
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-muted">Dospem Lain</span>
                                  <StatusBadge variant={dospemMeta.variant} label={dospemMeta.label} />
                                </div>
                              </div>
                            </div>

                            {isRework && (
                              <div className="flex items-start gap-2 p-3 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning">
                                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                                <span>Menunggu perbaikan mahasiswa: {form.catatanTolak || '-'}</span>
                              </div>
                            )}

                            {myApproval === true && !isRework && (
                              <div className="flex items-center gap-2 p-3 rounded-md bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                                <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                                <span>Anda sudah menyetujui judul ini.</span>
                              </div>
                            )}

                            {form.submitted && !isRework && myApproval !== true && (
                              <div
                                className="pt-3 border-t border-hairline space-y-3"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div>
                                  <label htmlFor={`note-${key}`} className="block text-xs font-label font-medium text-ink mb-1">
                                    Catatan (wajib jika menolak)
                                  </label>
                                  <textarea
                                    id={`note-${key}`}
                                    rows={2}
                                    value={notesByKey[key] || ''}
                                    onChange={(e) => {
                                      setNotesByKey((prev) => ({ ...prev, [key]: e.target.value }));
                                      if (errorByKey[key]) setErrorByKey((prev) => ({ ...prev, [key]: '' }));
                                    }}
                                    placeholder="Tuliskan alasan penolakan atau saran judul..."
                                    className="w-full px-3 py-2 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:border-utm focus:outline-none"
                                  />
                                  {errorByKey[key] && (
                                    <p role="alert" className="text-xs text-semantic-danger mt-1">{errorByKey[key]}</p>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-2.5">
                                  <button
                                    type="button"
                                    disabled={!canAct}
                                    onClick={() => handleFormDecision(caseItem, true)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60"
                                  >
                                    <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                    <span>{submittingKey === `${key}-ok` ? 'Menyimpan...' : 'Setujui Judul'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={!canAct}
                                    onClick={() => handleFormDecision(caseItem, false)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-rose-200 bg-semantic-danger-bg text-semantic-danger hover:bg-rose-100 text-[13px] font-label font-medium disabled:opacity-60"
                                  >
                                    <XCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                                    <span>{submittingKey === `${key}-no` ? 'Mengirim...' : 'Tolak dengan Catatan'}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default ApprovalParalel;
