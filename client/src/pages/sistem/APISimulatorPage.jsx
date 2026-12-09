import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw, RotateCcw, Search } from 'lucide-react';
import { toast } from 'sonner';
import { externalApi, extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { AppShell } from '../../components/layout/AppShell';
import { SkeletonTable } from '../../components/common/SkeletonBlock';

function formatDateTime(iso) {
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

export function APISimulatorPage() {
  const { resetDemo } = useAuth();
  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [resetting, setResetting] = useState(false);
  const [logSearch, setLogSearch] = useState('');

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await externalApi.getAuditLogs();
      setAuditLogs(res?.logs || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat riwayat aktivitas sistem.'));
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const handleReset = async () => {
    setResetting(true);
    try {
      await resetDemo();
      await loadAuditLogs();
      toast.success('Data demo berhasil dikembalikan ke kondisi awal.');
    } catch {
      toast.error('Gagal mereset data demo.');
    } finally {
      setResetting(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (log) =>
        (log.message || '').toLowerCase().includes(q) ||
        (log.actorName || '').toLowerCase().includes(q) ||
        (log.actionType || '').toLowerCase().includes(q)
    );
  }, [auditLogs, logSearch]);

  return (
    <AppShell
      title="Aktivitas Sistem & Reset Demo"
      subtitle="Pantau catatan aktivitas pengguna dan atur ulang data uji coba apabila diperlukan."
    >
      <div className="space-y-5">
        <section className="bg-surface border border-hairline rounded-lg p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-heading font-semibold text-ink">
              Reset Data Uji Coba
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Mengembalikan seluruh data mahasiswa contoh ke posisi awal simulasi.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReset}
            disabled={resetting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-xs font-label font-medium disabled:opacity-60"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{resetting ? 'Mengatur Ulang...' : 'Reset Data Demo'}</span>
          </button>
        </section>

        <section className="bg-surface border border-hairline rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-heading font-semibold text-ink flex items-center gap-2">
              <Activity className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
              <span>Riwayat Aktivitas ({filteredLogs.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-subtle absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  aria-label="Cari aktivitas"
                  value={logSearch}
                  onChange={(e) => setLogSearch(e.target.value)}
                  placeholder="Cari aktivitas..."
                  className="h-9 pl-8 pr-3 rounded-md border border-hairline bg-surface text-xs text-ink focus:border-utm focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={loadAuditLogs}
                disabled={loadingLogs}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                />
                <span>Segarkan</span>
              </button>
            </div>
          </div>

          {loadingLogs && auditLogs.length === 0 ? (
            <SkeletonTable rows={5} />
          ) : filteredLogs.length === 0 ? (
            <div className="p-6 rounded-md bg-canvas text-center text-xs text-muted">
              Belum ada catatan aktivitas yang cocok.
            </div>
          ) : (
            <div className="overflow-x-auto border border-hairline rounded-md">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-elevated border-b border-hairline text-muted font-label">
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Waktu</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Aktor</th>
                    <th scope="col" className="px-3.5 py-2.5 font-medium">Aktivitas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline bg-surface">
                  {filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-canvas">
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-muted whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="px-3.5 py-2.5 font-medium text-ink whitespace-nowrap">
                        {log.actorName || log.actorRole}
                      </td>
                      <td className="px-3.5 py-2.5 text-ink">{log.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default APISimulatorPage;
