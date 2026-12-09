import { Activity } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { BPMN_STAGES, STAGE_STATUS_META, getDisplayStageNumber } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonTable } from '../../components/common/SkeletonBlock';

function getStageLabel(currentStage) {
  if (currentStage === 'COMPLETED') return 'Selesai';
  const num = getDisplayStageNumber(currentStage);
  const found = BPMN_STAGES.find((s) => s.number === num);
  return found ? `${found.number}. ${found.label}` : currentStage;
}

export function MonitoringSLA() {
  const { cases, activeCaseId, loading, selectCase } = useAuth();

  const readyToScheduleCount = cases.reduce(
    (acc, c) =>
      acc + (c.ujianSessions || []).filter((s) => s.status === 'READY_TO_SCHEDULE').length,
    0
  );
  const pendingAccCount = cases.reduce(
    (acc, c) => acc + (c.ujianSessions || []).filter((s) => s.status === 'PENDING_ACC').length,
    0
  );
  const completedCount = cases.filter((c) => c.currentStage === 'COMPLETED').length;

  return (
    <AppShell
      title="Pantau Progres Skripsi"
      subtitle="Ringkasan progres seluruh mahasiswa dari pengajuan judul hingga nilai akhir."
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Total Mahasiswa</p>
            <p className="text-2xl font-heading font-semibold text-ink mt-1 font-mono tabular-nums">
              {cases.length}
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Menunggu ACC Sempro</p>
            <p className="text-2xl font-heading font-semibold text-semantic-warning mt-1 font-mono tabular-nums">
              {pendingAccCount}
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Siap Dijadwalkan</p>
            <p className="text-2xl font-heading font-semibold text-utm mt-1 font-mono tabular-nums">
              {readyToScheduleCount}
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Selesai</p>
            <p className="text-2xl font-heading font-semibold text-semantic-success mt-1 font-mono tabular-nums">
              {completedCount}
            </p>
          </div>
        </div>

        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[15px] font-heading font-semibold text-ink flex items-center gap-2">
              <Activity className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Progres Mahasiswa</span>
            </h2>
          </div>

          {loading && cases.length === 0 ? (
            <SkeletonTable rows={3} />
          ) : cases.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas text-center text-sm text-muted">
              Belum ada data mahasiswa terdaftar.
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Mahasiswa</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Jalur</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Tahap Saat Ini</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Pembimbing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {cases.map((c) => {
                    const isSelected = String(activeCaseId) === String(c.id);
                    const statusMeta = STAGE_STATUS_META[c.stageStatus] || STAGE_STATUS_META.ACTIVE;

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
                          <p className="font-mono tabular-nums text-muted">{c.mahasiswa?.nim}</p>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap text-ink">{c.jalur}</td>
                        <td className="px-3.5 py-3 whitespace-nowrap font-medium text-ink">
                          {getStageLabel(c.currentStage)}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </td>
                        <td className="px-3.5 py-3 text-muted">
                          {c.dosenWali?.name || '-'} · {c.dospemLain?.name || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default MonitoringSLA;
