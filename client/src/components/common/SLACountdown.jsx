import { useEffect, useState } from 'react';
import { AlertTriangle, Clock } from 'lucide-react';

function formatDuration(diffMs) {
  const totalMinutes = Math.max(0, Math.floor(diffMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return `${days} hari ${hours} jam ${minutes} mnt`;
  }
  return `${hours} jam ${minutes} mnt`;
}

export function SLACountdown({
  deadlineIso,
  label = 'Sisa SLA',
  compact = false,
  className = '',
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    if (!deadlineIso) return undefined;

    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1000);

    return () => clearInterval(timer);
  }, [deadlineIso]);

  if (!deadlineIso) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-hairline bg-elevated text-muted text-xs font-mono tabular-nums ${className}`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>SLA belum aktif</span>
      </span>
    );
  }

  const deadlineMs = new Date(deadlineIso).getTime();
  if (Number.isNaN(deadlineMs)) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-hairline bg-elevated text-muted text-xs font-mono tabular-nums ${className}`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Format SLA tidak valid</span>
      </span>
    );
  }

  const diffMs = deadlineMs - now;
  const isExpired = diffMs <= 0;
  const isWarning = !isExpired && diffMs < 24 * 60 * 60 * 1000;

  if (isExpired) {
    return (
      <div
        role="timer"
        aria-label={`${label}: Melebihi SLA`}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-rose-200 bg-semantic-danger-bg text-semantic-danger text-xs font-medium ${className}`}
      >
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        {!compact && <span className="font-label">{label}:</span>}
        <span className="font-mono tabular-nums font-semibold">Melebihi SLA</span>
      </div>
    );
  }

  const formatted = formatDuration(diffMs);
  const styleClass = isWarning
    ? 'border-amber-200 bg-semantic-warning-bg text-semantic-warning'
    : 'border-blue-200 bg-semantic-info-bg text-semantic-info';

  return (
    <div
      role="timer"
      aria-label={`${label}: ${formatted}`}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border text-xs font-medium ${styleClass} ${className}`}
    >
      <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      {!compact && <span className="font-label">{label}:</span>}
      <span className="font-mono tabular-nums font-semibold">{formatted}</span>
    </div>
  );
}

export default SLACountdown;
