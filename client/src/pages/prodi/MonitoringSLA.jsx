import { Activity, CheckCircle2, Cpu } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BPMN_STAGES, STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SLACountdown } from '../../components/common/SLACountdown';
import { SkeletonTable } from '../../components/common/SkeletonBlock';

const PP_CONTROLS = [
  {
    code: 'PP1',
    title: 'Eliminasi Upload Manual Prasyarat',
    principle: 'Eliminate & Integrate',
    check: (c) => Boolean(c.apiValidation?.validated),
    activeDesc: 'API SIAKAD & Perpus tervalidasi',
  },
  {
    code: 'PP2',
    title: 'Standardisasi Ekuivalensi MBKM',
    principle: 'Standardize & Simplify',
    check: (c) => (c.jalur === 'MBKM Riset' ? Boolean(c.mbkm?.prodiApproved) : true),
    activeDesc: 'Jalur reguler/MBKM terstandar',
  },
  {
    code: 'PP3',
    title: '1 Form Terpadu & Approval AND1 + SLA',
    principle: 'Simplify & Parallelize',
    check: (c) => Boolean(c.formApproval?.submitted),
    activeDesc: 'AND1 paralel + SLA 3x24 jam',
  },
  {
    code: 'PP4',
    title: 'Kontrol Log Bimbingan <= 3 Hari',
    principle: 'Control',
    check: (c) =>
      (c.bimbinganLogs || []).length > 0 &&
      (c.bimbinganLogs || []).every((l) => l.tepatWaktu),
    activeDesc: '100% log tepat waktu',
  },
  {
    code: 'PP5',
    title: 'Auto-Scheduling Ujian Bebas Bentrok',
    principle: 'Automate',
    check: (c) => (c.ujianSessions || []).length > 0,
    activeDesc: 'Slot otomatis tanpa overlap',
  },
  {
    code: 'PP6',
    title: 'Revisi Paperless & Cek Plagiasi API',
    principle: 'Eliminate & Control',
    check: (c) => Number(c.external?.plagiasiPct ?? 100) <= 20,
    activeDesc: 'Plagiasi <= 20% & bebas cetak',
  },
  {
    code: 'PP7',
    title: 'Draft Nilai Wajib & SLA Pengesahan 3 Hari',
    principle: 'Control & Parallelize',
    check: (c) =>
      (c.ujianSessions || []).some(
        (u) =>
          u.jenis === 'SIDANG' &&
          u.draftNilaiWali !== null &&
          u.draftNilaiPenguji !== null
      ) || c.currentStage === 'COMPLETED',
    activeDesc: 'Draft nilai PP7 terkunci',
  },
];

function getGuidanceStats(caseItem) {
  const logs = caseItem.bimbinganLogs || [];
  if (logs.length === 0) {
    return { total: 0, timely: 0, pct: null };
  }
  const timely = logs.filter((l) => l.tepatWaktu).length;
  return {
    total: logs.length,
    timely,
    pct: Math.round((timely / logs.length) * 100),
  };
}

function getStageLabel(currentStage) {
  if (currentStage === 'COMPLETED') return 'Selesai (COMPLETED)';
  const found = BPMN_STAGES.find((s) => s.key === currentStage);
  return found ? `${found.number}. ${found.label}` : currentStage;
}

export function MonitoringSLA() {
  const { cases, activeCaseId, loading, selectCase } = useAuth();

  const totalLogs = cases.reduce((acc, c) => acc + (c.bimbinganLogs || []).length, 0);
  const timelyLogs = cases.reduce(
    (acc, c) => acc + (c.bimbinganLogs || []).filter((l) => l.tepatWaktu).length,
    0
  );
  const timelyPct = totalLogs > 0 ? Math.round((timelyLogs / totalLogs) * 100) : 100;
  const activeSlaCount = cases.filter(
    (c) =>
      (c.currentStage === 'FORM_APPROVAL' && c.formApproval?.slaDeadline) ||
      (c.currentStage === 'FINAL_GRADING' && c.finalGrading?.slaDeadline)
  ).length;
  const blockedOrReworkCount = cases.filter((c) =>
    ['GATEWAY_BLOCKED', 'REWORK_REQUIRED'].includes(c.stageStatus)
  ).length;

  return (
    <AppShell
      title="Monitoring SLA & Kontrol Proses (PP1 - PP7)"
      subtitle="Pantauan kepatuhan SLA lintas mahasiswa, ketepatan waktu log bimbingan, serta indikator otomasi BPI."
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface border border-hairline rounded-lg p-4 shadow-subtle">
            <p className="text-xs font-label text-muted">Total Kasus Aktif</p>
            <p className="text-2xl font-heading font-semibold text-ink mt-1 font-mono tabular-nums">
              {cases.length}
            </p>
            <p className="text-xs text-subtle mt-0.5">Mahasiswa Teknik Informatika</p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4 shadow-subtle">
            <p className="text-xs font-label text-muted">Ketepatan Log Bimbingan</p>
            <p className="text-2xl font-heading font-semibold text-semantic-success mt-1 font-mono tabular-nums">
              {timelyPct}%
            </p>
            <p className="text-xs text-subtle mt-0.5">
              {timelyLogs}/{totalLogs} entri &lt;= 3 hari
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4 shadow-subtle">
            <p className="text-xs font-label text-muted">Timer SLA Berjalan</p>
            <p className="text-2xl font-heading font-semibold text-utm mt-1 font-mono tabular-nums">
              {activeSlaCount}
            </p>
            <p className="text-xs text-subtle mt-0.5">AND1 Form / AND6 Nilai</p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4 shadow-subtle">
            <p className="text-xs font-label text-muted">Gateway Terblokir / Revisi</p>
            <p className="text-2xl font-heading font-semibold text-semantic-warning mt-1 font-mono tabular-nums">
              {blockedOrReworkCount}
            </p>
            <p className="text-xs text-subtle mt-0.5">Loop kontrol aktif</p>
          </div>
        </div>

        <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-heading font-semibold text-ink flex items-center gap-2">
              <Activity className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Tabel Monitoring SLA & Status Workflow Lintas Mahasiswa</span>
            </h2>
            <span className="text-xs text-muted">Klik baris untuk inspeksi dossier</span>
          </div>

          {loading && cases.length === 0 ? (
            <SkeletonTable rows={3} />
          ) : cases.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas border border-hairline text-center">
              <p className="text-sm font-heading font-semibold text-ink">
                Belum ada antrean aktif kasus skripsi
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Mahasiswa</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Tahap BPMN</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">SLA Aktif</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Bimbingan &lt;= 3 Hr</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Indikator PP1-PP7</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {cases.map((c) => {
                    const isSelected = String(activeCaseId) === String(c.id);
                    const statusMeta = STAGE_STATUS_META[c.stageStatus] || STAGE_STATUS_META.ACTIVE;
                    const gStats = getGuidanceStats(c);
                    const slaIso =
                      c.currentStage === 'FORM_APPROVAL'
                        ? c.formApproval?.slaDeadline
                        : c.currentStage === 'FINAL_GRADING'
                          ? c.finalGrading?.slaDeadline
                          : null;

                    return (
                      <tr
                        key={c.id}
                        onClick={() => selectCase(c.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-utm-soft/60' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="px-3.5 py-3">
                          <p className="font-heading font-semibold text-ink whitespace-nowrap">
                            {c.mahasiswa?.name}
                          </p>
                          <p className="font-mono tabular-nums text-xs text-muted">
                            {c.mahasiswa?.nim} ({c.jalur})
                          </p>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap font-medium text-ink">
                          {getStageLabel(c.currentStage)}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {slaIso ? (
                            <SLACountdown deadlineIso={slaIso} compact />
                          ) : (
                            <span className="text-subtle font-mono">-</span>
                          )}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          {gStats.total === 0 ? (
                            <span className="text-subtle">Belum ada log</span>
                          ) : (
                            <StatusBadge
                              variant={gStats.pct === 100 ? 'valid' : 'waiting'}
                              label={`${gStats.timely}/${gStats.total} (${gStats.pct}%)`}
                            />
                          )}
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-wrap gap-1">
                            {PP_CONTROLS.map((pp) => {
                              const ok = pp.check(c);
                              return (
                                <span
                                  key={pp.code}
                                  title={`${pp.code}: ${pp.title}`}
                                  className={`px-1.5 py-0.5 rounded-sm text-xs font-mono font-semibold border ${
                                    ok
                                      ? 'bg-semantic-success-bg text-semantic-success border-emerald-200'
                                      : 'bg-elevated text-subtle border-hairline'
                                  }`}
                                >
                                  {pp.code}
                                </span>
                              );
                            })}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
          <div className="flex items-center gap-2">
            <Cpu className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-[15px] font-heading font-semibold text-ink">
              Matriks Otomasi Pain Point (PP1 - PP7)
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {PP_CONTROLS.map((pp) => {
              const activeCount = cases.filter((c) => pp.check(c)).length;
              return (
                <div
                  key={pp.code}
                  className="p-3 rounded-md bg-canvas border border-hairline flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="px-1.5 py-0.5 rounded-sm bg-utm-soft text-utm font-mono text-xs font-semibold">
                        {pp.code}
                      </span>
                      <p className="text-xs font-heading font-semibold text-ink">{pp.title}</p>
                    </div>
                    <p className="text-xs text-muted">
                      Prinsip BPI: {pp.principle} | {pp.activeDesc}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-mono tabular-nums text-semantic-success shrink-0">
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {activeCount}/{cases.length}
                    </span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default MonitoringSLA;
