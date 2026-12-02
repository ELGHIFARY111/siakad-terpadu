import * as Tabs from '@radix-ui/react-tabs';
import { Activity, Cpu, FileCheck2, ShieldAlert, UserCheck } from 'lucide-react';
import { STAGE_STATUS_META } from '../../constants/workflow';
import { SLACountdown } from '../common/SLACountdown';
import { SkeletonCard } from '../common/SkeletonBlock';
import { StatusBadge } from '../common/StatusBadge';

function formatLogTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function DossierAuditRail({ activeCase, loading = false, className = '' }) {
  if (loading && !activeCase) {
    return (
      <aside
        aria-label="Ringkasan Berkas dan Log Otomasi"
        className={`space-y-4 ${className}`}
      >
        <SkeletonCard lines={4} />
        <SkeletonCard lines={3} />
      </aside>
    );
  }

  if (!activeCase) {
    return (
      <aside
        aria-label="Ringkasan Berkas dan Log Otomasi"
        className={`bg-surface border border-hairline rounded-lg p-5 ${className}`}
      >
        <p className="text-sm font-label font-medium text-ink">
          Belum ada kasus mahasiswa dipilih
        </p>
        <p className="text-xs text-muted mt-1">
          Pilih mahasiswa pada pemilih kasus di bilah atas untuk melihat status BPMN dan log otomasi.
        </p>
      </aside>
    );
  }

  const statusMeta =
    STAGE_STATUS_META[activeCase.stageStatus] || STAGE_STATUS_META.ACTIVE;
  const external = activeCase.external || {};
  const auditLogs = [...(activeCase.auditLogs || [])].sort(
    (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  );

  const activeSlaDeadline =
    activeCase.currentStage === 'FORM_APPROVAL'
      ? activeCase.formApproval?.slaDeadline
      : activeCase.currentStage === 'FINAL_GRADING'
        ? activeCase.finalGrading?.slaDeadline
        : null;

  const activeSlaLabel =
    activeCase.currentStage === 'FINAL_GRADING'
      ? 'SLA Pengesahan Nilai'
      : 'SLA Persetujuan Form';

  return (
    <aside
      aria-label="Ringkasan Berkas dan Log Otomasi"
      className={`bg-surface border border-hairline rounded-lg overflow-hidden ${className}`}
    >
      <Tabs.Root defaultValue="summary">
        <Tabs.List
          aria-label="Panel Dossier dan Log Otomasi"
          className="grid grid-cols-2 bg-elevated border-b border-hairline p-1 gap-1"
        >
          <Tabs.Trigger
            value="summary"
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm text-xs font-label font-medium text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
          >
            <FileCheck2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Ringkasan</span>
          </Tabs.Trigger>
          <Tabs.Trigger
            value="audit"
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-sm text-xs font-label font-medium text-muted data-[state=active]:bg-surface data-[state=active]:text-utm data-[state=active]:shadow-subtle transition-colors duration-150"
          >
            <Activity className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Log Otomasi</span>
            <span className="px-1.5 py-0.5 rounded-sm bg-utm-soft text-utm font-mono tabular-nums text-xs font-semibold">
              {auditLogs.length}
            </span>
          </Tabs.Trigger>
        </Tabs.List>

        <Tabs.Content value="summary" className="p-3.5 space-y-3.5">
          <div className="space-y-2 pb-3 border-b border-hairline">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-label text-muted">Mahasiswa Aktif</p>
                <h2 className="text-[15px] font-heading font-semibold text-ink truncate">
                  {activeCase.mahasiswa?.name || '-'}
                </h2>
                <p className="text-xs font-mono tabular-nums text-muted">
                  {activeCase.mahasiswa?.nim || '-'}
                </p>
              </div>
              <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
            </div>

            <p className="text-xs text-muted pt-0.5">
              <span className="font-medium text-ink">{activeCase.jalur || 'Reguler'}</span>
              {' · '}
              <span className="font-mono tabular-nums">
                Tahap {activeCase.stageNumber || 1}/8
              </span>
            </p>

            {activeSlaDeadline && (
              <div className="pt-1">
                <SLACountdown deadlineIso={activeSlaDeadline} label={activeSlaLabel} />
              </div>
            )}
          </div>

          <div className="space-y-2 pb-3 border-b border-hairline">
            <h3 className="text-xs font-label font-semibold uppercase tracking-wide text-muted flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Pembimbing & Penguji</span>
            </h3>
            <dl className="space-y-2 text-xs">
              <div>
                <dt className="text-subtle">
                  Dosen Wali ({activeCase.posisiWali || 'Dospem 1'})
                </dt>
                <dd className="font-medium text-ink">
                  {activeCase.dosenWali?.name || 'Belum ditetapkan'}
                </dd>
              </div>
              <div>
                <dt className="text-subtle">Dospem Pendamping</dt>
                <dd className="font-medium text-ink flex items-center justify-between gap-2">
                  <span className="truncate">
                    {activeCase.dospemLain?.name || 'Belum dipilih'}
                  </span>
                  {activeCase.dospemLain && (
                    <span className="font-mono tabular-nums text-xs px-1.5 py-0.5 rounded-sm bg-elevated text-muted shrink-0">
                      {activeCase.dospemLain.kuotaTerpakai ?? 0}/{activeCase.dospemLain.kuotaMaks ?? 10}
                    </span>
                  )}
                </dd>
              </div>
              <div>
                <dt className="text-subtle">Dosen Penguji</dt>
                <dd className="font-medium text-ink">
                  {activeCase.penguji?.name || 'Menunggu penjadwalan'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-label font-semibold uppercase tracking-wide text-muted flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Telemetri API SIAKAD & Perpus</span>
            </h3>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-sm bg-canvas">
                <p className="text-muted">Total SKS</p>
                <p className="font-mono tabular-nums font-semibold text-ink mt-0.5">
                  {external.sksTotal ?? 0} SKS
                </p>
              </div>
              <div className="p-2.5 rounded-sm bg-canvas">
                <p className="text-muted">Plagiasi</p>
                <p
                  className={`font-mono tabular-nums font-semibold mt-0.5 ${
                    (external.plagiasiPct ?? 0) <= 20
                      ? 'text-semantic-success'
                      : 'text-semantic-danger'
                  }`}
                >
                  {external.plagiasiPct ?? 0}%
                </p>
              </div>
              <div className="p-2.5 rounded-sm bg-canvas">
                <p className="text-muted mb-1">KRS Skripsi</p>
                <StatusBadge
                  variant={external.krsSkripsiAktif ? 'valid' : 'rejected'}
                  label={external.krsSkripsiAktif ? 'Aktif' : 'Nonaktif'}
                />
              </div>
              <div className="p-2.5 rounded-sm bg-canvas">
                <p className="text-muted mb-1">Bebas Perpus</p>
                <StatusBadge
                  variant={external.bebasPerpus ? 'valid' : 'rejected'}
                  label={external.bebasPerpus ? 'Bebas' : 'Tunggakan'}
                />
              </div>
            </div>
            {activeCase.apiValidation?.failReason && (
              <div className="flex items-start gap-2 p-2.5 rounded-sm bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{activeCase.apiValidation.failReason}</span>
              </div>
            )}
          </div>
        </Tabs.Content>

        <Tabs.Content value="audit" className="p-4">
          {auditLogs.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center">
              Belum ada aktivitas otomasi tercatat untuk kasus ini.
            </p>
          ) : (
            <ol className="divide-y divide-hairline max-h-[540px] overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <li
                  key={log.id}
                  className="py-3 first:pt-0 last:pb-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-label font-semibold text-ink truncate">
                      {log.actorName || log.actorRole}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted shrink-0">
                      {formatLogTime(log.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-muted leading-relaxed">{log.message}</p>
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {log.bpmnElement && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-utm-soft text-utm text-xs font-mono">
                        {log.bpmnElement}
                      </span>
                    )}
                    {log.bpiPrinciple && (
                      <span className="px-1.5 py-0.5 rounded-sm bg-elevated text-ink text-xs font-label font-medium">
                        BPI: {log.bpiPrinciple}
                      </span>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Tabs.Content>
      </Tabs.Root>
    </aside>
  );
}

export default DossierAuditRail;
