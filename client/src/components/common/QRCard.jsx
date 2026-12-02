import { QRCodeSVG } from 'qrcode.react';
import { Award, ShieldCheck } from 'lucide-react';
import { ExamPanel } from './ExamPanel';
import { StatusBadge } from './StatusBadge';

function formatTimestamp(iso) {
  if (!iso) return '-';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function QRCard({
  qrHash,
  qrGeneratedAt,
  student,
  majelis,
  advisorId,
  judul,
  nilaiAkhirAngka,
  nilaiAkhirHuruf,
  syncedSiakad = false,
  syncedSiakadAt = null,
  className = '',
}) {
  const studentName = student?.name || 'Mahasiswa';
  const studentNim = student?.nim || '-';
  const studentProdi = student?.prodi || 'Teknik Informatika';
  const hasGrade =
    nilaiAkhirAngka !== null &&
    nilaiAkhirAngka !== undefined &&
    nilaiAkhirHuruf;

  return (
    <section
      aria-label="Kartu Verifikasi QR dan Nilai Akhir"
      className={`bg-surface border border-hairline rounded-lg p-5 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-hairline">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-md bg-utm-soft text-utm flex items-center justify-center">
            <ShieldCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-[15px] font-heading font-semibold text-ink">
              Segel Validasi Digital SISRI UTM
            </h3>
            <p className="text-xs text-muted">
              Program Studi {studentProdi} - Fakultas Teknik
            </p>
          </div>
        </div>
        <StatusBadge
          variant={syncedSiakad ? 'valid' : 'waiting'}
          label={syncedSiakad ? 'Tersinkron SIAKAD' : 'Menunggu Sinkronisasi SIAKAD'}
        />
      </div>

      <div className="pt-4 grid grid-cols-1 sm:grid-cols-[148px_minmax(0,1fr)] gap-5 items-start">
        <div className="flex flex-col items-center justify-center p-3 bg-canvas rounded-md">
          {qrHash ? (
            <QRCodeSVG
              value={qrHash}
              size={124}
              level="M"
              bgColor="#FFFFFF"
              fgColor="#0F172A"
              title={`QR Verifikasi ${qrHash}`}
            />
          ) : (
            <div className="w-[124px] h-[124px] flex items-center justify-center text-center text-xs text-subtle border border-dashed border-slate-300 rounded-sm p-2">
              QR Verifikasi belum diterbitkan
            </div>
          )}
          <span className="mt-2 text-xs font-label uppercase tracking-wide text-muted">
            Otentikasi Digital
          </span>
        </div>

        <div className="space-y-3 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs font-label text-muted">Nama Mahasiswa</p>
              <p className="font-semibold text-ink truncate">{studentName}</p>
            </div>
            <div>
              <p className="text-xs font-label text-muted">NIM</p>
              <p className="font-mono tabular-nums font-medium text-ink">{studentNim}</p>
            </div>
          </div>

          {judul && (
            <div>
              <p className="text-xs font-label text-muted">Judul Skripsi</p>
              <p className="text-sm text-ink leading-snug">{judul}</p>
            </div>
          )}

          <div className="pt-2 border-t border-hairline grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <p className="text-xs font-label text-muted">Hash Verifikasi QR</p>
              <p className="text-xs font-mono font-medium text-utm break-all">
                {qrHash || 'Belum tersedia'}
              </p>
              {qrGeneratedAt && (
                <p className="text-xs text-muted mt-0.5">
                  Diterbitkan: {formatTimestamp(qrGeneratedAt)}
                </p>
              )}
            </div>

            <div>
              <p className="text-xs font-label text-muted">Rekapitulasi Nilai Akhir</p>
              {hasGrade ? (
                <div className="mt-1 flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-utm text-white font-heading font-semibold text-sm">
                    <Award className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{nilaiAkhirHuruf}</span>
                  </span>
                  <span className="font-mono tabular-nums text-sm font-semibold text-ink">
                    ({Number(nilaiAkhirAngka).toFixed(2)})
                  </span>
                </div>
              ) : (
                <p className="text-xs text-muted mt-1">
                  Menunggu pengesahan paralel empat pihak (AND6)
                </p>
              )}
              {syncedSiakad && syncedSiakadAt && (
                <p className="text-xs text-semantic-success mt-1">
                  Tersinkron: {formatTimestamp(syncedSiakadAt)}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
      {majelis && (
        <div className="mt-4 space-y-2 border-t border-hairline pt-4">
          <h4 className="text-sm font-heading font-semibold">Susunan Majelis Sidang</h4>
          <ExamPanel members={majelis} advisorId={advisorId} />
        </div>
      )}
    </section>
  );
}

export default QRCard;
