import { useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  RotateCcw,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { bimbinganApi, extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonCard } from '../../components/common/SkeletonBlock';

const GUIDANCE_STAGES = new Set(['BAB13_GUIDANCE', 'BAB45_RESEARCH']);

export function ValidasiBimbingan() {
  const { user, cases, activeCaseId, loading, selectCase, refreshCases } = useAuth();
  const [notesByCase, setNotesByCase] = useState({});
  const [errorByCase, setErrorByCase] = useState({});
  const [submittingKey, setSubmittingKey] = useState(null);

  const dosenRole = user?.role === 'dospem_lain' ? 'dospem_lain' : 'dosen_wali';
  const roleLabel = dosenRole === 'dosen_wali' ? 'Dosen Wali' : 'Dospem Lain';

  const queueCases = cases.filter((c) => GUIDANCE_STAGES.has(c.currentStage));
  const otherCases = cases.filter((c) => !GUIDANCE_STAGES.has(c.currentStage));

  const handleValidate = async (caseItem, tahap, approved) => {
    const note = String(notesByCase[caseItem.id] || '').trim();
    if (!approved && !note) {
      setErrorByCase((prev) => ({
        ...prev,
        [caseItem.id]: 'Catatan revisi wajib diisi saat meminta perbaikan draf.',
      }));
      return;
    }

    setErrorByCase((prev) => ({ ...prev, [caseItem.id]: '' }));
    const key = `${caseItem.id}-${approved ? 'valid' : 'revisi'}`;
    setSubmittingKey(key);

    try {
      await selectCase(caseItem.id);
      await bimbinganApi.validate(caseItem.id, {
        tahap,
        role: dosenRole,
        approved,
        ...(approved ? {} : { catatan: note }),
      });
      await refreshCases(caseItem.id);
      setNotesByCase((prev) => ({ ...prev, [caseItem.id]: '' }));
      if (approved) {
        toast.success(`Draf ${tahap} ${caseItem.mahasiswa?.name} tervalidasi (One-Click Validation).`);
      } else {
        toast.warning(`Permintaan revisi draf ${tahap} dikirim ke ${caseItem.mahasiswa?.name}.`);
      }
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memvalidasi bimbingan mahasiswa.');
      setErrorByCase((prev) => ({ ...prev, [caseItem.id]: msg }));
      toast.error(msg);
    } finally {
      setSubmittingKey(null);
    }
  };

  return (
    <AppShell
      title="Validasi Bimbingan Digital (AND2 & AND4)"
      subtitle={`Periksa draf Bab 1-3 atau Bab 4-5 serta kepatuhan log bimbingan (<= 3 hari) sebagai ${roleLabel}.`}
    >
      <div className="space-y-5">
        {loading && cases.length === 0 ? (
          <div className="space-y-4">
            <SkeletonCard lines={4} />
            <SkeletonCard lines={3} />
          </div>
        ) : queueCases.length === 0 ? (
          <section className="bg-surface border border-hairline rounded-lg p-6 shadow-subtle space-y-2">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-md bg-utm-soft text-utm flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h2 className="text-base font-heading font-semibold text-ink">
                  Belum ada antrean aktif bimbingan Bab 1-3 atau Bab 4-5
                </h2>
                <p className="text-sm text-muted">
                  Mahasiswa akan masuk ke antrean ini pada Tahap 4 (Bimbingan Bab 1-3) dan Tahap 6 (Penelitian & Bab 4-5).
                </p>
              </div>
            </div>
          </section>
        ) : (
          <div className="space-y-4">
            {queueCases.map((caseItem) => {
              const isSelected = String(activeCaseId) === String(caseItem.id);
              const isBab45 = caseItem.currentStage === 'BAB45_RESEARCH';
              const tahap = isBab45 ? 'BAB45' : 'BAB13';
              const gatewayLabel = isBab45 ? 'AND4' : 'AND2';
              const tahapTitle = isBab45 ? 'Tahap 6: Bab 4-5' : 'Tahap 4: Bab 1-3';
              const draftData = isBab45 ? caseItem.bab45 || {} : caseItem.bab13 || {};
              const logs = (caseItem.bimbinganLogs || []).filter((l) => l.tahap === tahap);
              const myValid =
                dosenRole === 'dosen_wali' ? draftData.waliValid : draftData.dospemValid;
              const isRework = caseItem.stageStatus === 'REWORK_REQUIRED';
              const hasDraft = Boolean(draftData.draftUrl || draftData.draftName);
              const statusMeta =
                STAGE_STATUS_META[caseItem.stageStatus] || STAGE_STATUS_META.ACTIVE;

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
                        <StatusBadge variant="info" label={`${tahapTitle} (${gatewayLabel})`} />
                      </div>
                      <p className="text-xs text-muted truncate">
                        Judul: {caseItem.judul || caseItem.topik || '-'}
                      </p>
                    </div>
                    <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-md bg-canvas border border-hairline space-y-2">
                      <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                        Berkas Draf Mahasiswa
                      </p>
                      {hasDraft ? (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            <span className="text-xs font-mono text-ink truncate">
                              {draftData.draftName}
                            </span>
                          </div>
                          {draftData.draftUrl && (
                            <a
                              href={draftData.draftUrl}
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
                      ) : (
                        <p className="text-xs text-muted">
                          Mahasiswa belum mengunggah berkas PDF draf {isBab45 ? 'Bab 4-5' : 'Bab 1-3'}.
                        </p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-md bg-canvas border border-hairline space-y-2">
                      <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                        Status Validasi Paralel ({gatewayLabel})
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted">Dosen Wali:</span>
                          <StatusBadge
                            variant={draftData.waliValid ? 'valid' : isRework ? 'rejected' : 'waiting'}
                            label={draftData.waliValid ? 'Tervalidasi' : isRework ? 'Revisi' : 'Menunggu'}
                          />
                        </div>
                        <div className="flex items-center gap-1.5 text-xs">
                          <span className="text-muted">Dospem Lain:</span>
                          <StatusBadge
                            variant={draftData.dospemValid ? 'valid' : isRework ? 'rejected' : 'waiting'}
                            label={draftData.dospemValid ? 'Tervalidasi' : isRework ? 'Revisi' : 'Menunggu'}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                        Log Bimbingan Digital ({logs.length} entri)
                      </h3>
                      <span className="text-xs text-subtle">
                        Kontrol PP4: input wajib &lt;= 3 hari pasca-bimbingan
                      </span>
                    </div>

                    {logs.length === 0 ? (
                      <p className="text-xs text-muted p-3 rounded-md bg-canvas border border-hairline">
                        Belum ada log bimbingan tercatat untuk tahap ini.
                      </p>
                    ) : (
                      <div className="overflow-x-auto border border-hairline rounded-md">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-elevated border-b border-hairline text-muted font-label">
                              <th scope="col" className="px-3 py-2 font-medium">Tgl Bimbingan</th>
                              <th scope="col" className="px-3 py-2 font-medium">Tgl Input</th>
                              <th scope="col" className="px-3 py-2 font-medium">Ketepatan</th>
                              <th scope="col" className="px-3 py-2 font-medium">Materi & Catatan</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-hairline bg-surface">
                            {logs.map((log) => (
                              <tr key={log.id}>
                                <td className="px-3 py-2 font-mono tabular-nums text-ink whitespace-nowrap">
                                  {log.tanggalBimbingan}
                                </td>
                                <td className="px-3 py-2 font-mono tabular-nums text-muted whitespace-nowrap">
                                  {log.tanggalInput} ({log.selisihHari} hr)
                                </td>
                                <td className="px-3 py-2 whitespace-nowrap">
                                  <StatusBadge
                                    variant={log.tepatWaktu ? 'valid' : 'rejected'}
                                    label={log.tepatWaktu ? 'Tepat Waktu' : 'Melebihi Batas'}
                                  />
                                </td>
                                <td className="px-3 py-2 text-ink">
                                  <p>{log.materi}</p>
                                  {log.catatanDosen && (
                                    <p className="text-muted mt-0.5">Catatan: {log.catatanDosen}</p>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {isRework && (
                    <div
                      role="alert"
                      className="p-3.5 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning"
                    >
                      <p className="font-label font-semibold">Menunggu Unggah Ulang Draf Mahasiswa</p>
                      <p className="mt-0.5">
                        Catatan revisi: {draftData.revisiCatatan || 'Perlu perbaikan sesuai masukan pembimbing.'}
                      </p>
                    </div>
                  )}

                  {myValid && !isRework && (
                    <div className="flex items-center gap-2 p-3 rounded-md bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                      <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        Anda ({roleLabel}) sudah memberikan One-Click Validation untuk {tahap}. Menunggu pasangan pembimbing.
                      </span>
                    </div>
                  )}

                  {hasDraft && !isRework && !myValid && (
                    <div
                      className="pt-3 border-t border-hairline space-y-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div>
                        <label
                          htmlFor={`catatan-bimbingan-${caseItem.id}`}
                          className="block text-xs font-label font-medium text-ink mb-1"
                        >
                          Catatan Revisi (wajib diisi jika meminta revisi draf)
                        </label>
                        <textarea
                          id={`catatan-bimbingan-${caseItem.id}`}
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
                          placeholder="Berikan catatan perbaikan untuk draf mahasiswa..."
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
                          disabled={submittingKey !== null}
                          onClick={() => handleValidate(caseItem, tahap, true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors duration-150"
                        >
                          <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {submittingKey === `${caseItem.id}-valid`
                              ? 'Memvalidasi...'
                              : 'One-Click Validation'}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={submittingKey !== null}
                          onClick={() => handleValidate(caseItem, tahap, false)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md border border-amber-200 bg-semantic-warning-bg text-semantic-warning hover:bg-amber-100 text-[13px] font-label font-medium disabled:opacity-60 transition-colors duration-150"
                        >
                          <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                          <span>
                            {submittingKey === `${caseItem.id}-revisi`
                              ? 'Mengirim...'
                              : 'Minta Revisi'}
                          </span>
                        </button>
                      </div>
                    </div>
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
                Ringkasan Progres Mahasiswa Lainnya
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

export default ValidasiBimbingan;
