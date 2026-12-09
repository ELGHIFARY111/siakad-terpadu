import { useState } from 'react';
import { toast } from 'sonner';
import { extractApiError, skripsiApi, ujianApi } from '../../api/client';
import { ExamPanel, PANEL_LABELS } from '../../components/common/ExamPanel';
import { SLACountdown } from '../../components/common/SLACountdown';
import { AppShell } from '../../components/layout/AppShell';
import { useAuth } from '../../context/AuthContext';

const fieldClass = 'w-full rounded-md border border-hairline bg-surface px-3 py-2 text-sm focus:border-utm focus:outline-none';
const buttonClass = 'rounded-md bg-utm px-4 py-2 text-sm font-semibold text-white hover:bg-utm-hover disabled:opacity-60';
const scoreFields = ['nilaiDp1', 'nilaiDp2', 'nilaiPengujiUtama', 'nilaiPengujiAnggota'];

function PanelAction({ dossier, session, role, mode, onSave }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const isSidang = session.jenis === 'SIDANG';
  const approval = isSidang ? ujianApi.validateSidangRevisi : ujianApi.validateSemproRevisi;
  const result = isSidang ? ujianApi.submitSidangResult : ujianApi.submitSemproResult;
  const final = dossier.finalGrading;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    const catatan = fields.get('catatan')?.trim();
    setSaving(true);
    setError('');
    try {
      if (mode === 'revisi') {
        await approval(dossier.id, { role, approved: event.nativeEvent.submitter?.value !== 'tolak', catatan });
      } else if (mode === 'nilai') {
        await skripsiApi.ratifyGrade(dossier.id, { role, nilai: fields.get('nilai') });
      } else if (role === 'dp1') {
        const grades = isSidang
          ? Object.fromEntries(scoreFields.map((field) => [field, fields.get(field)]))
          : { nilaiSempro: fields.get('nilai') };
        await result(dossier.id, { ...grades, keputusan: fields.get('keputusan'), catatanRevisi: catatan });
      } else {
        await ujianApi.evaluate(dossier.id, session.jenis, { role, nilai: fields.get('nilai'), catatan });
      }
      await onSave(dossier.id);
      toast.success('Tindakan majelis tersimpan.');
    } catch (err) {
      setError(extractApiError(err, 'Gagal menyimpan tindakan majelis.'));
    } finally {
      setSaving(false);
    }
  };

  if (session.status === 'PENDING_ACC') {
    return <p className="text-sm text-muted">Pengajuan Sempro masih menunggu ACC pembimbing di halaman Persetujuan &amp; ACC.</p>;
  }
  if (session.status === 'REJECTED_ACC') {
    return <p className="text-sm text-muted">Pengajuan Sempro dikembalikan untuk perbaikan mahasiswa.</p>;
  }
  if (session.status === 'READY_TO_SCHEDULE') {
    return <p className="text-sm text-muted">Sudah di-ACC pembimbing. Menunggu penjadwalan ruangan &amp; penguji oleh Prodi.</p>;
  }
  if (mode === 'revisi' && (session.status !== 'REVISI' || !session.revisiFileUrl || dossier.stageStatus === 'REWORK_REQUIRED')) {
    return <p className="text-sm text-muted">Menunggu unggahan revisi mahasiswa.</p>;
  }
  if (mode === 'nilai' && !final.qrHash) return <p className="text-sm text-muted">Menunggu dokumen akhir dan QR pengesahan.</p>;
  if (mode === 'nilai' && final.sah?.[role]) return <p className="text-sm text-muted">Nilai Anda sudah disahkan.</p>;
  if (mode === 'revisi' && session.revisiDisetujui?.[role]) return <p className="text-sm text-muted">Revisi sudah Anda validasi.</p>;
  if (mode === 'acara' && session.status !== 'SCHEDULED') return <p className="text-sm text-muted">Berita acara telah ditutup.</p>;
  if (mode === 'acara' && role === 'dp2') return <p className="text-sm text-muted">Berita acara disahkan oleh DP 1 selaku Ketua Penguji.</p>;

  const chairForm = mode === 'acara' && role === 'dp1';
  return (
    <form onSubmit={handleSubmit} className="space-y-3 border-t border-hairline pt-4">
      {error && <p role="alert" className="text-sm text-semantic-danger">{error}</p>}
      {chairForm && (
        <label className="block space-y-1 text-sm">
          <span>Keputusan ujian</span>
          <select className={fieldClass} name="keputusan">
            <option value="lulus">Lulus tanpa revisi</option>
            <option value="revisi">Lulus dengan revisi</option>
            <option value="mengulang">Tidak lulus / mengulang</option>
          </select>
        </label>
      )}
      {chairForm && isSidang ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {Object.entries(PANEL_LABELS).map(([member, label], index) => (
            <label key={member} className="block space-y-1 text-sm">
              <span>Draft nilai {label}</span>
              <input name={scoreFields[index]} type="number" min="0" max="100" step="0.01" required
                defaultValue={session.draftNilai?.[member] ?? ''} className={fieldClass} />
            </label>
          ))}
        </div>
      ) : mode !== 'revisi' && (
        <label className="block space-y-1 text-sm">
          <span>{mode === 'nilai' ? 'Nilai akhir' : chairForm ? 'Nilai Sempro' : 'Nilai evaluasi'}</span>
          <input name="nilai" type="number" min="0" max="100" step="0.01" required
            readOnly={mode === 'nilai' && session.draftNilai?.[role] != null}
            defaultValue={(chairForm ? session.nilaiSempro : session.draftNilai?.[role]) ?? ''} className={fieldClass} />
        </label>
      )}
      {mode !== 'nilai' && (
        <label className="block space-y-1 text-sm">
          <span>{mode === 'revisi' ? 'Catatan validasi' : 'Catatan evaluasi atau revisi'}</span>
          <textarea name="catatan" className={fieldClass} rows={3} defaultValue={session.evaluasi?.[role] || ''} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" value="setuju" disabled={saving} className={buttonClass}>
          {saving ? 'Menyimpan…' : mode === 'nilai' ? 'Sahkan nilai' : mode === 'revisi' ? 'Setujui revisi' : chairForm ? 'Sahkan berita acara' : 'Simpan evaluasi'}
        </button>
        {mode === 'revisi' && (
          <button type="submit" value="tolak" disabled={saving} className="rounded-md border border-hairline px-4 py-2 text-sm text-semantic-danger">
            Tolak revisi
          </button>
        )}
      </div>
    </form>
  );
}

export function ExamPanelWorkspace({ initialMode = 'acara' }) {
  const { user, cases, activeCase, selectCase, refreshCases } = useAuth();
  const [selectedMode, setSelectedMode] = useState(null);
  const stage = activeCase?.currentStage;
  const kind = stage === 'SEMPRO' ? 'SEMPRO' : 'SIDANG';
  const session = activeCase?.ujianSessions?.slice().reverse().find((entry) => entry.jenis === kind);
  const member = Object.keys(PANEL_LABELS).find((role) => session?.majelis?.[role]?.id === user?.id);
  const modes = stage === 'FINAL_GRADING' || stage === 'COMPLETED' ? [['nilai', 'Pengesahan nilai']]
    : [['acara', 'Berita acara'], ['revisi', 'Validasi revisi']];
  const mode = modes.some(([key]) => key === selectedMode) ? selectedMode
    : modes.some(([key]) => key === initialMode) ? initialMode : modes[0][0];
  const approvals = mode === 'nilai' ? activeCase?.finalGrading?.sah
    : mode === 'revisi' ? session?.revisiDisetujui : null;

  const examCases = cases.filter((c) => (c.ujianSessions || []).length > 0);

  return (
    <AppShell title="Ujian, Revisi & Nilai" subtitle={member ? PANEL_LABELS[member] : 'Penilaian Seminar Proposal dan Sidang Skripsi'}>
      <div className="space-y-4">
        {examCases.length > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            {examCases.map((c) => {
              const active = c.id === activeCase?.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => selectCase(c.id)}
                  className={`px-3 py-1.5 rounded-md border text-xs font-label font-medium transition-colors ${
                    active
                      ? 'bg-utm text-white border-utm'
                      : 'bg-surface border-hairline text-ink hover:border-utm'
                  }`}
                >
                  {c.mahasiswa?.name} ({c.currentStage})
                </button>
              );
            })}
          </div>
        )}

        <section className="space-y-4 rounded-lg border border-hairline bg-surface p-5">
          <h2 className="font-heading text-base font-semibold">
            {session ? `${kind === 'SEMPRO' ? 'Seminar Proposal' : 'Sidang Skripsi'} — ${activeCase?.mahasiswa?.name}` : 'Susunan Majelis'}
          </h2>
          {session && session.tanggal && (
            <p className="text-sm text-muted">{session.tanggal} · {session.jamSlot} · {session.ruang}</p>
          )}
          <ExamPanel members={session?.majelis || activeCase?.majelis} approvals={approvals}
            scores={mode === 'nilai' ? session?.draftNilai : null} advisorId={activeCase?.dosenWali?.id} />
          {session && (
            <>
              <div aria-label="Bagian majelis" role="group" className="flex flex-wrap gap-2">
                {modes.map(([value, label]) => (
                  <button key={value} type="button" onClick={() => setSelectedMode(value)} aria-pressed={mode === value}
                    className={`rounded-md px-3 py-2 text-sm ${mode === value ? 'bg-utm-soft font-semibold text-utm' : 'bg-canvas text-muted'}`}>
                    {label}
                  </button>
                ))}
              </div>
              {mode === 'nilai' && stage === 'FINAL_GRADING' && activeCase.finalGrading?.slaDeadline && (
                <SLACountdown deadlineIso={activeCase.finalGrading.slaDeadline} label="SLA pengesahan nilai" />
              )}
              {mode === 'acara' && session.naskahUrl && <a className="block text-sm text-utm underline" href={session.naskahUrl} target="_blank" rel="noreferrer">Buka naskah ujian</a>}
              {mode === 'revisi' && session.revisiFileUrl && <a className="block text-sm text-utm underline" href={session.revisiFileUrl} target="_blank" rel="noreferrer">Buka naskah revisi</a>}
              {mode === 'acara' && Object.entries(session.evaluasi || {}).map(([role, note]) => note && (
                <p key={role} className="text-sm text-muted"><strong>{PANEL_LABELS[role]}</strong>: {note}</p>
              ))}
              {stage === 'COMPLETED' ? <p className="text-sm text-semantic-success">Nilai akhir telah disahkan dan tersinkron ke SIAKAD.</p> : member ? (
                <PanelAction key={`${session.id}-${member}-${mode}`} dossier={activeCase} session={session}
                  role={member} mode={mode} onSave={refreshCases} />
              ) : <p className="text-sm text-muted">Pilih mahasiswa yang ditugaskan kepada Anda pada tombol di atas.</p>}
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
