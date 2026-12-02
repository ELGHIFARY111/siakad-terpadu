export const PANEL_LABELS = {
  dp1: 'DP 1 / Ketua Penguji',
  dp2: 'DP 2',
  penguji_utama: 'Penguji Utama',
  penguji_anggota: 'Penguji Anggota',
};

export function ExamPanel({ members, approvals, scores, advisorId }) {
  return (
    <dl className="grid gap-2 text-xs sm:grid-cols-2">
      {Object.entries(PANEL_LABELS).map(([role, label]) => (
        <div key={role} className="rounded-md bg-canvas px-3 py-2">
          <dt className="font-label font-medium text-muted">{label}</dt>
          <dd className="mt-0.5 text-sm text-ink">
            {members?.[role]?.name || 'Belum ditetapkan'}
            {advisorId != null && members?.[role]?.id === advisorId && (
              <span className="ml-1 rounded-sm bg-utm-soft px-1.5 text-xs text-utm">Dosen Wali</span>
            )}
          </dd>
          {(approvals || scores) && (
            <dd className="mt-1 text-muted">
              {scores?.[role] != null && <span className="mr-2">Nilai {scores[role]}</span>}
              {approvals && <span>{approvals[role] ? 'Disahkan' : 'Menunggu'}</span>}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
