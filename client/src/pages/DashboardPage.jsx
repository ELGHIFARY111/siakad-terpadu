import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppShell } from '../components/layout/AppShell';
import { StatusBadge } from '../components/common/StatusBadge';
import { SLACountdown } from '../components/common/SLACountdown';
import { SkeletonCard } from '../components/common/SkeletonBlock';
import { useAuth } from '../context/AuthContext';
import { BPMN_STAGES, ROLE_MAP, STAGE_STATUS_META } from '../constants/workflow';

function getStageLabel(stageKey) {
  if (stageKey === 'COMPLETED') return '9. Proses Skripsi Selesai';
  const stage = BPMN_STAGES.find((item) => item.key === stageKey);
  return stage ? `${stage.number}. ${stage.label}` : stageKey;
}

function getStudentNextRoute(caseItem) {
  if (!caseItem) return '/mahasiswa/inisiasi';
  const stageMap = {
    INITIATION: '/mahasiswa/inisiasi',
    API_VALIDATION: '/mahasiswa/inisiasi',
    FORM_APPROVAL: '/mahasiswa/form-terpadu',
    BAB13_GUIDANCE: '/mahasiswa/bimbingan',
    SEMPRO: '/mahasiswa/ujian',
    BAB45_RESEARCH: '/mahasiswa/bimbingan',
    SIDANG: '/mahasiswa/ujian',
    FINAL_GRADING: '/mahasiswa/revisi-akhir',
    COMPLETED: '/mahasiswa/revisi-akhir',
  };
  return stageMap[caseItem.currentStage] || '/mahasiswa/inisiasi';
}

function buildRoleNextAction(role, activeCase, cases) {
  if (role === 'mahasiswa') {
    if (!activeCase) {
      return {
        title: 'Pilih Kasus Mahasiswa Aktif',
        description: 'Gunakan pemilih mahasiswa di bilah atas untuk memulai atau memantau progres skripsi.',
        ctaLabel: 'Buka Inisiasi Skripsi',
        route: '/mahasiswa/inisiasi',
        badgeVariant: 'neutral',
        badgeLabel: 'Menunggu Pilihan Kasus',
      };
    }

    const stage = activeCase.currentStage;
    const status = activeCase.stageStatus;
    const route = getStudentNextRoute(activeCase);

    if (stage === 'INITIATION' && activeCase.jalur === 'MBKM Riset' && activeCase.mbkm?.rubrikAutoOk && !activeCase.mbkm?.prodiApproved) {
      return {
        title: 'Menunggu Pengesahan 1-Klik Prodi (MBKM Riset)',
        description: `Laporan konversi ${activeCase.mbkm.fileName || 'MBKM'} sudah lolos rubrik otomatis. Beralih ke peran Prodi untuk menyetujui ekuivalensi dalam 1 klik.`,
        ctaLabel: 'Pantau Status Inisiasi',
        route,
        badgeVariant: 'waiting',
        badgeLabel: 'Menunggu Gate Prodi',
      };
    }

    if (status === 'GATEWAY_BLOCKED') {
      return {
        title: `Gateway Terblokir pada ${getStageLabel(stage)}`,
        description: activeCase.apiValidation?.failReason || 'Terdapat prasyarat SIAKAD, Perpustakaan, atau Plagiasi yang belum terpenuhi.',
        ctaLabel: 'Periksa Kendala Gateway',
        route,
        badgeVariant: 'rejected',
        badgeLabel: 'Terblokir Gateway',
      };
    }

    if (status === 'REWORK_REQUIRED') {
      return {
        title: `Perbaikan Diperlukan pada ${getStageLabel(stage)}`,
        description: 'Dosen pembimbing atau penguji meminta revisi berkas. Perbarui pengajuan atau unggah revisi paperless pada tahap aktif.',
        ctaLabel: 'Tindak Lanjuti Revisi',
        route,
        badgeVariant: 'waiting',
        badgeLabel: 'Perlu Revisi',
      };
    }

    if (stage === 'COMPLETED') {
      return {
        title: 'Proses Skripsi Selesai & Tersinkron SIAKAD',
        description: `Nilai akhir ${activeCase.finalGrading?.nilaiAkhirHuruf || '-'} (${activeCase.finalGrading?.nilaiAkhirAngka ?? '-'}) telah disahkan dengan QR verifikasi ${activeCase.finalGrading?.qrHash || '-'}.`,
        ctaLabel: 'Lihat Sertifikat QR',
        route,
        badgeVariant: 'valid',
        badgeLabel: 'Selesai',
      };
    }

    return {
      title: `Tahap Aktif: ${getStageLabel(stage)}`,
      description: `Lanjutkan pengerjaan ${activeCase.mahasiswa?.name} (${activeCase.jalur}) sesuai alur BPMN To-Be.`,
      ctaLabel: 'Lanjutkan Tahap Aktif',
      route,
      badgeVariant: status === 'WAITING_GATEWAY' ? 'waiting' : 'info',
      badgeLabel: STAGE_STATUS_META[status]?.label || 'Aktif',
    };
  }

  if (role === 'dosen_wali' || role === 'dospem_lain') {
    const isWali = role === 'dosen_wali';
    const pendingForm = cases.filter(
      (c) =>
        c.currentStage === 'FORM_APPROVAL' &&
        c.formApproval?.submitted &&
        (isWali ? c.formApproval.waliApproved === null : c.formApproval.dospemApproved === null)
    );
    const pendingBimbingan = cases.filter(
      (c) =>
        (c.currentStage === 'BAB13_GUIDANCE' &&
          c.bab13?.draftName &&
          (isWali ? !c.bab13.waliValid : !c.bab13.dospemValid)) ||
        (c.currentStage === 'BAB45_RESEARCH' &&
          c.bab45?.draftName &&
          (isWali ? !c.bab45.waliValid : !c.bab45.dospemValid))
    );
    const pendingRevisi = cases.filter((c) => {
      const targetJenis = c.currentStage === 'SEMPRO' ? 'SEMPRO' : c.currentStage === 'SIDANG' ? 'SIDANG' : null;
      if (!targetJenis) return false;
      const revSession = [...(c.ujianSessions || [])]
        .reverse()
        .find((u) => u.jenis === targetJenis && u.status === 'REVISI' && u.revisiFileName);
      if (!revSession) return false;
      return isWali ? !revSession.waliRevOk : !revSession.dospemRevOk;
    });
    const pendingNilai = cases.filter(
      (c) =>
        c.currentStage === 'FINAL_GRADING' &&
        c.finalGrading?.qrHash &&
        (isWali ? !c.finalGrading.nilaiWaliSah : !c.finalGrading.nilaiDospemSah)
    );

    if (pendingForm.length > 0) {
      return {
        title: `${pendingForm.length} Pengajuan 1 Form Terpadu Menunggu Gate AND1`,
        description: `Mahasiswa ${pendingForm.map((c) => c.mahasiswa?.name).join(', ')} menunggu persetujuan paralel Anda.`,
        ctaLabel: 'Buka Antrean Persetujuan Form',
        route: '/dosen/approval',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingForm.length} Antrean Form`,
      };
    }
    if (pendingBimbingan.length > 0) {
      return {
        title: `${pendingBimbingan.length} Draf Bimbingan Menunggu Validasi 1-Klik`,
        description: `Validasi draf Bab 1-3 atau Bab 4-5 untuk ${pendingBimbingan.map((c) => c.mahasiswa?.name).join(', ')}.`,
        ctaLabel: 'Buka Validasi Bimbingan',
        route: '/dosen/bimbingan',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingBimbingan.length} Draf Menunggu`,
      };
    }
    if (pendingRevisi.length > 0) {
      return {
        title: `${pendingRevisi.length} Revisi Paperless Ujian Menunggu Persetujuan`,
        description: 'Periksa dokumen revisi Sempro/Sidang yang telah diunggah mahasiswa.',
        ctaLabel: 'Buka Validasi Revisi',
        route: '/dosen/revisi',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingRevisi.length} Revisi Menunggu`,
      };
    }
    if (pendingNilai.length > 0) {
      return {
        title: `${pendingNilai.length} Pengesahan Nilai Akhir (AND6) Menunggu`,
        description: 'Sahkan nilai akhir sebelum batas SLA 3 hari berakhir.',
        ctaLabel: 'Buka Pengesahan Nilai',
        route: '/dosen/nilai',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingNilai.length} Nilai Menunggu`,
      };
    }
    return {
      title: 'Seluruh Antrean Pembimbing Terkendali',
      description: 'Tidak ada berkas yang tertahan pada antrean Anda saat ini. Pantau progres mahasiswa melalui daftar di bawah.',
      ctaLabel: 'Lihat Ruang Persetujuan Dosen',
      route: '/dosen/approval',
      badgeVariant: 'valid',
      badgeLabel: 'Antrean Kosong',
    };
  }

  if (role === 'prodi') {
    const pendingMbkm = cases.filter(
      (c) =>
        c.currentStage === 'INITIATION' &&
        c.jalur === 'MBKM Riset' &&
        c.mbkm?.rubrikAutoOk &&
        !c.mbkm?.prodiApproved
    );
    if (pendingMbkm.length > 0) {
      return {
        title: `${pendingMbkm.length} Pengajuan Ekuivalensi MBKM Riset Siap Disahkan`,
        description: `Rubrik otomatis telah lolos untuk ${pendingMbkm.map((c) => c.mahasiswa?.name).join(', ')}. Sahkan dalam 1 klik.`,
        ctaLabel: 'Sahkan Ekuivalensi MBKM',
        route: '/prodi/ekuivalensi',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingMbkm.length} Menunggu Prodi`,
      };
    }
    return {
      title: 'Koordinasi Prodi: Jadwal Otomatis & Monitoring SLA',
      description: 'Pantau jadwal bebas bentrok Sempro/Sidang serta ketercapaian SLA seluruh mahasiswa Teknik Informatika.',
      ctaLabel: 'Buka Monitoring SLA',
      route: '/prodi/sla',
      badgeVariant: 'info',
      badgeLabel: 'Pemantauan Aktif',
    };
  }

  if (role === 'penguji') {
    const scheduledExams = cases.filter((c) =>
      (c.ujianSessions || []).some((u) => u.status === 'SCHEDULED')
    );
    const pendingRev = cases.filter((c) =>
      (c.ujianSessions || []).some(
        (u) => u.status === 'REVISI' && u.revisiFileName && !u.pengujiRevOk
      )
    );
    const pendingGrade = cases.filter(
      (c) => c.currentStage === 'FINAL_GRADING' && c.finalGrading?.qrHash && !c.finalGrading?.nilaiPengujiSah
    );

    if (scheduledExams.length > 0) {
      return {
        title: `${scheduledExams.length} Sesi Ujian Terjadwal Menunggu Berita Acara & Nilai`,
        description: `Input keputusan ujian dan draft nilai PP7 untuk ${scheduledExams.map((c) => c.mahasiswa?.name).join(', ')}.`,
        ctaLabel: 'Isi Berita Acara & Nilai',
        route: '/penguji/berita-acara',
        badgeVariant: 'waiting',
        badgeLabel: `${scheduledExams.length} Ujian Terjadwal`,
      };
    }
    if (pendingRev.length > 0) {
      return {
        title: `${pendingRev.length} Revisi Paperless Ujian Menunggu Validasi Penguji`,
        description: 'Verifikasi perbaikan naskah mahasiswa pada gate AND3 atau AND5.',
        ctaLabel: 'Validasi Revisi Ujian',
        route: '/penguji/revisi',
        badgeVariant: 'waiting',
        badgeLabel: `${pendingRev.length} Revisi Masuk`,
      };
    }
    if (pendingGrade.length > 0) {
      return {
        title: `${pendingGrade.length} Pengesahan Nilai Akhir Penguji Menunggu`,
        description: 'Tinjau jadwal dan finalisasi nilai akhir mahasiswa.',
        ctaLabel: 'Buka Jadwal Pengujian',
        route: '/penguji/jadwal',
        badgeVariant: 'waiting',
        badgeLabel: 'Menunggu Pengesahan',
      };
    }
    return {
      title: 'Jadwal Pengujian Sempro & Sidang',
      description: 'Lihat jadwal otomatis bebas bentrok yang ditetapkan untuk Anda.',
      ctaLabel: 'Buka Jadwal Pengujian',
      route: '/penguji/jadwal',
      badgeVariant: 'info',
      badgeLabel: 'Terjadwal',
    };
  }

  // Sistem role
  const blockedCases = cases.filter(
    (c) =>
      c.stageStatus === 'GATEWAY_BLOCKED' ||
      !c.external?.bebasPerpus ||
      !c.external?.krsSkripsiAktif ||
      (c.external?.sksTotal ?? 0) < 110 ||
      (c.external?.plagiasiPct ?? 0) > 20
  );
  return {
    title:
      blockedCases.length > 0
        ? `${blockedCases.length} Mahasiswa Terindikasi Kendala Prasyarat API`
        : 'Integrasi API SIAKAD, Perpustakaan & Plagiasi Berjalan Normal',
    description:
      'Gunakan Simulator API untuk menguji kondisi SKS < 110, KRS tidak aktif, tunggakan perpustakaan, atau skor plagiasi > 20%.',
    ctaLabel: 'Buka Simulator API & Gateway',
    route: '/sistem/simulator',
    badgeVariant: blockedCases.length > 0 ? 'rejected' : 'valid',
    badgeLabel: blockedCases.length > 0 ? `${blockedCases.length} Terkendala` : 'API Sehat',
  };
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user, cases, activeCase, loading, selectCase, refreshCases } = useAuth();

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
    () => buildRoleNextAction(roleKey, activeCase, cases),
    [roleKey, activeCase, cases]
  );

  const activeSlaDeadline =
    activeCase?.currentStage === 'FORM_APPROVAL'
      ? activeCase.formApproval?.slaDeadline
      : activeCase?.currentStage === 'FINAL_GRADING'
        ? activeCase.finalGrading?.slaDeadline
        : null;

  const handleSelectAndGo = async (caseItem) => {
    await selectCase(caseItem.id);
    toast.success(`Kasus aktif dialihkan ke ${caseItem.mahasiswa?.name}`);
    if (roleKey === 'mahasiswa') {
      navigate(getStudentNextRoute(caseItem));
    }
  };

  return (
    <AppShell
      title="Ringkasan Portal"
      subtitle={`Ruang kerja ${roleMeta.laneLabel} untuk pemantauan progres skripsi.`}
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
            aria-label="Tindakan Berikutnya Sesuai Peran"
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
                  {activeSlaDeadline && (
                    <SLACountdown
                      deadlineIso={activeSlaDeadline}
                      label={
                        activeCase?.currentStage === 'FINAL_GRADING'
                          ? 'SLA Nilai (3 Hari)'
                          : 'SLA Form (3 Hari)'
                      }
                    />
                  )}
                </div>
              </div>

              <Link
                to={nextAction.route}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 shrink-0"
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
                    Dospem: <strong className="text-ink">{activeCase.dosenWali?.name}</strong> &{' '}
                    <strong className="text-ink">{activeCase.dospemLain?.name}</strong>
                  </span>
                </div>
                <span className="font-mono tabular-nums text-subtle">
                  Tahap {activeCase.stageNumber} dari 8
                </span>
              </div>
            )}
          </section>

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
                <span>Blokir / Revisi</span>
              </div>
              <p className="mt-1.5 text-xl font-heading font-semibold font-mono tabular-nums text-ink">
                {telemetry.attentionNeeded}
              </p>
            </div>
            <div className="bg-surface border border-hairline rounded-lg p-4">
              <div className="flex items-center gap-1.5 text-xs text-muted font-label">
                <CheckCircle2 className="w-3.5 h-3.5 text-semantic-success" strokeWidth={1.75} aria-hidden="true" />
                <span>Selesai SIAKAD</span>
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
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface hover:border-utm text-xs font-label font-medium text-ink transition-colors duration-150 disabled:opacity-60"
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
                <p className="text-xs text-muted">
                  Tekan Segarkan Data atau gunakan tombol Reset Demo di bilah atas untuk memuat data mahasiswa uji coba.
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
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium shrink-0 transition-colors duration-150 ${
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
                            className={`transition-colors duration-150 ${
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
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-label font-medium transition-colors duration-150 ${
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
