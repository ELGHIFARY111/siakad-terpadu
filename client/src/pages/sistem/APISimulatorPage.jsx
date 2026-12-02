import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Cpu,
  Database,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { externalApi, extractApiError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { ROLE_MAP, STAGE_STATUS_META } from '../../constants/workflow';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { SkeletonCard, SkeletonTable } from '../../components/common/SkeletonBlock';

const BPI_PRINCIPLES = [
  'Eliminate',
  'Simplify',
  'Parallelize',
  'Standardize',
  'Automate',
  'Integrate',
  'Control',
];

function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

export function APISimulatorPage() {
  const { cases, activeCase, activeCaseId, loading, selectCase, refreshCases } = useAuth();

  const studentOptions = useMemo(() => {
    const seen = new Set();
    return cases
      .filter((c) => {
        const mId = c.mahasiswaId || c.mahasiswa?.id;
        if (!mId || seen.has(String(mId))) return false;
        seen.add(String(mId));
        return true;
      })
      .map((c) => ({
        caseId: c.id,
        mahasiswaId: c.mahasiswaId || c.mahasiswa?.id,
        name: c.mahasiswa?.name || 'Mahasiswa',
        nim: c.mahasiswa?.nim || '-',
        currentStage: c.currentStage,
        stageNumber: c.stageNumber,
      }));
  }, [cases]);

  const selectedCase = useMemo(() => {
    if (!cases.length) return null;
    return (
      cases.find((c) => String(c.id) === String(activeCaseId)) ||
      activeCase ||
      cases[0]
    );
  }, [cases, activeCase, activeCaseId]);

  const selectedMahasiswaId = selectedCase?.mahasiswaId || selectedCase?.mahasiswa?.id || null;

  const [extRecord, setExtRecord] = useState(null);
  const [extStudent, setExtStudent] = useState(null);
  const [loadingExt, setLoadingExt] = useState(false);

  const [sksTotal, setSksTotal] = useState(132);
  const [krsSkripsiAktif, setKrsSkripsiAktif] = useState(true);
  const [bebasPerpus, setBebasPerpus] = useState(true);
  const [plagiasiPct, setPlagiasiPct] = useState(11);
  const [savingSim, setSavingSim] = useState(false);
  const [simError, setSimError] = useState('');

  const [auditLogs, setAuditLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(true);
  const [logSearch, setLogSearch] = useState('');
  const [logRoleFilter, setLogRoleFilter] = useState('ALL');
  const [logPrincipleFilter, setLogPrincipleFilter] = useState('ALL');
  const [logCaseScope, setLogCaseScope] = useState('ALL');

  const [snapshotTab, setSnapshotTab] = useState('selected');

  const loadExternalStatus = useCallback(async (mahasiswaId) => {
    if (!mahasiswaId) return;
    setLoadingExt(true);
    try {
      const res = await externalApi.getStatus(mahasiswaId);
      setExtStudent(res?.student || null);
      setExtRecord(res?.external || null);
      if (res?.external) {
        setSksTotal(Number(res.external.sksTotal ?? 0));
        setKrsSkripsiAktif(Boolean(res.external.krsSkripsiAktif));
        setBebasPerpus(Boolean(res.external.bebasPerpus));
        setPlagiasiPct(Number(res.external.plagiasiPct ?? 0));
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat status simulator eksternal.'));
    } finally {
      setLoadingExt(false);
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await externalApi.getAuditLogs();
      setAuditLogs(res?.logs || []);
    } catch (err) {
      toast.error(extractApiError(err, 'Gagal memuat log audit sistem.'));
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  useEffect(() => {
    if (selectedMahasiswaId) {
      loadExternalStatus(selectedMahasiswaId);
    }
  }, [selectedMahasiswaId, loadExternalStatus]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const handleStudentChange = async (caseIdStr) => {
    const idNum = Number(caseIdStr);
    if (idNum) {
      await selectCase(idNum);
    }
  };

  const applySimulatorUpdate = async (payload, successMsg) => {
    if (!selectedMahasiswaId) return;
    setSimError('');
    setSavingSim(true);
    try {
      const res = await externalApi.updateSimulator(selectedMahasiswaId, payload);
      if (res?.external) {
        setExtRecord(res.external);
        setSksTotal(Number(res.external.sksTotal ?? 0));
        setKrsSkripsiAktif(Boolean(res.external.krsSkripsiAktif));
        setBebasPerpus(Boolean(res.external.bebasPerpus));
        setPlagiasiPct(Number(res.external.plagiasiPct ?? 0));
      }
      if (res?.student) {
        setExtStudent(res.student);
      }
      await refreshCases(selectedCase?.id ?? true);
      await loadAuditLogs();
      toast.success(successMsg || res?.message || 'Parameter simulator berhasil diperbarui.');
    } catch (err) {
      const msg = extractApiError(err, 'Gagal memperbarui parameter simulator API.');
      setSimError(msg);
      toast.error(msg);
    } finally {
      setSavingSim(false);
    }
  };

  const handleSaveManual = async (event) => {
    event.preventDefault();
    const parsedSks = Number(sksTotal);
    const parsedPlagiasi = Number(plagiasiPct);

    if (!Number.isFinite(parsedSks) || parsedSks < 0 || parsedSks > 300) {
      setSimError('Total SKS harus berada di antara 0 hingga 300.');
      return;
    }
    if (!Number.isFinite(parsedPlagiasi) || parsedPlagiasi < 0 || parsedPlagiasi > 100) {
      setSimError('Skor plagiasi harus berada di antara 0% hingga 100%.');
      return;
    }

    await applySimulatorUpdate(
      {
        sksTotal: Math.round(parsedSks),
        krsSkripsiAktif: Boolean(krsSkripsiAktif),
        bebasPerpus: Boolean(bebasPerpus),
        plagiasiPct: Number(parsedPlagiasi.toFixed(2)),
      },
      `Data API SIAKAD/Perpus/Plagiasi ${selectedCase?.mahasiswa?.name} berhasil disimpan.`
    );
  };

  const handlePresetSksFail = async () => {
    await applySimulatorUpdate(
      { sksTotal: 98 },
      'Simulasi SKS < 110 (98 SKS) diterapkan. Uji pada Tahap 2 Validasi API untuk memblokir gateway.'
    );
  };

  const handlePresetPlagiasiFail = async () => {
    await applySimulatorUpdate(
      { plagiasiPct: 32 },
      'Simulasi Plagiasi > 20% (32%) diterapkan. Pendaftaran Sidang Tahap 7 akan ditolak otomatis.'
    );
  };

  const handlePresetRestoreNormal = async () => {
    await applySimulatorUpdate(
      {
        sksTotal: 136,
        krsSkripsiAktif: true,
        bebasPerpus: true,
        plagiasiPct: 10,
      },
      'Seluruh parameter API eksternal dipulihkan ke kondisi normal (memenuhi prasyarat).'
    );
  };

  const snapshotPayload = useMemo(() => {
    if (snapshotTab === 'all') {
      return {
        totalCases: cases.length,
        cases: cases.map((c) => ({
          id: c.id,
          mahasiswa: c.mahasiswa,
          jalur: c.jalur,
          currentStage: c.currentStage,
          stageNumber: c.stageNumber,
          stageStatus: c.stageStatus,
          external: c.external,
          apiValidation: c.apiValidation,
          finalGrading: c.finalGrading,
        })),
      };
    }

    return {
      student: extStudent || selectedCase?.mahasiswa || null,
      external: extRecord || selectedCase?.external || null,
      caseSnapshot: selectedCase
        ? {
            id: selectedCase.id,
            jalur: selectedCase.jalur,
            currentStage: selectedCase.currentStage,
            stageNumber: selectedCase.stageNumber,
            stageStatus: selectedCase.stageStatus,
            apiValidation: selectedCase.apiValidation,
            formApproval: selectedCase.formApproval,
            finalGrading: selectedCase.finalGrading,
          }
        : null,
    };
  }, [snapshotTab, cases, extStudent, extRecord, selectedCase]);

  const formattedSnapshot = useMemo(
    () => JSON.stringify(snapshotPayload, null, 2),
    [snapshotPayload]
  );

  const handleCopySnapshot = async () => {
    try {
      await navigator.clipboard.writeText(formattedSnapshot);
      toast.success('Snapshot JSON berhasil disalin ke papan klip.');
    } catch {
      toast.error('Tidak dapat mengakses papan klip pada browser ini.');
    }
  };

  const filteredLogs = useMemo(() => {
    const query = logSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (logCaseScope === 'ACTIVE' && selectedCase?.id) {
        if (String(log.caseId) !== String(selectedCase.id)) return false;
      }
      if (logRoleFilter !== 'ALL' && log.actorRole !== logRoleFilter) {
        return false;
      }
      if (logPrincipleFilter !== 'ALL' && log.bpiPrinciple !== logPrincipleFilter) {
        return false;
      }
      if (!query) return true;
      return (
        (log.message || '').toLowerCase().includes(query) ||
        (log.actorName || '').toLowerCase().includes(query) ||
        (log.actionType || '').toLowerCase().includes(query) ||
        (log.bpmnElement || '').toLowerCase().includes(query)
      );
    });
  }, [auditLogs, logCaseScope, selectedCase?.id, logRoleFilter, logPrincipleFilter, logSearch]);

  const sksOk = Number(sksTotal) >= 110;
  const plagiasiOk = Number(plagiasiPct) <= 20;
  const stage2PassedPreview = sksOk && krsSkripsiAktif && bebasPerpus;
  const sidangPassedPreview = bebasPerpus && plagiasiOk;
  const selectedStatusMeta =
    STAGE_STATUS_META[selectedCase?.stageStatus] || STAGE_STATUS_META.ACTIVE;

  return (
    <AppShell
      title="Simulator API Eksternal & Audit Log"
      subtitle="Kontrol langsung rekam data SIAKAD, Perpustakaan UTM, dan cek plagiasi untuk menguji gateway penolakan otomatis."
    >
      <div className="space-y-5">
        {loading && cases.length === 0 ? (
          <div className="space-y-4">
            <SkeletonCard lines={5} />
            <SkeletonTable rows={4} />
          </div>
        ) : (
          <>
            {/* Panel 1: Student Selector & Live External API Simulator */}
            <section
              aria-labelledby="simulator-controls-heading"
              className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-hairline">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal
                      className="w-4 h-4 text-utm"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <h2
                      id="simulator-controls-heading"
                      className="text-base font-heading font-semibold text-ink"
                    >
                      Simulator Parameter API SIAKAD, Perpustakaan & Plagiasi
                    </h2>
                  </div>
                  <p className="text-xs text-muted">
                    Perubahan tersimpan langsung ke tabel SQLite external_student_records dan memengaruhi validasi Tahap 2 serta pendaftaran Sidang Tahap 7.
                  </p>
                </div>

                {selectedCase && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusBadge
                      variant={selectedStatusMeta.variant}
                      label={`Tahap ${selectedCase.stageNumber}: ${selectedCase.currentStage}`}
                    />
                    <StatusBadge
                      variant={stage2PassedPreview ? 'valid' : 'rejected'}
                      label={stage2PassedPreview ? 'Prasyarat T2 Lolos' : 'Prasyarat T2 Gagal'}
                    />
                    <StatusBadge
                      variant={sidangPassedPreview ? 'valid' : 'rejected'}
                      label={sidangPassedPreview ? 'Syarat Sidang Lolos' : 'Syarat Sidang Gagal'}
                    />
                  </div>
                )}
              </div>

              {/* Student Selector */}
              <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto] gap-3 items-end p-3.5 rounded-md bg-canvas">
                <div className="space-y-1">
                  <label
                    htmlFor="sim-student-select"
                    className="block text-xs font-label font-medium text-ink"
                  >
                    Pilih Mahasiswa Target Simulasi
                  </label>
                  <select
                    id="sim-student-select"
                    value={selectedCase?.id ? String(selectedCase.id) : ''}
                    onChange={(e) => handleStudentChange(e.target.value)}
                    disabled={savingSim || studentOptions.length === 0}
                    className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:border-utm focus:outline-none"
                  >
                    {studentOptions.map((opt) => (
                      <option key={opt.caseId} value={String(opt.caseId)}>
                        {opt.name} ({opt.nim}) - Tahap {opt.stageNumber}: {opt.currentStage}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    loadExternalStatus(selectedMahasiswaId);
                    loadAuditLogs();
                  }}
                  disabled={loadingExt}
                  className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm disabled:opacity-60 transition-colors"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingExt ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Muat Status API</span>
                </button>
              </div>

              {/* Preset Test Buttons */}
              <div className="space-y-2">
                <p className="text-xs font-label font-semibold uppercase tracking-wide text-muted">
                  Skenario Uji Cepat Gateway (1-Klik)
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    disabled={savingSim || !selectedMahasiswaId}
                    onClick={handlePresetSksFail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-rose-200 bg-semantic-danger-bg text-semantic-danger hover:bg-rose-100 text-xs font-label font-medium disabled:opacity-60 transition-colors"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Uji Gagal SKS &lt; 110</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingSim || !selectedMahasiswaId}
                    onClick={handlePresetPlagiasiFail}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-amber-200 bg-semantic-warning-bg text-semantic-warning hover:bg-amber-100 text-xs font-label font-medium disabled:opacity-60 transition-colors"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Uji Plagiasi &gt; 20%</span>
                  </button>

                  <button
                    type="button"
                    disabled={savingSim || !selectedMahasiswaId}
                    onClick={handlePresetRestoreNormal}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border border-emerald-200 bg-semantic-success-bg text-semantic-success hover:bg-emerald-100 text-xs font-label font-medium disabled:opacity-60 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Pulihkan Normal</span>
                  </button>
                </div>
              </div>

              {simError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-3 rounded-md bg-semantic-danger-bg border border-rose-200 text-xs text-semantic-danger"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{simError}</span>
                </div>
              )}

              {/* Sliders, Inputs & Toggles */}
              <form onSubmit={handleSaveManual} className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* SKS Total */}
                  <div className="p-4 rounded-md bg-canvas space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="sim-sks-input" className="text-xs font-label font-semibold text-ink">
                        Total SKS Lulus (Syarat &gt;= 110)
                      </label>
                      <StatusBadge
                        variant={sksOk ? 'valid' : 'rejected'}
                        label={sksOk ? `${sksTotal} SKS (Memenuhi)` : `${sksTotal} SKS (< 110)`}
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        aria-label="Slider Total SKS"
                        type="range"
                        min={0}
                        max={160}
                        step={1}
                        value={Math.min(160, Math.max(0, Number(sksTotal) || 0))}
                        onChange={(e) => setSksTotal(Number(e.target.value))}
                        disabled={savingSim}
                        className="flex-1 accent-[#0F3D6E]"
                      />
                      <input
                        id="sim-sks-input"
                        type="number"
                        min={0}
                        max={300}
                        value={sksTotal}
                        onChange={(e) => setSksTotal(e.target.value)}
                        disabled={savingSim}
                        className="w-24 h-9 px-2.5 rounded-md border border-hairline bg-surface font-mono tabular-nums text-sm text-ink focus:border-utm focus:outline-none"
                      />
                    </div>
                    <p className="text-xs text-muted">
                      Sumber: API Akademik SIAKAD UTM. Nilai di bawah 110 memblokir Gate Tahap 2.
                    </p>
                  </div>

                  {/* Plagiasi Pct */}
                  <div className="p-4 rounded-md bg-canvas space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="sim-plagiasi-input" className="text-xs font-label font-semibold text-ink">
                        Skor Plagiasi Turnitin/API (Batas &lt;= 20%)
                      </label>
                      <StatusBadge
                        variant={plagiasiOk ? 'valid' : 'rejected'}
                        label={plagiasiOk ? `${plagiasiPct}% (Lolos)` : `${plagiasiPct}% (> 20%)`}
                      />
                    </div>
                    <div className="flex items-center gap-3">
                      <input
                        aria-label="Slider Skor Plagiasi"
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={Math.min(100, Math.max(0, Number(plagiasiPct) || 0))}
                        onChange={(e) => setPlagiasiPct(Number(e.target.value))}
                        disabled={savingSim}
                        className="flex-1 accent-[#0F3D6E]"
                      />
                      <input
                        id="sim-plagiasi-input"
                        type="number"
                        min={0}
                        max={100}
                        step="0.5"
                        value={plagiasiPct}
                        onChange={(e) => setPlagiasiPct(e.target.value)}
                        disabled={savingSim}
                        className="w-24 h-9 px-2.5 rounded-md border border-hairline bg-surface font-mono tabular-nums text-sm text-ink focus:border-utm focus:outline-none"
                      />
                    </div>
                    <p className="text-xs text-muted">
                      Sumber: API Cek Plagiasi. Skor di atas 20% memblokir pendaftaran Sidang Tahap 7.
                    </p>
                  </div>

                  {/* KRS Skripsi Toggle */}
                  <div className="p-4 rounded-md bg-canvas flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-label font-semibold text-ink">
                        Status KRS Skripsi Aktif (SIAKAD)
                      </p>
                      <p className="text-xs text-muted">
                        Wajib Aktif untuk melewati Validasi API Tahap 2.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={krsSkripsiAktif}
                      aria-label="Toggle Status KRS Skripsi Aktif"
                      disabled={savingSim}
                      onClick={() => setKrsSkripsiAktif((prev) => !prev)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-label font-medium transition-colors ${
                        krsSkripsiAktif
                          ? 'bg-semantic-success-bg border-emerald-200 text-semantic-success'
                          : 'bg-semantic-danger-bg border-rose-200 text-semantic-danger'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          krsSkripsiAktif ? 'bg-semantic-success' : 'bg-semantic-danger'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{krsSkripsiAktif ? 'Aktif' : 'Nonaktif'}</span>
                    </button>
                  </div>

                  {/* Bebas Perpus Toggle */}
                  <div className="p-4 rounded-md bg-canvas flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs font-label font-semibold text-ink">
                        Status Bebas Perpustakaan UTM
                      </p>
                      <p className="text-xs text-muted">
                        Wajib Bebas Tanggungan pada Tahap 2 dan Pendaftaran Sidang Tahap 7.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={bebasPerpus}
                      aria-label="Toggle Status Bebas Perpustakaan"
                      disabled={savingSim}
                      onClick={() => setBebasPerpus((prev) => !prev)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs font-label font-medium transition-colors ${
                        bebasPerpus
                          ? 'bg-semantic-success-bg border-emerald-200 text-semantic-success'
                          : 'bg-semantic-danger-bg border-rose-200 text-semantic-danger'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          bebasPerpus ? 'bg-semantic-success' : 'bg-semantic-danger'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{bebasPerpus ? 'Bebas Perpus' : 'Ada Tunggakan'}</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>Uji dampak perubahan pada:</span>
                    <Link
                      to="/mahasiswa/inisiasi"
                      className="text-utm font-label font-medium hover:underline"
                    >
                      Tahap 2 Validasi API
                    </Link>
                    <span aria-hidden="true">/</span>
                    <Link
                      to="/mahasiswa/ujian"
                      className="text-utm font-label font-medium hover:underline"
                    >
                      Tahap 7 Daftar Sidang
                    </Link>
                  </div>

                  <button
                    type="submit"
                    disabled={savingSim || !selectedMahasiswaId}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60 transition-colors"
                  >
                    <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>{savingSim ? 'Menyimpan ke API...' : 'Simpan Parameter Simulator'}</span>
                  </button>
                </div>
              </form>
            </section>

            {/* Panel 3: JSON Database Snapshot Viewer */}
            <section
              aria-labelledby="json-snapshot-heading"
              className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <h2 id="json-snapshot-heading" className="text-base font-heading font-semibold text-ink">
                    Penampil Snapshot Basis Data SQLite (JSON)
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Pilih cakupan snapshot JSON"
                    className="inline-flex items-center gap-1 p-1 rounded-md bg-elevated border border-hairline"
                  >
                    <button
                      type="button"
                      aria-pressed={snapshotTab === 'selected'}
                      onClick={() => setSnapshotTab('selected')}
                      className={`px-2.5 py-1 rounded-sm text-xs font-label font-medium transition-colors ${
                        snapshotTab === 'selected'
                          ? 'bg-utm text-white'
                          : 'text-muted hover:text-ink hover:bg-surface'
                      }`}
                    >
                      Mahasiswa Fokus
                    </button>
                    <button
                      type="button"
                      aria-pressed={snapshotTab === 'all'}
                      onClick={() => setSnapshotTab('all')}
                      className={`px-2.5 py-1 rounded-sm text-xs font-label font-medium transition-colors ${
                        snapshotTab === 'all'
                          ? 'bg-utm text-white'
                          : 'text-muted hover:text-ink hover:bg-surface'
                      }`}
                    >
                      Semua Kasus ({cases.length})
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopySnapshot}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm"
                  >
                    <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Salin JSON</span>
                  </button>
                </div>
              </div>

              <pre className="p-4 rounded-md bg-canvas border border-hairline text-xs font-mono text-ink overflow-x-auto max-h-80 leading-relaxed">
                {formattedSnapshot}
              </pre>
            </section>

            {/* Panel 4: Filterable Audit Log Table */}
            <section
              aria-labelledby="audit-log-heading"
              className="bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-hairline">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <div>
                    <h2 id="audit-log-heading" className="text-base font-heading font-semibold text-ink">
                      Log Audit Otomasi & Aktivitas BPMN ({filteredLogs.length})
                    </h2>
                    <p className="text-xs text-muted">
                      Rekam jejak seluruh eksekusi Service Task, gerbang XOR/AND, dan perubahan simulator lintas aktor.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={loadAuditLogs}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-ink hover:border-utm disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingLogs ? 'animate-spin' : ''}`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Segarkan Log</span>
                </button>
              </div>

              {/* Filters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-subtle absolute left-3 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Cari pesan atau elemen BPMN"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder="Cari pesan, aksi, atau elemen..."
                    className="w-full h-9 pl-8 pr-3 rounded-md border border-hairline bg-surface text-xs text-ink placeholder:text-subtle focus:border-utm focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Filter peran aktor log"
                  value={logRoleFilter}
                  onChange={(e) => setLogRoleFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label text-ink focus:border-utm focus:outline-none"
                >
                  <option value="ALL">Semua Peran Aktor</option>
                  {Object.values(ROLE_MAP).map((r) => (
                    <option key={r.key} value={r.key}>
                      {r.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter prinsip BPI"
                  value={logPrincipleFilter}
                  onChange={(e) => setLogPrincipleFilter(e.target.value)}
                  className="h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label text-ink focus:border-utm focus:outline-none"
                >
                  <option value="ALL">Semua Prinsip BPI</option>
                  {BPI_PRINCIPLES.map((p) => (
                    <option key={p} value={p}>
                      Prinsip: {p}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter cakupan kasus mahasiswa"
                  value={logCaseScope}
                  onChange={(e) => setLogCaseScope(e.target.value)}
                  className="h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label text-ink focus:border-utm focus:outline-none"
                >
                  <option value="ALL">Semua Kasus Mahasiswa</option>
                  <option value="ACTIVE">
                    Hanya {selectedCase?.mahasiswa?.name || 'Mahasiswa Terpilih'}
                  </option>
                </select>
              </div>

              {loadingLogs && auditLogs.length === 0 ? (
                <SkeletonTable rows={5} />
              ) : filteredLogs.length === 0 ? (
                <div className="p-6 rounded-md bg-canvas border border-hairline text-center space-y-1">
                  <Cpu className="w-5 h-5 text-subtle mx-auto" strokeWidth={1.75} aria-hidden="true" />
                  <p className="text-sm font-heading font-semibold text-ink">
                    Tidak ada entri log audit yang cocok dengan filter
                  </p>
                  <p className="text-xs text-muted">
                    Ubah kata kunci pencarian atau reset filter peran/prinsip BPI.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-hairline rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-elevated border-b border-hairline text-muted font-label">
                        <th scope="col" className="px-3.5 py-2.5 font-medium">
                          Waktu
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-medium">
                          Aktor
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-medium">
                          Elemen BPMN & Aksi
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-medium">
                          Prinsip BPI
                        </th>
                        <th scope="col" className="px-3.5 py-2.5 font-medium">
                          Keterangan Kejadian
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline bg-surface">
                      {filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-canvas transition-colors">
                          <td className="px-3.5 py-2.5 font-mono tabular-nums text-xs text-subtle whitespace-nowrap align-top">
                            {formatDateTime(log.createdAt)}
                          </td>
                          <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                            <p className="font-heading font-semibold text-ink">
                              {log.actorName || log.actorRole}
                            </p>
                            <p className="text-xs font-mono text-muted">
                              {ROLE_MAP[log.actorRole]?.label || log.actorRole}
                              {log.caseId ? ` | Kasus #${log.caseId}` : ''}
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5 align-top max-w-[230px]">
                            <p className="font-mono text-xs text-utm font-semibold break-words">
                              {log.actionType}
                            </p>
                            <p className="text-xs text-muted mt-0.5">
                              {log.bpmnElement || '-'}
                            </p>
                          </td>
                          <td className="px-3.5 py-2.5 align-top whitespace-nowrap">
                            {log.bpiPrinciple ? (
                              <StatusBadge variant="info" label={log.bpiPrinciple} />
                            ) : (
                              <span className="text-subtle">-</span>
                            )}
                          </td>
                          <td className="px-3.5 py-2.5 align-top text-ink leading-relaxed max-w-md">
                            {log.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}

export default APISimulatorPage;
