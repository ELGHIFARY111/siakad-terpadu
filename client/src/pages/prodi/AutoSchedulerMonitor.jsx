import { ExamPanel } from '../../components/common/ExamPanel';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { externalApi, extractApiError, ujianApi } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonTable } from '../../components/common/SkeletonBlock';

const EXAM_STATUS_META = {
  PENDING_ACC: { variant: 'waiting', label: 'Menunggu ACC' },
  REJECTED_ACC: { variant: 'rejected', label: 'Perlu Revisi' },
  READY_TO_SCHEDULE: { variant: 'info', label: 'Siap Dijadwalkan' },
  SCHEDULED: { variant: 'info', label: 'Terjadwal' },
  LULUS: { variant: 'valid', label: 'Lulus' },
  REVISI: { variant: 'waiting', label: 'Revisi' },
  MENGULANG: { variant: 'rejected', label: 'Mengulang' },
  COMPLETED: { variant: 'valid', label: 'Selesai' },
};

function normalizeSchedules(rawSchedules, cases) {
  const caseById = new Map(cases.map((c) => [String(c.id), c]));

  if (Array.isArray(rawSchedules) && rawSchedules.length > 0) {
    return rawSchedules.map((item, idx) => {
      const cId = item.caseId ?? item.case_id;
      const matchedCase = caseById.get(String(cId));
      return {
        id: item.id ?? `${cId}-${idx}`,
        caseId: cId ?? matchedCase?.id,
        mahasiswaName:
          item.mahasiswaName ||
          item.studentName ||
          item.nama ||
          item.mahasiswa?.name ||
          matchedCase?.mahasiswa?.name ||
          '-',
        nim:
          item.nim ||
          item.mahasiswaNim ||
          item.mahasiswa?.nim ||
          matchedCase?.mahasiswa?.nim ||
          '-',
        judul: item.judul || matchedCase?.judul || matchedCase?.topik || '-',
        jenis: item.jenis || '-',
        attemptNo: item.attemptNo ?? item.attempt_no ?? 1,
        tanggal: item.tanggal || null,
        jamSlot: item.jamSlot || item.jam_slot || null,
        ruang: item.ruang || null,
        majelis: item.majelis,
        dosenWaliName: item.dosenWaliName || matchedCase?.dosenWali?.name || '-',
        dospemLainName: item.dospemLainName || matchedCase?.dospemLain?.name || '-',
        status: item.status || 'SCHEDULED',
      };
    });
  }

  return cases.flatMap((c) =>
    (c.ujianSessions || []).map((s) => ({
      id: s.id,
      caseId: c.id,
      mahasiswaName: c.mahasiswa?.name || '-',
      nim: c.mahasiswa?.nim || '-',
      judul: c.judul || c.topik || '-',
      jenis: s.jenis,
      attemptNo: s.attemptNo ?? 1,
      tanggal: s.tanggal || null,
      jamSlot: s.jamSlot || null,
      ruang: s.ruang || null,
      majelis: s.majelis,
      dosenWaliName: c.dosenWali?.name || '-',
      dospemLainName: c.dospemLain?.name || '-',
      status: s.status,
    }))
  );
}

function detectConflicts(rows) {
  const scheduled = rows.filter((r) => r.status === 'SCHEDULED' && r.tanggal && r.jamSlot);
  const roomSlots = new Set();
  const examinerSlots = new Set();
  let conflicts = 0;

  for (const row of scheduled) {
    const slot = `${row.tanggal}|${row.jamSlot}`;
    const roomKey = `${slot}|${row.ruang}`;
    const lecturerKeys = Object.values(row.majelis || {})
      .filter(Boolean)
      .map(({ id }) => `${slot}|${id}`);
    if (roomSlots.has(roomKey) || lecturerKeys.some((key) => examinerSlots.has(key))) conflicts += 1;
    roomSlots.add(roomKey);
    lecturerKeys.forEach((key) => examinerSlots.add(key));
  }
  return conflicts;
}

export function AutoSchedulerMonitor() {
  const { cases, activeCaseId, selectCase, refreshCases } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [runningBatch, setRunningBatch] = useState(false);

  const fetchSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const res = await externalApi.getSchedules();
      setSchedules(res?.schedules || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat daftar jadwal ujian.'));
    } finally {
      setLoadingSchedules(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules, cases]);

  const rows = useMemo(() => normalizeSchedules(schedules, cases), [schedules, cases]);

  const readyRows = useMemo(
    () =>
      rows.filter(
        (r) => r.status === 'READY_TO_SCHEDULE' && (jenisFilter === 'ALL' || r.jenis === jenisFilter)
      ),
    [rows, jenisFilter]
  );

  const allReadyCount = rows.filter((r) => r.status === 'READY_TO_SCHEDULE').length;
  const pendingAccCount = rows.filter((r) => r.status === 'PENDING_ACC').length;
  const scheduledRows = useMemo(
    () =>
      rows.filter(
        (r) =>
          ['SCHEDULED', 'LULUS', 'REVISI', 'MENGULANG', 'COMPLETED'].includes(r.status) &&
          (jenisFilter === 'ALL' || r.jenis === jenisFilter)
      ),
    [rows, jenisFilter]
  );

  const conflictCount = useMemo(() => detectConflicts(rows), [rows]);

  const handleBatchSchedule = async () => {
    if (readyRows.length === 0) return;
    setRunningBatch(true);
    try {
      const res = await ujianApi.scheduleBatch({
        jenis: jenisFilter,
        ...(startDate ? { startDate } : {}),
      });
      await refreshCases(true);
      await fetchSchedules();
      toast.success(
        res?.message || `${readyRows.length} pendaftar berhasil dijadwalkan.`
      );
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal menjadwalkan pendaftar ujian.'));
    } finally {
      setRunningBatch(false);
    }
  };

  return (
    <AppShell
      title="Penjadwalan Ruangan & Penguji (Prodi)"
      subtitle="Kumpulkan pendaftar yang sudah ACC terlebih dahulu, lalu jadwalkan ruangan, jam, dan penguji sekaligus."
    >
      <div className="space-y-5">
        {/* Summary counts */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Siap Dijadwalkan</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-utm mt-1">
              {allReadyCount} Pendaftar
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Menunggu ACC Pembimbing</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-ink mt-1">
              {pendingAccCount} Mahasiswa
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Jadwal Terbit</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-ink mt-1">
              {rows.filter((r) => r.status === 'SCHEDULED').length} Sesi
            </p>
          </div>
        </div>

        {/* Batch Scheduling Queue */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
            <div>
              <h2 className="text-base font-heading font-semibold text-ink">
                Antrean Pendaftar Siap Dijadwalkan ({readyRows.length})
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Penjadwalan ruangan & penguji dijalankan setelah seluruh pendaftar yang siap diketahui jumlahnya.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Filter jenis ujian"
                className="inline-flex items-center gap-1 p-1 rounded-md bg-elevated border border-hairline"
              >
                {['ALL', 'SEMPRO', 'SIDANG'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={jenisFilter === type}
                    onClick={() => setJenisFilter(type)}
                    className={`px-2.5 py-1 rounded-sm text-xs font-label font-medium transition-colors ${
                      jenisFilter === type
                        ? 'bg-utm text-white'
                        : 'text-muted hover:text-ink hover:bg-surface'
                    }`}
                  >
                    {type === 'ALL' ? 'Semua' : type}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {readyRows.length === 0 ? (
            <div className="p-5 rounded-md bg-canvas text-center space-y-1">
              <CalendarClock className="w-5 h-5 text-utm mx-auto" strokeWidth={1.75} aria-hidden="true" />
              <p className="text-sm font-heading font-semibold text-ink">
                Belum ada pendaftar yang siap dijadwalkan
              </p>
              <p className="text-xs text-muted">
                Mahasiswa muncul di sini setelah pengajuan Sempro di-ACC pembimbing atau setelah mendaftar Sidang Skripsi.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto border border-hairline rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-elevated border-b border-hairline text-muted font-label">
                      <th scope="col" className="px-3.5 py-2.5 font-medium">Mahasiswa</th>
                      <th scope="col" className="px-3.5 py-2.5 font-medium">Jenis</th>
                      <th scope="col" className="px-3.5 py-2.5 font-medium">Pembimbing</th>
                      <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-hairline bg-surface">
                    {readyRows.map((row) => (
                      <tr
                        key={`ready-${row.id}`}
                        onClick={() => row.caseId && selectCase(row.caseId)}
                        className="cursor-pointer hover:bg-canvas"
                      >
                        <td className="px-3.5 py-3">
                          <p className="font-heading font-semibold text-ink">{row.mahasiswaName}</p>
                          <p className="font-mono tabular-nums text-muted">{row.nim}</p>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge variant={row.jenis === 'SIDANG' ? 'info' : 'neutral'} label={row.jenis} />
                        </td>
                        <td className="px-3.5 py-3 text-ink">
                          {row.dosenWaliName} · {row.dospemLainName}
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge variant="info" label="Siap Dijadwalkan" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3 pt-2">
                <div className="space-y-1">
                  <label htmlFor="batch-start-date" className="block text-xs font-label font-medium text-ink">
                    Mulai Tanggal Ujian (opsional)
                  </label>
                  <input
                    id="batch-start-date"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="h-9 px-3 rounded-md border border-hairline bg-surface text-xs font-mono text-ink focus:border-utm focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleBatchSchedule}
                  disabled={runningBatch}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors"
                >
                  <Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {runningBatch
                      ? 'Menjadwalkan...'
                      : `Jadwalkan Ruang & Penguji (${readyRows.length} Pendaftar)`}
                  </span>
                </button>
              </div>
            </>
          )}
        </section>

        {/* Published Schedules */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-heading font-semibold text-ink">
                Jadwal Ujian Terbit ({scheduledRows.length})
              </h2>
              <StatusBadge
                variant={conflictCount === 0 ? 'valid' : 'rejected'}
                icon={ShieldCheck}
                label={conflictCount === 0 ? '0 Bentrok' : `${conflictCount} Bentrok`}
              />
            </div>

            <button
              type="button"
              onClick={fetchSchedules}
              disabled={loadingSchedules}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingSchedules ? 'animate-spin' : ''}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Muat Ulang</span>
            </button>
          </div>

          {loadingSchedules && scheduledRows.length === 0 ? (
            <SkeletonTable rows={4} />
          ) : scheduledRows.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas text-center text-xs text-muted">
              Belum ada jadwal ujian yang diterbitkan.
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Mahasiswa</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Jenis</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Tanggal & Jam</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Ruang</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Majelis</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {scheduledRows.map((row) => {
                    const isSelected = String(activeCaseId) === String(row.caseId);
                    const statusMeta = EXAM_STATUS_META[row.status] || {
                      variant: 'neutral',
                      label: row.status,
                    };
                    return (
                      <tr
                        key={`${row.id}-${row.jenis}-${row.attemptNo}`}
                        onClick={() => row.caseId && selectCase(row.caseId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-utm-soft/60' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="px-3.5 py-3">
                          <p className="font-heading font-semibold text-ink whitespace-nowrap">
                            {row.mahasiswaName}
                          </p>
                          <p className="font-mono tabular-nums text-muted">{row.nim}</p>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge
                            variant={row.jenis === 'SIDANG' ? 'info' : 'neutral'}
                            label={row.jenis}
                          />
                        </td>
                        <td className="px-3.5 py-3 font-mono tabular-nums text-ink whitespace-nowrap">
                          <p>{row.tanggal || '-'}</p>
                          <p className="text-muted">{row.jamSlot || '-'}</p>
                        </td>
                        <td className="px-3.5 py-3 text-ink whitespace-nowrap">
                          {row.ruang || '-'}
                        </td>
                        <td className="px-3.5 py-3 text-ink whitespace-nowrap">
                          <ExamPanel members={row.majelis} />
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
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

export default AutoSchedulerMonitor;
