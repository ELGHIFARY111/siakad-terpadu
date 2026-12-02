import { ExamPanel } from '../../components/common/ExamPanel';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  CalendarClock,
  ClipboardList,
  ExternalLink,
  FileCheck2,
  FileText,
  RefreshCw,
} from 'lucide-react';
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

function mergeExamEntries(rawSchedules, cases) {
  const caseById = new Map(cases.map((c) => [String(c.id), c]));

  if (Array.isArray(rawSchedules) && rawSchedules.length > 0) {
    return rawSchedules.map((item, idx) => {
      const cId = item.caseId ?? item.case_id;
      const c = caseById.get(String(cId));
      const matchedSession = (c?.ujianSessions || []).find(
        (s) =>
          (item.id && String(s.id) === String(item.id)) ||
          (s.jenis === item.jenis &&
            Number(s.attemptNo) === Number(item.attemptNo ?? item.attempt_no ?? 1))
      );

      return {
        id: item.id ?? `${cId}-${idx}`,
        caseId: cId ?? c?.id,
        mahasiswaName:
          item.mahasiswaName ||
          item.studentName ||
          item.nama ||
          c?.mahasiswa?.name ||
          '-',
        nim: item.nim || item.mahasiswaNim || c?.mahasiswa?.nim || '-',
        judul: item.judul || c?.judul || c?.topik || '-',
        jenis: item.jenis || '-',
        attemptNo: item.attemptNo ?? item.attempt_no ?? 1,
        status: item.status || 'SCHEDULED',
        tanggal: item.tanggal || '-',
        jamSlot: item.jamSlot || item.jam_slot || '-',
        ruang: item.ruang || '-',
        majelis: item.majelis,
        pengujiName:
          item.pengujiName || item.penguji_name || c?.penguji?.name || 'Dosen Penguji UTM',
        naskahName: item.naskahName || matchedSession?.naskahName || null,
        naskahUrl: item.naskahUrl || matchedSession?.naskahUrl || null,
        hasilKeputusan: item.hasilKeputusan || matchedSession?.hasilKeputusan || null,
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
      status: s.status,
      tanggal: s.tanggal,
      jamSlot: s.jamSlot,
      ruang: s.ruang,
      majelis: s.majelis,
      pengujiName: s.pengujiName || c.penguji?.name || '-',
      naskahName: s.naskahName,
      naskahUrl: s.naskahUrl,
      hasilKeputusan: s.hasilKeputusan || null,
    }))
  );
}

export function JadwalUjian() {
  const { user, cases, activeCaseId, selectCase } = useAuth();
  const [schedules, setSchedules] = useState([]);
  const [loadingSchedules, setLoadingSchedules] = useState(true);
  const [jenisFilter, setJenisFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');

  const loadSchedules = useCallback(async () => {
    setLoadingSchedules(true);
    try {
      const res = await externalApi.getSchedules();
      setSchedules(res?.schedules || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat jadwal pengujian.'));
    } finally {
      setLoadingSchedules(false);
    }
  }, []);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules, cases]);

  const entries = useMemo(() => mergeExamEntries(schedules, cases).filter((entry) =>
    entry.majelis?.penguji_utama?.id === user?.id || entry.majelis?.penguji_anggota?.id === user?.id
  ), [schedules, cases, user?.id]);

  const filteredEntries = useMemo(() => {
    return entries.filter((item) => {
      if (jenisFilter !== 'ALL' && item.jenis !== jenisFilter) {
        return false;
      }
      if (statusFilter === 'DONE') {
        return item.status === 'LULUS' || item.status === 'COMPLETED';
      }
      if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [entries, jenisFilter, statusFilter]);

  const scheduledCount = entries.filter((e) => e.status === 'SCHEDULED').length;
  const revisiCount = entries.filter((e) => e.status === 'REVISI').length;
  const completedCount = entries.filter(
    (e) => e.status === 'LULUS' || e.status === 'COMPLETED'
  ).length;

  const pendingFinalGrading = useMemo(
    () =>
      cases.filter(
        (c) =>
          c.currentStage === 'FINAL_GRADING' &&
          Boolean(c.finalGrading?.qrHash) &&
          !c.finalGrading?.nilaiPengujiSah
      ),
    [cases]
  );

  return (
    <AppShell
      title="Jadwal Pengujian Seminar Proposal & Sidang Skripsi"
      subtitle="Daftar sesi Sempro dan Sidang terjadwal otomatis bebas bentrok untuk Dosen Penguji beserta akses langsung ke Berita Acara."
    >
      <div className="space-y-5">
        <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                variant="info"
                size="md"
                label={`${scheduledCount} Terjadwal`}
              />
              <StatusBadge
                variant="waiting"
                size="md"
                label={`${revisiCount} Revisi Paperless`}
              />
              <StatusBadge
                variant="valid"
                size="md"
                label={`${completedCount} Lulus / Selesai`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/penguji/berita-acara"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-utm hover:bg-utm-hover text-white text-xs font-label font-medium transition-colors duration-150"
              >
                <ClipboardList className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                <span>Input Berita Acara</span>
              </Link>
              <button
                type="button"
                onClick={loadSchedules}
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

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
            <div
              role="group"
              aria-label="Filter jenis ujian"
              className="inline-flex items-center gap-1 p-1 rounded-md bg-elevated border border-hairline"
            >
              {[
                { key: 'ALL', label: 'Semua Ujian' },
                { key: 'SEMPRO', label: 'Sempro' },
                { key: 'SIDANG', label: 'Sidang Skripsi' },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={jenisFilter === opt.key}
                  onClick={() => setJenisFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-sm text-xs font-label font-medium transition-colors duration-150 ${
                    jenisFilter === opt.key
                      ? 'bg-utm text-white'
                      : 'text-muted hover:text-ink hover:bg-surface'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="filter-status-penguji" className="text-xs font-label text-muted">
                Status Sesi:
              </label>
              <select
                id="filter-status-penguji"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label text-ink focus:border-utm focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="SCHEDULED">Terjadwal (Menunggu Berita Acara)</option>
                <option value="REVISI">Revisi Paperless</option>
                <option value="DONE">Lulus / Selesai</option>
                <option value="MENGULANG">Mengulang</option>
              </select>
            </div>
          </div>

          {loadingSchedules && entries.length === 0 ? (
            <SkeletonTable rows={4} />
          ) : filteredEntries.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas border border-hairline text-center space-y-1.5">
              <CalendarClock
                className="w-6 h-6 text-utm mx-auto"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <p className="text-sm font-heading font-semibold text-ink">
                Tidak ada jadwal ujian yang sesuai dengan filter
              </p>
              <p className="text-xs text-muted">
                Sesi ujian akan muncul otomatis setelah mahasiswa mendaftar Sempro (Tahap 5) atau Sidang Skripsi (Tahap 7).
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Mahasiswa & Judul
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Jenis
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Jadwal & Ruang
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Penguji
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium text-right">
                      Tindakan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {filteredEntries.map((entry) => {
                    const isSelected = String(activeCaseId) === String(entry.caseId);
                    const statusMeta = EXAM_STATUS_META[entry.status] || {
                      variant: 'neutral',
                      label: entry.status,
                    };

                    return (
                      <tr
                        key={`${entry.id}-${entry.jenis}-${entry.attemptNo}`}
                        onClick={() => entry.caseId && selectCase(entry.caseId)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-utm-soft/60' : 'hover:bg-canvas'
                        }`}
                      >
                        <td className="px-3.5 py-3 align-top max-w-[260px]">
                          <div className="flex items-center gap-1.5">
                            <p className="font-heading font-semibold text-ink whitespace-nowrap">
                              {entry.mahasiswaName}
                            </p>
                            {isSelected && (
                              <span className="px-1.5 py-0.5 rounded-sm bg-utm text-white text-xs font-label">
                                Aktif
                              </span>
                            )}
                          </div>
                          <p className="font-mono tabular-nums text-xs text-muted">
                            {entry.nim}
                          </p>
                          <p className="text-xs text-subtle line-clamp-1 mt-0.5">
                            {entry.judul}
                          </p>
                        </td>

                        <td className="px-3.5 py-3 align-top whitespace-nowrap">
                          <div className="space-y-1">
                            <StatusBadge
                              variant={entry.jenis === 'SIDANG' ? 'info' : 'neutral'}
                              label={entry.jenis}
                            />
                            <p className="font-mono tabular-nums text-xs text-subtle">
                              Percobaan #{entry.attemptNo}
                            </p>
                          </div>
                        </td>

                        <td className="px-3.5 py-3 align-top whitespace-nowrap">
                          <p className="font-mono tabular-nums font-semibold text-ink">
                            {entry.tanggal}
                          </p>
                          <p className="font-mono tabular-nums text-xs text-muted">
                            {entry.jamSlot}
                          </p>
                          <p className="text-xs text-subtle">{entry.ruang}</p>
                        </td>

                        <td className="px-3.5 py-3 align-top text-ink whitespace-nowrap">
                          <ExamPanel members={entry.majelis} />
                        </td>

                        <td className="px-3.5 py-3 align-top whitespace-nowrap">
                          <StatusBadge variant={statusMeta.variant} label={statusMeta.label} />
                        </td>

                        <td
                          className="px-3.5 py-3 align-top text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {entry.naskahUrl && (
                              <a
                                href={entry.naskahUrl}
                                target="_blank"
                                rel="noreferrer"
                                title={entry.naskahName || 'Lihat Naskah PDF'}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-sm border border-hairline bg-surface text-xs font-label text-ink hover:border-utm hover:text-utm"
                              >
                                <FileText
                                  className="w-3.5 h-3.5 text-utm"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                <span>PDF</span>
                                <ExternalLink
                                  className="w-3 h-3"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </a>
                            )}

                            {entry.status === 'SCHEDULED' && (
                              <Link
                                to="/penguji/berita-acara"
                                onClick={() => entry.caseId && selectCase(entry.caseId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-utm hover:bg-utm-hover text-white text-xs font-label font-medium transition-colors"
                              >
                                <span>Input Berita Acara</span>
                                <ArrowRight
                                  className="w-3 h-3"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                              </Link>
                            )}

                            {entry.status === 'REVISI' && (
                              <Link
                                to="/penguji/revisi"
                                onClick={() => entry.caseId && selectCase(entry.caseId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-utm bg-utm-soft text-utm text-xs font-label font-medium hover:bg-utm hover:text-white transition-colors"
                              >
                                <FileCheck2
                                  className="w-3 h-3"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                <span>Validasi Revisi</span>
                              </Link>
                            )}

                            {entry.status !== 'SCHEDULED' && entry.status !== 'REVISI' && (
                              <Link
                                to="/penguji/berita-acara"
                                onClick={() => entry.caseId && selectCase(entry.caseId)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm border border-hairline bg-surface text-xs font-label text-muted hover:border-utm hover:text-utm transition-colors"
                              >
                                <span>Lihat Detail</span>
                              </Link>
                            )}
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

        {pendingFinalGrading.length > 0 && (
          <section className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-sm font-heading font-semibold text-ink">
                  Pengesahan Nilai Akhir Menunggu Dosen Penguji ({pendingFinalGrading.length})
                </h2>
              </div>
              <Link
                to="/penguji/berita-acara"
                className="inline-flex items-center gap-1 text-xs font-label font-medium text-utm hover:underline"
              >
                <span>Buka Ruang Pengesahan</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
            <div className="divide-y divide-hairline border border-hairline rounded-md">
              {pendingFinalGrading.map((c) => (
                <div
                  key={c.id}
                  className="p-3 bg-canvas flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-heading font-semibold text-ink">
                      {c.mahasiswa?.name}{' '}
                      <span className="font-mono text-muted">({c.mahasiswa?.nim})</span>
                    </p>
                    <p className="font-mono text-xs text-utm">
                      QR: {c.finalGrading?.qrHash}
                    </p>
                  </div>
                  <Link
                    to="/penguji/berita-acara"
                    onClick={() => selectCase(c.id)}
                    className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                  >
                    Sahkan Nilai Akhir
                  </Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </AppShell>
  );
}

export default JadwalUjian;
