import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  BookCheck,
  CheckCircle2,
  Cpu,
  Database,
  FileCheck2,
  GitBranch,
  UserCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi } from '../../api/client';
import { AppShell } from '../../components/layout/AppShell';
import { StatusBadge } from '../../components/common/StatusBadge';
import { FileUploadDropzone } from '../../components/common/FileUploadDropzone';
import { SkeletonCard } from '../../components/common/SkeletonBlock';
import { useAuth } from '../../context/AuthContext';

export function InisiasiMBKM() {
  const navigate = useNavigate();
  const { user, lecturers, activeCase, loading, refreshCases, quickSwitchRole } = useAuth();

  const coAdvisors = useMemo(() => {
    const filtered = (lecturers || []).filter(
      (item) => item.role === 'dospem_lain'
    );
    if (filtered.length > 0) return filtered;
    if ((lecturers || []).length > 0) return lecturers;
    return activeCase?.dospemLain ? [activeCase.dospemLain] : [];
  }, [lecturers, activeCase]);

  const [jalur, setJalur] = useState('Skripsi Reguler');
  const [posisiWali, setPosisiWali] = useState('');
  const [dospemLainId, setDospemLainId] = useState('');
  const [topik, setTopik] = useState('');
  const [mbkmFile, setMbkmFile] = useState(null);

  const [submittingStage1, setSubmittingStage1] = useState(false);
  const [validatingApi, setValidatingApi] = useState(false);
  const [stage1Error, setStage1Error] = useState(null);
  const [stage2Error, setStage2Error] = useState(null);
  const [missingList, setMissingList] = useState([]);

  useEffect(() => {
    if (!activeCase) return;
    setJalur(
      activeCase.jalur === 'MBKM Riset' ? 'MBKM Riset' : 'Skripsi Reguler'
    );
    setPosisiWali(activeCase.posisiDosenWali ? activeCase.posisiWali : '');
    const fallbackCoAdvisorId =
      activeCase.dospemLain?.id || coAdvisors[0]?.id || '';
    setDospemLainId(fallbackCoAdvisorId ? String(fallbackCoAdvisorId) : '');
    setTopik(activeCase.topik || '');
    setMbkmFile(null);
    setStage1Error(null);
    setStage2Error(null);
    setMissingList([]);
  }, [activeCase?.id, activeCase?.jalur, activeCase?.posisiWali, activeCase?.posisiDosenWali, activeCase?.dospemLain?.id, activeCase?.topik, coAdvisors]);

  const isStage1Active = activeCase?.currentStage === 'INITIATION';
  const isStage1Done = (activeCase?.stageNumber ?? 1) >= 2;
  const isStage2Active = activeCase?.currentStage === 'API_VALIDATION';
  const isStage2Done = (activeCase?.stageNumber ?? 1) >= 3;
  const isBlocked =
    activeCase?.currentStage === 'API_VALIDATION' &&
    activeCase?.stageStatus === 'GATEWAY_BLOCKED';

  const handleStage1Submit = async (event) => {
    event.preventDefault();
    if (!activeCase) return;

    const trimmedTopik = topik.trim();
    if (!trimmedTopik) {
      setStage1Error('Topik rencana skripsi wajib diisi.');
      return;
    }
    if (!posisiWali) {
      setStage1Error('Pilih posisi Dosen Wali sebagai DP 1 atau DP 2.');
      return;
    }
    if (!dospemLainId) {
      setStage1Error('Pilih Dosen Pembimbing pendamping terlebih dahulu.');
      return;
    }
    if (jalur === 'MBKM Riset' && !mbkmFile) {
      setStage1Error(
        'Untuk jalur MBKM Riset, unggah berkas PDF laporan konversi Bab 1-5 terlebih dahulu.'
      );
      return;
    }

    setSubmittingStage1(true);
    setStage1Error(null);
    try {
      const payload = {
        jalur,
        posisi_dosen_wali: posisiWali === 'Dospem 2' ? 'DP2' : 'DP1',
        dospemLainId: Number(dospemLainId),
        topik: trimmedTopik,
      };
      if (jalur === 'MBKM Riset' && mbkmFile) {
        payload.file = mbkmFile;
      }
      const res = await skripsiApi.initiate(activeCase.id, payload);
      await refreshCases(activeCase.id);
      setMbkmFile(null);
      toast.success(
        res?.message ||
          (jalur === 'MBKM Riset'
            ? 'Laporan MBKM lolos rubrik otomatis dan menunggu pengesahan 1-Klik Prodi.'
            : 'Inisiasi Skripsi Reguler selesai. Lanjut ke Validasi API.')
      );
    } catch (err) {
      const message = extractApiError(
        err,
        'Gagal menyimpan inisiasi jalur skripsi.'
      );
      setStage1Error(message);
      toast.error(message);
    } finally {
      setSubmittingStage1(false);
    }
  };

  const handleRunApiValidation = async () => {
    if (!activeCase) return;
    setValidatingApi(true);
    setStage2Error(null);
    setMissingList([]);

    try {
      const res = await skripsiApi.validateApi(activeCase.id);
      await refreshCases(activeCase.id);
      toast.success(
        res?.message ||
          'Validasi otomatis SIAKAD & Perpustakaan lulus. Lanjut ke Tahap 3.'
      );
    } catch (err) {
      const missing = err?.response?.data?.missingPrerequisites || [];
      const message = extractApiError(
        err,
        'Prasyarat akademik belum terpenuhi pada pengecekan API SIAKAD & Perpustakaan.'
      );
      setMissingList(Array.isArray(missing) ? missing : []);
      setStage2Error(message);
      try {
        await refreshCases(activeCase.id);
      } catch {
        // Ignore secondary refresh errors
      }
      toast.error(message);
    } finally {
      setValidatingApi(false);
    }
  };

  const handleSwitchToProdi = async () => {
    try {
      await quickSwitchRole('prodi');
      toast.success('Beralih ke peran Prodi untuk pengesahan ekuivalensi MBKM.');
      navigate('/prodi/ekuivalensi');
    } catch {
      toast.error('Gagal beralih peran ke Prodi.');
    }
  };

  const ext = activeCase?.external || {};
  const sksPassed = (ext.sksTotal ?? 0) >= 110;
  const krsPassed = Boolean(ext.krsSkripsiAktif);
  const perpusPassed = Boolean(ext.bebasPerpus);

  return (
    <AppShell
      title="Inisiasi Jalur Skripsi & Validasi Prasyarat API"
      subtitle="Tahap 1 (Gateway XOR Reguler vs MBKM Riset) dan Tahap 2 (Service Task Integrasi SIAKAD & Perpustakaan tanpa unggah manual)."
    >
      {loading && !activeCase ? (
        <div className="space-y-4">
          <SkeletonCard lines={5} />
          <SkeletonCard lines={4} />
        </div>
      ) : !activeCase ? (
        <div className="bg-surface border border-hairline rounded-lg p-6 text-center space-y-2">
          <p className="text-sm font-heading font-semibold text-ink">
            Belum ada berkas mahasiswa aktif
          </p>
          <p className="text-xs text-muted">
            Pilih mahasiswa pada pemilih kasus di bilah atas atau kembali ke Ringkasan Portal.
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-md bg-utm text-white text-xs font-label font-medium"
          >
            <span>Buka Ringkasan Portal</span>
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {user?.role !== 'mahasiswa' && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg bg-semantic-info-bg border border-semantic-info/30 text-xs text-semantic-info">
              <span>
                Anda sedang masuk sebagai <strong>{user?.role}</strong>. Tampilan ini adalah ruang kerja Mahasiswa untuk Tahap 1 dan Tahap 2.
              </span>
              <button
                type="button"
                onClick={() => quickSwitchRole('mahasiswa', activeCase.mahasiswaId)}
                className="px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
              >
                Masuk sebagai {activeCase.mahasiswa?.name}
              </button>
            </div>
          )}

          {/* Stage 1 Panel */}
          <section
            aria-labelledby="stage1-heading"
            className="bg-surface border border-hairline rounded-lg p-5 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-hairline">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <GitBranch className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <h2 id="stage1-heading" className="text-base font-heading font-semibold text-ink">
                    Tahap 1: Inisiasi Jalur & Penetapan Pembimbing
                  </h2>
                </div>
                <p className="text-xs text-muted">
                  Data Dosen Wali ditarik otomatis dari SIAKAD. Pilih jalur Skripsi Reguler atau MBKM Riset serta pasangan pembimbing pendamping.
                </p>
              </div>
              <StatusBadge
                variant={isStage1Done ? 'valid' : activeCase.mbkm?.rubrikAutoOk && !activeCase.mbkm?.prodiApproved ? 'waiting' : 'info'}
                label={
                  isStage1Done
                    ? 'Tahap 1 Selesai'
                    : activeCase.mbkm?.rubrikAutoOk && !activeCase.mbkm?.prodiApproved
                      ? 'Menunggu Pengesahan Prodi'
                      : 'Aktif'
                }
              />
            </div>

            {stage1Error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-xs text-semantic-danger"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <span>{stage1Error}</span>
              </div>
            )}

            {/* Auto-filled Dosen Wali info strip */}
            <div className="p-3.5 rounded-md bg-canvas flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <UserCheck className="w-4 h-4 text-utm shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-label text-muted">
                    Dosen Wali (Otomatis dari SIAKAD)
                  </p>
                  <p className="text-sm font-semibold text-ink truncate">
                    {activeCase.dosenWali?.name || '-'}
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono tabular-nums text-muted">
                NIP {activeCase.dosenWali?.nip || '-'}
              </span>
            </div>

            {isStage1Done ? (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-1">
                <div>
                  <dt className="text-xs font-label text-muted">Jalur Terpilih</dt>
                  <dd className="font-semibold text-ink mt-0.5">{activeCase.jalur}</dd>
                </div>
                <div>
                  <dt className="text-xs font-label text-muted">Peran Dosen Wali & Pasangan</dt>
                  <dd className="font-medium text-ink mt-0.5">
                    {activeCase.posisiWali} ({activeCase.dosenWali?.name}) &{' '}
                    {activeCase.dospemLain?.name}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs font-label text-muted">Topik Skripsi</dt>
                  <dd className="text-ink mt-0.5">{activeCase.topik || '-'}</dd>
                </div>
                {activeCase.jalur === 'MBKM Riset' && (
                  <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-1">
                    <StatusBadge
                      variant={activeCase.mbkm?.rubrikAutoOk ? 'valid' : 'neutral'}
                      label={
                        activeCase.mbkm?.rubrikAutoOk
                          ? `Rubrik Otomatis Lolos (${activeCase.mbkm?.fileName})`
                          : 'Belum Ada Laporan MBKM'
                      }
                    />
                    <StatusBadge
                      variant={activeCase.mbkm?.prodiApproved ? 'valid' : 'waiting'}
                      label={
                        activeCase.mbkm?.prodiApproved
                          ? 'Disahkan Prodi (1-Klik)'
                          : 'Menunggu Pengesahan Prodi'
                      }
                    />
                  </div>
                )}
              </dl>
            ) : (
              <form onSubmit={handleStage1Submit} className="space-y-4">
                <div className="space-y-2">
                  <span className="block text-[13px] font-label font-medium text-ink">
                    Pilih Jalur Tugas Akhir (Gateway XOR)
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      {
                        value: 'Skripsi Reguler',
                        title: 'Skripsi Reguler',
                        desc: 'Langsung menuju Tahap 2 Validasi API SIAKAD & Perpustakaan.',
                      },
                      {
                        value: 'MBKM Riset',
                        title: 'MBKM Riset (Konversi)',
                        desc: 'Unggah laporan baku Bab 1-5 untuk cek rubrik otomatis & pengesahan 1-klik Prodi.',
                      },
                    ].map((opt) => {
                      const active = jalur === opt.value;
                      return (
                        <label
                          key={opt.value}
                          className={`flex items-start gap-3 p-3.5 rounded-md border cursor-pointer transition-colors duration-150 ${
                            active
                              ? 'bg-utm-soft/60 border-utm'
                              : 'bg-canvas border-hairline hover:border-utm/50'
                          }`}
                        >
                          <input
                            type="radio"
                            name="jalur"
                            value={opt.value}
                            checked={active}
                            onChange={(e) => setJalur(e.target.value)}
                            disabled={submittingStage1}
                            className="mt-1 accent-[#0F3D6E]"
                          />
                          <div className="space-y-0.5">
                            <span className="block text-sm font-heading font-semibold text-ink">
                              {opt.title}
                            </span>
                            <span className="block text-xs text-muted leading-snug">
                              {opt.desc}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="inisiasi-posisi-wali"
                      className="block text-[13px] font-label font-medium text-ink"
                    >
                      Posisi Peran Dosen Wali
                    </label>
                    <select
                      id="inisiasi-posisi-wali"
                      value={posisiWali}
                      onChange={(e) => setPosisiWali(e.target.value)}
                      disabled={submittingStage1}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm"
                    >
                      <option value="" disabled>Pilih posisi Dosen Wali</option>
                      <option value="Dospem 1">Jadikan DP 1</option>
                      <option value="Dospem 2">Jadikan DP 2</option>
                    </select>
                    {posisiWali && <p className="text-xs text-muted">
                      DP 1 terpilih ({(posisiWali === 'Dospem 1'
                        ? activeCase.dosenWali?.name
                        : coAdvisors.find((item) => String(item.id) === String(dospemLainId))?.name) || 'belum dipilih'})
                      {' '}akan menjadi Ketua Penguji Sempro dan Sidang.
                    </p>}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="inisiasi-dospem-lain"
                      className="block text-[13px] font-label font-medium text-ink"
                    >
                      Pasangan pembimbing {posisiWali && (posisiWali === 'Dospem 1' ? '(DP 2)' : '(DP 1)')}
                    </label>
                    <select
                      id="inisiasi-dospem-lain"
                      value={dospemLainId}
                      onChange={(e) => setDospemLainId(e.target.value)}
                      disabled={submittingStage1}
                      className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink focus:outline-none focus:border-utm"
                    >
                      <option value="">Pilih Dosen Pembimbing</option>
                      {coAdvisors.map((dosen) => {
                        const used = dosen.kuotaTerpakai ?? dosen.kuota_terpakai ?? 0;
                        const max = dosen.kuotaMaks ?? dosen.kuota_maks ?? 10;
                        return (
                          <option key={dosen.id} value={String(dosen.id)}>
                            {dosen.name} (Kuota {used}/{max})
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="inisiasi-topik"
                    className="block text-[13px] font-label font-medium text-ink"
                  >
                    Topik Awal Penelitian Skripsi
                  </label>
                  <input
                    id="inisiasi-topik"
                    type="text"
                    value={topik}
                    onChange={(e) => setTopik(e.target.value)}
                    disabled={submittingStage1}
                    placeholder="Masukkan fokus bidang atau topik penelitian skripsi"
                    className="w-full h-10 px-3 rounded-md border border-hairline bg-surface text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-utm"
                  />
                </div>

                {jalur === 'MBKM Riset' && (
                  <div className="p-4 rounded-md bg-canvas space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-heading font-semibold text-ink">
                          Konversi Laporan MBKM Riset (Format Baku Bab 1-5)
                        </h3>
                        <p className="text-xs text-muted mt-0.5">
                          Sistem mengecek kelengkapan rubrik secara otomatis sebelum diteruskan ke Koordinator Prodi.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge
                          variant={activeCase.mbkm?.rubrikAutoOk ? 'valid' : 'neutral'}
                          label={
                            activeCase.mbkm?.rubrikAutoOk
                              ? 'Rubrik Otomatis: Lolos'
                              : 'Rubrik Otomatis: Menunggu PDF'
                          }
                        />
                        <StatusBadge
                          variant={activeCase.mbkm?.prodiApproved ? 'valid' : 'waiting'}
                          label={
                            activeCase.mbkm?.prodiApproved
                              ? 'Disahkan'
                              : 'Menunggu Pengesahan Prodi'
                          }
                        />
                      </div>
                    </div>

                    <FileUploadDropzone
                      id="mbkm-report-pdf"
                      file={mbkmFile}
                      existingFileName={activeCase.mbkm?.fileName}
                      existingFileUrl={activeCase.mbkm?.fileUrl}
                      onFileSelect={setMbkmFile}
                      disabled={submittingStage1}
                      label="Unggah Laporan Konversi MBKM Riset (PDF)"
                      helperText="Format PDF (.pdf) standar Bab 1-5, ukuran maksimal 10 MB."
                    />

                    {activeCase.mbkm?.rubrikAutoOk && !activeCase.mbkm?.prodiApproved && (
                      <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-md bg-semantic-warning-bg border border-semantic-warning/30 text-xs text-semantic-warning">
                        <span>
                          Laporan konversi sudah lolos pengecekan rubrik otomatis dan sedang menunggu pengesahan 1-klik dari Prodi.
                        </span>
                        <button
                          type="button"
                          onClick={handleSwitchToProdi}
                          className="px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover shrink-0"
                        >
                          Buka Antrean Prodi (1-Klik)
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-hairline">
                  <button
                    type="submit"
                    disabled={submittingStage1 || !isStage1Active}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
                  >
                    <FileCheck2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {submittingStage1
                        ? 'Memproses Inisiasi...'
                        : jalur === 'MBKM Riset'
                          ? 'Unggah & Cek Rubrik MBKM'
                          : 'Simpan & Lanjut ke Validasi API'}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </section>

          {/* Stage 2 Panel */}
          <section
            aria-labelledby="stage2-heading"
            className="bg-surface border border-hairline rounded-lg p-5 space-y-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-hairline">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Database className="w-4 h-4 text-utm" strokeWidth={1.75} aria-hidden="true" />
                  <h2 id="stage2-heading" className="text-base font-heading font-semibold text-ink">
                    Tahap 2: Validasi Otomatis API SIAKAD & Perpustakaan
                  </h2>
                </div>
                <p className="text-xs text-muted">
                  Tanpa unggah dokumen manual. Service Task memeriksa SKS minimal 110, status KRS Skripsi aktif, dan bebas tanggungan perpustakaan secara langsung.
                </p>
              </div>
              <StatusBadge
                variant={
                  isStage2Done
                    ? 'valid'
                    : isBlocked
                      ? 'rejected'
                      : isStage2Active
                        ? 'info'
                        : 'neutral'
                }
                label={
                  isStage2Done
                    ? 'Prasyarat Terpenuhi'
                    : isBlocked
                      ? 'Gateway Terblokir'
                      : isStage2Active
                        ? 'Siap Divalidasi'
                        : 'Menunggu Tahap 1'
                }
              />
            </div>

            {/* 3 Automated Prerequisite Checks */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-md bg-canvas space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-label font-medium text-muted">
                    Total SKS (&gt;= 110)
                  </span>
                  <StatusBadge
                    variant={sksPassed ? 'valid' : 'rejected'}
                    label={sksPassed ? 'Memenuhi' : 'Kurang'}
                  />
                </div>
                <p className="text-lg font-heading font-semibold font-mono tabular-nums text-ink">
                  {ext.sksTotal ?? 0} SKS
                </p>
                <p className="text-xs text-muted">Sumber: API Akademik SIAKAD</p>
              </div>

              <div className="p-3.5 rounded-md bg-canvas space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-label font-medium text-muted">
                    KRS Skripsi Aktif
                  </span>
                  <StatusBadge
                    variant={krsPassed ? 'valid' : 'rejected'}
                    label={krsPassed ? 'Aktif' : 'Nonaktif'}
                  />
                </div>
                <p className="text-lg font-heading font-semibold text-ink">
                  {krsPassed ? 'Terprogram' : 'Belum Aktif'}
                </p>
                <p className="text-xs text-muted">Sumber: API KRS SIAKAD</p>
              </div>

              <div className="p-3.5 rounded-md bg-canvas space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-label font-medium text-muted">
                    Bebas Perpustakaan
                  </span>
                  <StatusBadge
                    variant={perpusPassed ? 'valid' : 'rejected'}
                    label={perpusPassed ? 'Bebas' : 'Tunggakan'}
                  />
                </div>
                <p className="text-lg font-heading font-semibold text-ink">
                  {perpusPassed ? 'Bebas Tanggungan' : 'Ada Tanggungan'}
                </p>
                <p className="text-xs text-muted">Sumber: API Perpustakaan UTM</p>
              </div>
            </div>

            {(isBlocked || stage2Error || activeCase.apiValidation?.failReason) && (
              <div
                role="alert"
                className="p-4 rounded-md bg-semantic-danger-bg border border-semantic-danger/30 text-semantic-danger space-y-2.5"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                  <div className="space-y-1 text-xs">
                    <p className="font-label font-semibold text-sm">
                      Validasi Otomatis Ditolak oleh Gateway XOR
                    </p>
                    <p>
                      {stage2Error ||
                        activeCase.apiValidation?.failReason ||
                        'Prasyarat akademik belum terpenuhi.'}
                    </p>
                    {missingList.length > 0 && (
                      <ul className="list-disc pl-4 space-y-0.5 pt-1">
                        {missingList.map((reason, idx) => (
                          <li key={idx}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <Link
                    to="/sistem/simulator"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white text-xs font-label font-medium hover:bg-utm-hover"
                  >
                    <Cpu className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Perbaiki di Simulator API (/sistem/simulator)</span>
                  </Link>
                </div>
              </div>
            )}

            {isStage2Done ? (
              <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-md bg-semantic-success-bg border border-semantic-success/30 text-xs text-semantic-success">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    Validasi API SIAKAD dan Perpustakaan lulus otomatis. Berkas telah masuk ke Tahap 3 (1 Form Terpadu).
                  </span>
                </div>
                <Link
                  to="/mahasiswa/form-terpadu"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover"
                >
                  <span>Buka 1 Form Terpadu</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-hairline">
                <p className="text-xs text-muted">
                  {isStage1Active
                    ? 'Selesaikan inisiasi jalur pada Tahap 1 untuk mengaktifkan tombol validasi API.'
                    : 'Klik tombol di samping untuk menjalankan Service Task validasi otomatis.'}
                </p>
                <button
                  type="button"
                  onClick={handleRunApiValidation}
                  disabled={!isStage2Active || validatingApi}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium transition-colors duration-150 disabled:opacity-60"
                >
                  <BookCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>
                    {validatingApi
                      ? 'Memeriksa API SIAKAD & Perpus...'
                      : 'Jalankan Validasi Otomatis (API SIAKAD & Perpus)'}
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}

export default InisiasiMBKM;
