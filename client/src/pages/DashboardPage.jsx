import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { SkeletonCard } from '../components/common/SkeletonBlock';
import { useAuth } from '../context/AuthContext';
import {
  BPMN_STAGES,
  ROLE_MAP,
  STAGE_STATUS_META,
  getDisplayStageNumber,
} from '../constants/workflow';

function getStageLabel(stageKey) {
  if (stageKey === 'COMPLETED') return 'Selesai';
  const num = getDisplayStageNumber(stageKey);
  const stage = BPMN_STAGES.find((item) => item.number === num);
  return stage ? `${stage.number}. ${stage.label}` : stageKey;
}

function getStudentNextRoute(caseItem) {
  if (!caseItem) return '/mahasiswa/pengajuan';
  const stageMap = {
    INITIATION: '/mahasiswa/pengajuan',
    API_VALIDATION: '/mahasiswa/pengajuan',
    FORM_APPROVAL: '/mahasiswa/pengajuan',
    BAB13_GUIDANCE: '/mahasiswa/bimbingan',
    SEMPRO: '/mahasiswa/ujian',
    BAB45_RESEARCH: '/mahasiswa/bimbingan',
    SIDANG: '/mahasiswa/ujian',
    FINAL_GRADING: '/mahasiswa/revisi-akhir',
    COMPLETED: '/mahasiswa/revisi-akhir',
  };
  return stageMap[caseItem.currentStage] || '/mahasiswa/pengajuan';
}

function buildRoleNextAction(role, activeCase, cases, notifications = []) {
  if (role === 'mahasiswa') {
    if (!activeCase) {
      return {
        title: 'Pilih Kasus Mahasiswa',
        description: 'Pilih mahasiswa di bagian atas untuk melihat progres skripsi.',
        ctaLabel: 'Buka Pengajuan Skripsi',
        route: '/mahasiswa/pengajuan',
        badgeVariant: 'neutral',
        badgeLabel: 'Menunggu Pilihan',
      };
    }

    const stage = activeCase.currentStage;
    const status = activeCase.stageStatus;
    const route = getStudentNextRoute(activeCase);
    const sempro = [...(activeCase.ujianSessions || [])]
      .reverse()
      .find((s) => s.jenis === 'SEMPRO');
    const sidang = [...(activeCase.ujianSessions || [])]
      .reverse()
      .find((s) => s.jenis === 'SIDANG');

    if (
      stage === 'INITIATION' &&
      activeCase.jalur === 'MBKM Riset' &&
      activeCase.mbkm?.rubrikAutoOk &&
      !activeCase.mbkm?.prodiApproved
    ) {
      return {
        title: 'Menunggu Pengesahan MBKM oleh Prodi',
        description: `Laporan ${activeCase.mbkm.fileName || 'MBKM'} sudah dikirim dan menunggu persetujuan Prodi.`,
        ctaLabel: 'Lihat Status Pengajuan',
        route,
        badgeVariant: 'waiting',
        badgeLabel: 'Menunggu Prodi',
      };
    }

    if (stage === 'SEMPRO' && sempro?.status === 'PENDING_ACC') {
      return {
        title: 'Pengajuan Sempro Menunggu ACC Pembimbing',
        description: 'Proposal Anda sedang ditinjau dosen pembimbing untuk ACC sebelum dijadwalkan Prodi.',
        ctaLabel: 'Pantau Status ACC',
        route,
        badgeVariant: 'waiting',
        badgeLabel: 'Menunggu ACC',
      };
    }

    if (
      (stage === 'SEMPRO' && sempro?.status === 'READY_TO_SCHEDULE') ||
      (stage === 'SIDANG' && sidang?.status === 'READY_TO_SCHEDULE')
    ) {
      return {
        title: 'Sudah Terdaftar — Menunggu Jadwal Ruangan Prodi',
        description: 'Prodi akan menetapkan ruangan, tanggal, dan penguji setelah seluruh pendaftar terkumpul.',
        ctaLabel: 'Lihat Status Jadwal',
        route,
        badgeVariant: 'info',
        badgeLabel: 'Antrean Jadwal',
      };
    }

    if (status === 'REWORK_REQUIRED' || sempro?.status === 'REJECTED_ACC') {
      return {
        title: `Perbaikan Diperlukan pada ${getStageLabel(stage)}`,
        description: 'Pembimbing atau penguji meminta revisi berkas. Silakan perbarui pengajuan Anda.',
        ctaLabel: 'Perbaiki Sekarang',
        route,
        badgeVariant: 'waiting',
        badgeLabel: 'Perlu Perbaikan',
      };
    }

    if (stage === 'COMPLETED') {
      return {
        title: 'Skripsi Selesai & Nilai Diterbitkan',
        description: `Nilai akhir ${activeCase.finalGrading?.nilaiAkhirHuruf || '-'} (${activeCase.finalGrading?.nilaiAkhirAngka ?? '-'}) telah disahkan.`,
        ctaLabel: 'Lihat Lembar Pengesahan',
        route,
        badgeVariant: 'valid',
        badgeLabel: 'Selesai',
      };
    }

    return {
      title: `Tahap Aktif: ${getStageLabel(stage)}`,
      description: `Lanjutkan proses skripsi ${activeCase.mahasiswa?.name} (${activeCase.jalur}).`,
      ctaLabel: 'Buka Tahap Aktif',
      route,
      badgeVariant: status === 'WAITING_GATEWAY' ? 'waiting' : 'info',
      badgeLabel: STAGE_STATUS_META[status]?.label || 'Aktif',
    };
  }

  if (notifications.length > 0) {
    const first = notifications[0];
    return {
      title:
        notifications.length === 1
          ? first.title
          : `${notifications.length} Pengajuan Mahasiswa Menunggu Tindakan Anda`,
      description: first.message,
      ctaLabel: 'Tinjau Pengajuan',
      route: first.route,
      badgeVariant: 'waiting',
      badgeLabel: `${notifications.length} Notifikasi`,
    };
  }

  const homeRoute = ROLE_MAP[role]?.homeRoute || '/dashboard';
  return {
    title: 'Semua Pengajuan Terkendali',
    description: 'Belum ada pengajuan mahasiswa baru yang menunggu tindakan Anda saat ini.',
    ctaLabel: 'Buka Ruang Kerja',
    route: homeRoute,
    badgeVariant: 'valid',
    badgeLabel: 'Terkendali',
  };
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, cases, activeCase, notifications = [], loading, selectCase, refreshCases } = useAuth();

  const roleKey = user?.role || 'mahasiswa';
  const roleMeta = ROLE_MAP[roleKey] || ROLE_MAP.mahasiswa;

  const telemetry = useMemo(() => {
    const total = cases.length;
    const completed = cases.filter((c) => c.currentStage === 'COMPLETED').length;
    const waitingGateway = cases.filter((c) => c.stageStatus === 'WAITING_GATEWAY').length;
    const attentionNeeded = cases.filter(
      (c) => c.stageStatus === 'GATEWAY_BLOCKED' || c.stageStatus === 'REWORK_REQUIRED'
    ).length;

    return {
      total,
      completed,
      waitingGateway,
      attentionNeeded,
    };
  }, [cases]);

  const nextAction = useMemo(
    () => buildRoleNextAction(roleKey, activeCase, cases, notifications),
    [roleKey, activeCase, cases, notifications]
  );

  const handleSelectAndGo = async (caseItem) => {
    await selectCase(caseItem.id);
    toast.success(`Mahasiswa aktif: ${caseItem.mahasiswa?.name}`);
    if (roleKey === 'mahasiswa') {
      navigate(getStudentNextRoute(caseItem));
    }
  };

  return (
    <AppShell
      title="Ringkasan Portal"
      subtitle={`Ruang kerja ${roleMeta.laneLabel} untuk memantau dan menindaklanjuti skripsi mahasiswa.`}
      hideAuditRail
    >
      {loading && cases.length === 0 ? (
        <div className="space-y-4">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={5} />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Focused Next-Action Card */}
          <section
            aria-label="Tindakan Berikutnya"
            className="bg-surface border border-hairline rounded-lg p-5 space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
                <h2 className="text-lg font-heading font-semibold text-ink">
                  {nextAction.title}
                </h2>
                <p className="text-sm text-muted max-w-2xl leading-relaxed">
                  {nextAction.description}
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <StatusBadge variant={nextAction.badgeVariant} label={nextAction.badgeLabel} />
                </div>
              </div>

              <Link
                to={nextAction.route}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors shrink-0"
              >
                <span>{nextAction.ctaLabel}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            {activeCase && (
              <div className="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-3 text-xs text-muted">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>
                    Mahasiswa Fokus:{' '}
                    <strong className="font-semibold text-ink">
                      {activeCase.mahasiswa?.name}
                    </strong>{' '}
                    (<span className="font-mono tabular-nums">{activeCase.mahasiswa?.nim}</span>)
                  </span>
                  <span>
                    Jalur: <strong className="text-ink">{activeCase.jalur}</strong>
                  </span>
                  <span>
                    Pembimbing: <strong className="text-ink">{activeCase.dosenWali?.name}</strong> &{' '}
                    <strong className="text-ink">{activeCase.dospemLain?.name}</strong>
                  </span>
                </div>
                <span className="font-mono tabular-nums text-subtle">
                  {getStageLabel(activeCase.currentStage)}
                </span>
              </div>
            )}
          </section>

          {/* Compact Notification List when user has multiple pending items */}
          {notifications.length > 0 && roleKey !== 'mahasiswa' && (
            <section
              aria-label="Notifikasi Pengajuan Masuk"
              className="bg-surface border border-hairline rounded-lg overflow-hidden"
            >
              <div className="px-5 py-3 border-b border-hairline flex items-center gap-2 bg-canvas">
                <Bell className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-sm font-heading font-semibold text-ink">
                  Pengajuan Mahasiswa Masuk ({notifications.length})
                </h2>
              </div>
              <ul className="divide-y divide-hairline">
                {notifications.map((notif) => (
                  <li
                    key={notif.id}
                    className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-canvas"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-label font-semibold text-utm">
                          {notif.title}
                        </span>
                        <span className="px-1.5 py-0.5 rounded-sm bg-utm-soft text-utm text-[11px] font-label">
                          {notif.badge}
                        </span>
                      </div>
                      <p className="text-xs text-muted">{notif.message}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (notif.caseId) await selectCase(notif.caseId);
                        navigate(notif.route);
                      }}
                      className="px-3 py-1.5 rounded-md bg-utm hover:bg-utm-hover text-white text-xs font-label font-medium shrink-0"
                    >
                      Buka
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Compact Status Summary Strip */}
          <section
            aria-label="Ringkasan Status Kasus"
            className="grid grid-cols-2 sm:grid-cols-4 gap-3"
          >
            <div className="bg-surface border border-hairline rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted font-label">
                <Users className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <span>Total Kasus</span>
              </div>
              <p className="mt-1.5 text-xl font-heading font-semibold font-mono tabular-nums text-ink">
                {telemetry.total}
              </p>
            </div>
            <div className="bg-surface border border-hairline rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted font-label">
                <Activity className="w-3.5 h-3.5 text-semantic-warning" strokeWidth={1.75} aria-hidden="true" />
                <span>Menunggu Gate</span>
              </div>
              <p className="mt-1.5 text-xl font-heading font-semibold font-mono tabular-nums text-ink">
                {telemetry.waitingGateway}
              </p>
            </div>
            <div className="bg-surface border border-hairline rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted font-label">
                <ShieldAlert className="w-3.5 h-3.5 text-semantic-danger" strokeWidth={1.75} aria-hidden="true" />
                <span>Perlu Perbaikan</span>
              </div>
              <p className="mt-1.5 text-xl font-heading font-semibold font-mono tabular-nums text-ink">
                {telemetry.attentionNeeded}
              </p>
            </div>
            <div className="bg-surface border border-hairline rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted font-label">
                <CheckCircle2 className="w-3.5 h-3.5 text-semantic-success" strokeWidth={1.75} aria-hidden="true" />
                <span>Selesai</span>
              </div>
              <p className="mt-1.5 text-xl font-heading font-semibold font-mono tabular-nums text-ink">
                {telemetry.completed}
              </p>
            </div>
          </section>

          {/* Active Students List */}
          <section
            aria-label="Daftar Berkas Mahasiswa Terdaftar"
            className="bg-surface border border-hairline rounded-lg overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-hairline flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-heading font-semibold text-ink">
                  Daftar Mahasiswa
                </h2>
                <p className="text-xs text-muted mt-0.5">
                  Pilih mahasiswa untuk menjadikannya fokus aktif di ruang kerja.
                </p>
              </div>
              <button
                type="button"
                onClick={() => refreshCases(true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface hover:border-utm text-xs font-label font-medium text-ink transition-colors disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Segarkan Data</span>
              </button>
            </div>

            {cases.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <Cpu className="w-6 h-6 text-subtle mx-auto" strokeWidth={1.75} aria-hidden="true" />
                <p className="text-sm font-heading font-semibold text-ink">
                  Belum ada data kasus skripsi tersedia
                </p>
              </div>
            ) : (
              <>
                <ul className="md:hidden divide-y divide-hairline">
                  {cases.map((item) => {
                    const isSelected = activeCase?.id === item.id;
                    const statusMeta =
                      STAGE_STATUS_META[item.stageStatus] || STAGE_STATUS_META.ACTIVE;

                    return (
                      <li
                        key={item.id}
                        className={`p-4 space-y-2.5 ${isSelected ? 'bg-utm-soft/45' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-ink truncate">
                              {item.mahasiswa?.name}
                            </p>
                            <p className="text-xs font-mono tabular-nums text-muted">
                              {item.mahasiswa?.nim}
                            </p>
                          </div>
                          <StatusBadge
                            variant={item.jalur === 'MBKM Riset' ? 'info' : 'neutral'}
                            label={item.jalur}
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-label font-semibold text-ink">
                            {getStageLabel(item.currentStage)}
                          </span>
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1">
                          <span className="text-xs text-muted truncate">
                            {item.dosenWali?.name || '-'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSelectAndGo(item)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium shrink-0 transition-colors ${
                              isSelected
                                ? 'bg-utm text-white hover:bg-utm-hover'
                                : 'border border-hairline bg-surface text-ink hover:border-utm hover:text-utm'
                            }`}
                          >
                            <span>
                              {roleKey === 'mahasiswa'
                                ? isSelected
                                  ? 'Buka Tahap'
                                  : 'Pilih & Buka'
                                : isSelected
                                  ? 'Kasus Aktif'
                                  : 'Pilih Kasus'}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-elevated border-b border-hairline text-xs font-label font-semibold text-muted">
                        <th scope="col" className="px-4 py-3">Mahasiswa</th>
                        <th scope="col" className="px-4 py-3">Jalur</th>
                        <th scope="col" className="px-4 py-3">Tahap & Status</th>
                        <th scope="col" className="px-4 py-3">Pembimbing</th>
                        <th scope="col" className="px-4 py-3 text-right">Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline text-sm">
                      {cases.map((item) => {
                        const isSelected = activeCase?.id === item.id;
                        const statusMeta =
                          STAGE_STATUS_META[item.stageStatus] || STAGE_STATUS_META.ACTIVE;

                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              isSelected ? 'bg-utm-soft/45' : 'hover:bg-canvas'
                            }`}
                          >
                            <td className="px-4 py-3 align-top">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-ink">
                                  {item.mahasiswa?.name}
                                </span>
                                {isSelected && (
                                  <StatusBadge variant="info" label="Fokus Aktif" />
                                )}
                              </div>
                              <p className="text-xs font-mono tabular-nums text-muted mt-0.5">
                                {item.mahasiswa?.nim}
                              </p>
                            </td>
                            <td className="px-4 py-3 align-top whitespace-nowrap">
                              <StatusBadge
                                variant={item.jalur === 'MBKM Riset' ? 'info' : 'neutral'}
                                label={item.jalur}
                              />
                            </td>
                            <td className="px-4 py-3 align-top space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-label font-semibold text-ink">
                                  {getStageLabel(item.currentStage)}
                                </span>
                                <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                              </div>
                              {item.judul ? (
                                <p className="text-xs text-muted line-clamp-1 max-w-xs">
                                  {item.judul}
                                </p>
                              ) : item.topik ? (
                                <p className="text-xs text-muted line-clamp-1 max-w-xs">
                                  Topik: {item.topik}
                                </p>
                              ) : null}
                            </td>
                            <td className="px-4 py-3 align-top text-xs text-muted">
                              <p className="text-ink font-medium">{item.dosenWali?.name || '-'}</p>
                              <p className="mt-0.5">{item.dospemLain?.name || '-'}</p>
                            </td>
                            <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => handleSelectAndGo(item)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors ${
                                  isSelected
                                    ? 'bg-utm text-white hover:bg-utm-hover'
                                    : 'border border-hairline bg-surface text-ink hover:border-utm hover:text-utm'
                                }`}
                              >
                                <span>
                                  {roleKey === 'mahasiswa'
                                    ? isSelected
                                      ? 'Buka Tahap'
                                      : 'Pilih & Buka'
                                    : isSelected
                                      ? 'Kasus Aktif'
                                      : 'Pilih Kasus'}
                                </span>
                                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

export default DashboardPage;
