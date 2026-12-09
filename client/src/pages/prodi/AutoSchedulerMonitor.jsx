import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileText,
  Play,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ExamPanel } from '../../components/common/ExamPanel';
import { authApi, externalApi, extractApiError, ujianApi } from '../../api/client';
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

const DEFAULT_ROOMS = [
  'Ruang Sidang R.302 FT UTM',
  'Ruang Sidang R.303 FT UTM',
  'Ruang Sidang Utama FT-101 UTM',
  'Ruang Seminar IF-204',
];

const DEFAULT_SLOTS = ['08:00 WIB', '09:00 WIB', '10:00 WIB', '11:00 WIB', '13:30 WIB', '15:30 WIB'];

function getAccMeta(value) {
  if (value === true) return { variant: 'valid', label: 'Disetujui' };
  if (value === false) return { variant: 'rejected', label: 'Ditolak' };
  return { variant: 'waiting', label: 'Menunggu' };
}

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
        dp1Id: item.dp1Id ?? matchedCase?.majelis?.dp1?.id ?? null,
        dp2Id: item.dp2Id ?? matchedCase?.majelis?.dp2?.id ?? null,
        dosenWaliName: item.dosenWaliName || matchedCase?.dosenWali?.name || '-',
        dospemLainName: item.dospemLainName || matchedCase?.dospemLain?.name || '-',
        naskahName: item.naskahName || null,
        naskahUrl: item.naskahUrl || null,
        accDp1: item.accDp1 ?? null,
        accDp2: item.accDp2 ?? null,
        accProdi: item.accProdi ?? null,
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
      dp1Id: c.majelis?.dp1?.id ?? null,
      dp2Id: c.majelis?.dp2?.id ?? null,
      dosenWaliName: c.dosenWali?.name || '-',
      dospemLainName: c.dospemLain?.name || '-',
      naskahName: s.naskahName || null,
      naskahUrl: s.naskahUrl || null,
      accDp1: s.accDp1 ?? null,
      accDp2: s.accDp2 ?? null,
      accProdi: s.accProdi ?? null,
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
    const slot = `${row.tanggal}|${String(row.jamSlot).trim().toLowerCase()}`;
    const roomKey = `${slot}|${String(row.ruang || '').trim().toLowerCase()}`;
    const lecturerKeys = Object.values(row.majelis || {})
      .filter(Boolean)
      .map(({ id }) => `${slot}|${id}`);
    if (roomSlots.has(roomKey) || lecturerKeys.some((key) => examinerSlots.has(key))) conflicts += 1;
    roomSlots.add(roomKey);
    lecturerKeys.forEach((key) => examinerSlots.add(key));
  }
  return conflicts;
}

function resolveDraftAssignment(row, draft) {
  const tanggal = String(draft?.tanggal || '').trim();
  const jamSlot =
    draft?.jamSlot === '__custom__'
      ? String(draft?.customJam || '').trim()
      : String(draft?.jamSlot || '').trim();
  const ruang =
    draft?.ruang === '__custom__'
      ? String(draft?.customRuang || '').trim()
      : String(draft?.ruang || '').trim();
  const pengujiUtamaId = Number(draft?.pengujiUtamaId);
  const pengujiAnggotaId = Number(draft?.pengujiAnggotaId);

  const hasAny = Boolean(
    tanggal || jamSlot || ruang || draft?.pengujiUtamaId || draft?.pengujiAnggotaId
  );
  const isComplete = Boolean(
    tanggal &&
      jamSlot &&
      ruang &&
      Number.isInteger(pengujiUtamaId) &&
      pengujiUtamaId > 0 &&
      Number.isInteger(pengujiAnggotaId) &&
      pengujiAnggotaId > 0
  );

  return {
    hasAny,
    isComplete,
    sameExaminer: isComplete && pengujiUtamaId === pengujiAnggotaId,
    payload: {
      sessionId: row.id,
      tanggal,
      jamSlot,
      ruang,
      pengujiUtamaId,
      pengujiAnggotaId,
    },
  };
}

export function AutoSchedulerMonitor() {
  const { cases, activeCaseId, selectCase, refreshCases } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [examiners, setExaminers] = useState([]);
  const [rooms, setRooms] = useState(DEFAULT_ROOMS);
  const [slots, setSlots] = useState(DEFAULT_SLOTS);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [drafts, setDrafts] = useState({});
  const [scheduleError, setScheduleError] = useState('');
  const [runningBatch, setRunningBatch] = useState(false);

  const [accNotes, setAccNotes] = useState({});
  const [accErrorByKey, setAccErrorByKey] = useState({});
  const [submittingAccKey, setSubmittingAccKey] = useState(null);

  const fetchSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const res = await externalApi.getSchedules();
      setSchedules(res?.schedules || []);
      if (Array.isArray(res?.rooms) && res.rooms.length > 0) setRooms(res.rooms);
      if (Array.isArray(res?.slots) && res.slots.length > 0) {
        setSlots(Array.from(new Set([...DEFAULT_SLOTS, ...res.slots])));
      }
      if (Array.isArray(res?.examiners) && res.examiners.length > 0) {
        setExaminers(res.examiners);
      } else {
        const actorRes = await authApi.getActors().catch(() => null);
        const fallback = (actorRes?.lecturers || actorRes?.actors || []).filter(
          (u) => u.role === 'penguji'
        );
        if (fallback.length > 0) setExaminers(fallback);
      }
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

  const pendingAccRows = useMemo(
    () => rows.filter((r) => r.jenis === 'SEMPRO' && r.status === 'PENDING_ACC'),
    [rows]
  );

  const readyRows = useMemo(
    () =>
      rows.filter(
        (r) => r.status === 'READY_TO_SCHEDULE' && (jenisFilter === 'ALL' || r.jenis === jenisFilter)
      ),
    [rows, jenisFilter]
  );

  const allReadyCount = rows.filter((r) => r.status === 'READY_TO_SCHEDULE').length;
  const pendingAccCount = pendingAccRows.length;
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

  const updateDraft = (sessionId, field, value) => {
    setScheduleError('');
    setDrafts((prev) => ({
      ...prev,
      [sessionId]: {
        ...(prev[sessionId] || {}),
        [field]: value,
      },
    }));
  };

  const handleProdiSemproAcc = async (row, approved) => {
    const key = `prodi-sempro-${row.caseId}-${row.id}`;
    const note = String(accNotes[key] || '').trim();
    if (!approved && !note) {
      setAccErrorByKey((prev) => ({
        ...prev,
        [key]: 'Catatan perbaikan wajib diisi saat menolak ACC Sempro.',
      }));
      return;
    }

    setAccErrorByKey((prev) => ({ ...prev, [key]: '' }));
    setSubmittingAccKey(`${key}-${approved ? 'ok' : 'no'}`);
    try {
      const res = await ujianApi.accSempro(row.caseId, {
        role: 'prodi',
        approved,
        ...(approved ? {} : { catatan: note }),
      });
      await refreshCases(true);
      await fetchSchedules();
      setAccNotes((prev) => ({ ...prev, [key]: '' }));
      toast.success(
        res?.message ||
          (approved
            ? `ACC Koorprodi untuk ${row.mahasiswaName} dicatat.`
            : `Pengajuan Sempro ${row.mahasiswaName} dikembalikan.`)
      );
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memproses ACC Sempro Koorprodi.');
      setAccErrorByKey((prev) => ({ ...prev, [key]: msg }));
      toast.error(msg);
    } finally {
      setSubmittingAccKey(null);
    }
  };

  const submitManualAssignments = async (targetRows) => {
    const resolved = targetRows.map((row) => ({
      row,
      ...resolveDraftAssignment(row, drafts[row.id]),
    }));

    const incomplete = resolved.filter((r) => (targetRows.length === 1 ? !r.isComplete : r.hasAny && !r.isComplete));
    if (incomplete.length > 0) {
      const names = incomplete.map((r) => r.row.mahasiswaName).join(', ');
      setScheduleError(
        `Lengkapi tanggal, jam, ruangan, Penguji Utama, dan Penguji Anggota untuk ${names}.`
      );
      return;
    }

    const readyToSubmit = targetRows.length === 1 ? resolved : resolved.filter((r) => r.isComplete);
    if (readyToSubmit.length === 0) {
      setScheduleError(
        'Pilih tanggal, jam, ruangan, serta Penguji Utama dan Penguji Anggota secara manual minimal untuk 1 pendaftar.'
      );
      return;
    }

    const dupExaminer = readyToSubmit.find((r) => r.sameExaminer);
    if (dupExaminer) {
      setScheduleError(
        `Penguji Utama dan Penguji Anggota untuk ${dupExaminer.row.mahasiswaName} harus berbeda.`
      );
      return;
    }

    setScheduleError('');
    setRunningBatch(true);
    try {
      const res = await ujianApi.scheduleBatch({
        assignments: readyToSubmit.map((r) => r.payload),
      });
      setDrafts((prev) => {
        const next = { ...prev };
        readyToSubmit.forEach((r) => delete next[r.row.id]);
        return next;
      });
      await refreshCases(true);
      await fetchSchedules();
      toast.success(
        res?.message || `${readyToSubmit.length} sesi ujian berhasil dijadwalkan oleh Prodi.`
      );
    } catch (err) {
      const msg = extractApiError(err, 'Gagal menyimpan jadwal manual Prodi.');
      setScheduleError(msg);
      toast.error(msg);
    } finally {
      setRunningBatch(false);
    }
  };

  return (
    <AppShell
      title="ACC Sempro & Penjadwalan Ujian (Prodi)"
      subtitle="Berikan ACC Sempro sebagai Koordinator Prodi, lalu tentukan penguji, ruangan, dan jadwal secara manual."
    >
      <div className="space-y-5">
        {/* Summary counts */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Menunggu ACC Sempro</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-ink mt-1">
              {pendingAccCount} Mahasiswa
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Siap Dijadwalkan</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-utm mt-1">
              {allReadyCount} Pendaftar
            </p>
          </div>
          <div className="bg-surface border border-hairline rounded-lg p-4">
            <p className="text-xs font-label text-muted">Jadwal Terbit</p>
            <p className="text-2xl font-heading font-semibold font-mono tabular-nums text-ink mt-1">
              {rows.filter((r) => r.status === 'SCHEDULED').length} Sesi
            </p>
          </div>
        </div>

        {/* Section 1: ACC Pengajuan Sempro (Koorprodi) */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="pb-3 border-b border-hairline">
            <h2 className="text-base font-heading font-semibold text-ink">
              Pengajuan Sempro Menunggu ACC Koorprodi ({pendingAccRows.length})
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Sempro baru dapat masuk antrean penjadwalan setelah di-ACC oleh Dospem 1, Dospem 2, dan Koordinator Prodi.
            </p>
          </div>

          {pendingAccRows.length === 0 ? (
            <div className="p-4 rounded-md bg-canvas text-xs text-muted flex items-center gap-2.5">
              <ClipboardCheck className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Tidak ada pengajuan Sempro yang menunggu ACC saat ini.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {pendingAccRows.map((row) => {
                const key = `prodi-sempro-${row.caseId}-${row.id}`;
                return (
                  <article key={key} className="p-4 rounded-md border border-hairline bg-canvas space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-heading font-semibold text-ink">
                            {row.mahasiswaName}
                          </h3>
                          <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                            {row.nim}
                          </span>
                        </div>
                        <p className="text-xs text-muted mt-0.5">
                          Judul: <strong className="text-ink">{row.judul || '-'}</strong>
                        </p>
                      </div>
                      <StatusBadge variant="waiting" label="Menunggu ACC" />
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
                      <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-ink min-w-0">
                          <FileText className="w-3.5 h-3.5 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="truncate">{row.naskahName || 'Proposal.pdf'}</span>
                        </span>
                        {row.naskahUrl && (
                          <a
                            href={row.naskahUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-utm font-label font-medium hover:underline shrink-0"
                          >
                            <span>Lihat</span>
                            <ExternalLink className="w-3 h-3" strokeWidth={1.75} />
                          </a>
                        )}
                      </div>
                      <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
                        <span className="text-muted">ACC Dospem 1</span>
                        <StatusBadge {...getAccMeta(row.accDp1)} />
                      </div>
                      <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
                        <span className="text-muted">ACC Dospem 2</span>
                        <StatusBadge {...getAccMeta(row.accDp2)} />
                      </div>
                      <div className="p-2.5 rounded-sm bg-surface border border-hairline flex items-center justify-between gap-2">
                        <span className="text-muted">ACC Koorprodi</span>
                        <StatusBadge {...getAccMeta(row.accProdi)} />
                      </div>
                    </div>

                    {row.accProdi === true ? (
                      <div className="flex items-center gap-2 p-2.5 rounded-sm bg-semantic-success-bg border border-emerald-200 text-xs text-semantic-success">
                        <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Koorprodi sudah memberikan ACC. Menunggu ACC Dospem 1 / Dospem 2.</span>
                      </div>
                    ) : (
                      <div className="pt-2 border-t border-hairline space-y-2.5">
                        <div>
                          <label htmlFor={`note-${key}`} className="block text-xs font-label font-medium text-ink mb-1">
                            Catatan Koorprodi (wajib jika menolak ACC)
                          </label>
                          <textarea
                            id={`note-${key}`}
                            rows={2}
                            value={accNotes[key] || ''}
                            onChange={(e) => {
                              setAccNotes((prev) => ({ ...prev, [key]: e.target.value }));
                              if (accErrorByKey[key]) setAccErrorByKey((prev) => ({ ...prev, [key]: '' }));
                            }}
                            placeholder="Tuliskan catatan jika pengajuan perlu diperbaiki..."
                            className="w-full px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs text-ink placeholder:text-subtle focus:border-utm focus:outline-none"
                          />
                          {accErrorByKey[key] && (
                            <p role="alert" className="text-xs text-semantic-danger mt-1">{accErrorByKey[key]}</p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={submittingAccKey !== null}
                            onClick={() => handleProdiSemproAcc(row, true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-utm hover:bg-utm-hover text-white text-xs font-label font-medium disabled:opacity-60"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>{submittingAccKey === `${key}-ok` ? 'Menyimpan...' : 'ACC Sempro (Koorprodi)'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={submittingAccKey !== null}
                            onClick={() => handleProdiSemproAcc(row, false)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-rose-200 bg-semantic-danger-bg text-semantic-danger hover:bg-rose-100 text-xs font-label font-medium disabled:opacity-60"
                          >
                            <XCircle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                            <span>{submittingAccKey === `${key}-no` ? 'Mengirim...' : 'Tolak / Minta Revisi'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Section 2: Penentuan Manual Ruangan, Jadwal & Penguji */}
        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
            <div>
              <h2 className="text-base font-heading font-semibold text-ink">
                Antrean Pendaftar Siap Dijadwalkan ({readyRows.length})
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Tentukan tanggal, jam, ruangan, Penguji Utama, dan Penguji Anggota secara manual untuk setiap pendaftar.
              </p>
            </div>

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

          {scheduleError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{scheduleError}</span>
            </div>
          )}

          {readyRows.length === 0 ? (
            <div className="p-5 rounded-md bg-canvas text-center space-y-1">
              <CalendarClock className="w-5 h-5 text-utm mx-auto" strokeWidth={1.75} aria-hidden="true" />
              <p className="text-sm font-heading font-semibold text-ink">
                Belum ada pendaftar yang siap dijadwalkan
              </p>
              <p className="text-xs text-muted">
                Mahasiswa muncul di sini setelah Sempro di-ACC oleh DP 1, DP 2, dan Koorprodi, atau setelah mendaftar Sidang Skripsi.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {readyRows.map((row) => {
                const draft = drafts[row.id] || {};
                const eligibleExaminers = examiners.filter(
                  (e) => e.id !== row.dp1Id && e.id !== row.dp2Id
                );
                const memberExaminers = eligibleExaminers.filter(
                  (e) => String(e.id) !== String(draft.pengujiUtamaId || '')
                );
                const statusInfo = resolveDraftAssignment(row, draft);

                return (
                  <article
                    key={`ready-${row.id}`}
                    className="p-4 rounded-md border border-hairline bg-canvas space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-hairline">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-heading font-semibold text-ink">
                            {row.mahasiswaName}
                          </h3>
                          <span className="text-xs font-mono tabular-nums text-muted px-2 py-0.5 rounded-sm bg-elevated">
                            {row.nim}
                          </span>
                          <StatusBadge variant={row.jenis === 'SIDANG' ? 'info' : 'neutral'} label={row.jenis} />
                        </div>
                        <p className="text-xs text-muted">
                          Pembimbing: <span className="text-ink">{row.dosenWaliName}</span> ·{' '}
                          <span className="text-ink">{row.dospemLainName}</span>
                        </p>
                      </div>
                      <StatusBadge variant="info" label="Siap Dijadwalkan" />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                      <div className="space-y-1">
                        <label
                          htmlFor={`tgl-${row.id}`}
                          className="block font-label font-medium text-ink"
                        >
                          Tanggal Ujian {row.mahasiswaName}
                        </label>
                        <input
                          id={`tgl-${row.id}`}
                          aria-label={`Tanggal Ujian ${row.mahasiswaName}`}
                          type="date"
                          value={draft.tanggal || ''}
                          onChange={(e) => updateDraft(row.id, 'tanggal', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface font-mono text-ink focus:border-utm focus:outline-none"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`jam-${row.id}`}
                          className="block font-label font-medium text-ink"
                        >
                          Jam Ujian {row.mahasiswaName}
                        </label>
                        <select
                          id={`jam-${row.id}`}
                          aria-label={`Jam Ujian ${row.mahasiswaName}`}
                          value={draft.jamSlot || ''}
                          onChange={(e) => updateDraft(row.id, 'jamSlot', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-ink focus:border-utm focus:outline-none"
                        >
                          <option value="">Pilih jam...</option>
                          {slots.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                          <option value="__custom__">Input jam manual...</option>
                        </select>
                        {draft.jamSlot === '__custom__' && (
                          <input
                            type="text"
                            aria-label={`Jam Manual ${row.mahasiswaName}`}
                            placeholder="Contoh: 14:00 WIB"
                            value={draft.customJam || ''}
                            onChange={(e) => updateDraft(row.id, 'customJam', e.target.value)}
                            className="w-full h-8 px-2.5 rounded-md border border-hairline bg-surface font-mono text-ink focus:border-utm focus:outline-none"
                          />
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`ruang-${row.id}`}
                          className="block font-label font-medium text-ink"
                        >
                          Ruangan Ujian {row.mahasiswaName}
                        </label>
                        <select
                          id={`ruang-${row.id}`}
                          aria-label={`Ruangan Ujian ${row.mahasiswaName}`}
                          value={draft.ruang || ''}
                          onChange={(e) => updateDraft(row.id, 'ruang', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-ink focus:border-utm focus:outline-none"
                        >
                          <option value="">Pilih ruangan...</option>
                          {rooms.map((r) => (
                            <option key={r} value={r}>
                              {r}
                            </option>
                          ))}
                          <option value="__custom__">Input ruang manual...</option>
                        </select>
                        {draft.ruang === '__custom__' && (
                          <input
                            type="text"
                            aria-label={`Ruang Manual ${row.mahasiswaName}`}
                            placeholder="Contoh: Lab RPL FT"
                            value={draft.customRuang || ''}
                            onChange={(e) => updateDraft(row.id, 'customRuang', e.target.value)}
                            className="w-full h-8 px-2.5 rounded-md border border-hairline bg-surface text-ink focus:border-utm focus:outline-none"
                          />
                        )}
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`penguji1-${row.id}`}
                          className="block font-label font-medium text-ink"
                        >
                          Penguji Utama {row.mahasiswaName}
                        </label>
                        <select
                          id={`penguji1-${row.id}`}
                          aria-label={`Penguji Utama ${row.mahasiswaName}`}
                          value={draft.pengujiUtamaId || ''}
                          onChange={(e) => updateDraft(row.id, 'pengujiUtamaId', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-ink focus:border-utm focus:outline-none"
                        >
                          <option value="">Pilih Penguji Utama...</option>
                          {eligibleExaminers.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor={`penguji2-${row.id}`}
                          className="block font-label font-medium text-ink"
                        >
                          Penguji Anggota {row.mahasiswaName}
                        </label>
                        <select
                          id={`penguji2-${row.id}`}
                          aria-label={`Penguji Anggota ${row.mahasiswaName}`}
                          value={draft.pengujiAnggotaId || ''}
                          onChange={(e) => updateDraft(row.id, 'pengujiAnggotaId', e.target.value)}
                          className="w-full h-9 px-2.5 rounded-md border border-hairline bg-surface text-ink focus:border-utm focus:outline-none"
                        >
                          <option value="">Pilih Penguji Anggota...</option>
                          {memberExaminers.map((ex) => (
                            <option key={ex.id} value={ex.id}>
                              {ex.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-muted">
                        {statusInfo.isComplete
                          ? `Siap disimpan: ${statusInfo.payload.tanggal} · ${statusInfo.payload.jamSlot} (${statusInfo.payload.ruang})`
                          : 'Isi seluruh kolom tanggal, jam, ruang, dan dua penguji.'}
                      </span>
                      <button
                        type="button"
                        disabled={runningBatch}
                        onClick={() => submitManualAssignments([row])}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface hover:border-utm text-xs font-label font-medium text-ink disabled:opacity-60"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} aria-hidden="true" />
                        <span>Simpan Jadwal Ini</span>
                      </button>
                    </div>
                  </article>
                );
              })}

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => submitManualAssignments(readyRows)}
                  disabled={runningBatch}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors"
                >
                  <Play className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {runningBatch
                      ? 'Menyimpan Jadwal...'
                      : `Jadwalkan Ruang & Penguji (${readyRows.length} Pendaftar)`}
                  </span>
                </button>
              </div>
            </div>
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
