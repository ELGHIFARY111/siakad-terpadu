import { ExamPanel } from '../../components/common/ExamPanel';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarClock, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { externalApi, extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonTable } from '../../components/common/SkeletonBlock';

const EXAM_STATUS_META = {
  SCHEDULED: { variant: 'info', label: 'Terjadwal' },
  LULUS: { variant: 'valid', label: 'Lulus' },
  REVISI: { variant: 'waiting', label: 'Revisi Paperless' },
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
        jenis: item.jenis || '-',
        attemptNo: item.attemptNo ?? item.attempt_no ?? 1,
        tanggal: item.tanggal || '-',
        jamSlot: item.jamSlot || item.jam_slot || '-',
        ruang: item.ruang || '-',
        majelis: item.majelis,
        pengujiName:
          item.pengujiName ||
          item.penguji_name ||
          matchedCase?.penguji?.name ||
          'Dosen Penguji UTM',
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
      jenis: s.jenis,
      attemptNo: s.attemptNo ?? 1,
      tanggal: s.tanggal,
      jamSlot: s.jamSlot,
      ruang: s.ruang,
      majelis: s.majelis,
      pengujiName: s.pengujiName || c.penguji?.name || '-',
      status: s.status,
    }))
  );
}

function detectConflicts(rows) {
  const scheduled = rows.filter((r) => r.status === 'SCHEDULED');
  const roomSlots = new Set();
  const examinerSlots = new Set();
  let conflicts = 0;

  for (const row of scheduled) {
    const slot = `${row.tanggal}|${row.jamSlot}`;
    const roomKey = `${slot}|${row.ruang}`;
    const lecturerKeys = Object.values(row.majelis || {})
      .filter(Boolean).map(({ id }) => `${slot}|${id}`);
    if (roomSlots.has(roomKey) || lecturerKeys.some((key) => examinerSlots.has(key))) conflicts += 1;
    roomSlots.add(roomKey);
    lecturerKeys.forEach((key) => examinerSlots.add(key));
  }
  return conflicts;
}

export function AutoSchedulerMonitor() {
  const { cases, activeCaseId, selectCase } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [jenisFilter, setJenisFilter] = useState('ALL');

  const fetchSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const res = await externalApi.getSchedules();
      setSchedules(res?.schedules || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat jadwal dari Auto-Scheduler.'));
    } finally {
      setLoadingSchedules(false);
    }
  }, []);

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules, cases]);

  const rows = useMemo(
    () => normalizeSchedules(schedules, cases),
    [schedules, cases]
  );

  const filteredRows = useMemo(() => {
    if (jenisFilter === 'ALL') return rows;
    return rows.filter((r) => r.jenis === jenisFilter);
  }, [rows, jenisFilter]);

  const conflictCount = useMemo(() => detectConflicts(rows), [rows]);
  const scheduledCount = rows.filter((r) => r.status === 'SCHEDULED').length;

  return (
    <AppShell
      title="Monitor Penjadwalan Otomatis (Auto-Scheduler)"
      subtitle="Matriks jadwal Seminar Proposal & Sidang Skripsi bebas bentrok ruang, slot waktu, penguji, dan pembimbing (PP5)."
    >
      <div className="space-y-5">
        <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                variant={conflictCount === 0 ? 'valid' : 'rejected'}
                icon={ShieldCheck}
                size="md"
                label={
                  conflictCount === 0
                    ? `Bebas Bentrok (0 Overlap)`
                    : `Terdeteksi ${conflictCount} Konflik`
                }
              />
              <StatusBadge
                variant="info"
                size="md"
                label={`${scheduledCount} Sesi Terjadwal Aktif`}
              />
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
                    className={`px-2.5 py-1 rounded-sm text-xs font-label font-medium transition-colors duration-150 ${
                      jenisFilter === type
                        ? 'bg-utm text-white'
                        : 'text-muted hover:text-ink hover:bg-surface'
                    }`}
                  >
                    {type === 'ALL' ? 'Semua Ujian' : type}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={fetchSchedules}
                disabled={loadingSchedules}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm disabled:opacity-60 transition-colors"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingSchedules ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Muat Ulang</span>
              </button>
            </div>
          </div>

          {loadingSchedules && rows.length === 0 ? (
            <SkeletonTable rows={4} />
          ) : filteredRows.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas border border-hairline text-center space-y-1.5">
              <CalendarClock className="w-6 h-6 text-utm mx-auto" strokeWidth={1.75} aria-hidden="true" />
              <p className="text-sm font-heading font-semibold text-ink">
                Belum ada antrean aktif penjadwalan ujian
              </p>
              <p className="text-xs text-muted">
                Slot tanggal, jam, ruang, dan penguji akan terisi otomatis saat mahasiswa mendaftar Sempro atau Sidang Skripsi.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Mahasiswa</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Jenis</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Tanggal</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Slot</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Ruang</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Dosen Penguji</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Percobaan</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {filteredRows.map((row) => {
                    const isSelected = String(activeCaseId) === String(row.caseId);
                    const statusMeta =
                      EXAM_STATUS_META[row.status] || {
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
                          <p className="font-mono tabular-nums text-xs text-muted">
                            {row.nim}
                          </p>
                        </td>
                        <td className="px-3.5 py-3 whitespace-nowrap">
                          <StatusBadge
                            variant={row.jenis === 'SIDANG' ? 'info' : 'neutral'}
                            label={row.jenis}
                          />
                        </td>
                        <td className="px-3.5 py-3 font-mono tabular-nums text-ink whitespace-nowrap">
                          {row.tanggal}
                        </td>
                        <td className="px-3.5 py-3 font-mono tabular-nums text-ink whitespace-nowrap">
                          {row.jamSlot}
                        </td>
                        <td className="px-3.5 py-3 text-ink whitespace-nowrap">
                          {row.ruang}
                        </td>
                        <td className="px-3.5 py-3 text-ink whitespace-nowrap">
                          <ExamPanel members={row.majelis} />
                        </td>
                        <td className="px-3.5 py-3 font-mono tabular-nums text-muted whitespace-nowrap">
                          #{row.attemptNo}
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
