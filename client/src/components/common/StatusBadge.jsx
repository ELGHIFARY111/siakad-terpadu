import { CheckCircle2, Clock, Cpu, MinusCircle, XCircle } from 'lucide-react';

const VARIANT_CONFIG = {
  valid: {
    container: 'bg-semantic-success-bg text-semantic-success border-emerald-200',
    Icon: CheckCircle2,
  },
  waiting: {
    container: 'bg-semantic-warning-bg text-semantic-warning border-amber-200',
    Icon: Clock,
  },
  rejected: {
    container: 'bg-semantic-danger-bg text-semantic-danger border-rose-200',
    Icon: XCircle,
  },
  info: {
    container: 'bg-semantic-info-bg text-semantic-info border-blue-200',
    Icon: Cpu,
  },
  neutral: {
    container: 'bg-elevated text-muted border-hairline',
    Icon: MinusCircle,
  },
};

const ALIAS_MAP = {
  success: 'valid',
  warning: 'waiting',
  danger: 'rejected',
  error: 'rejected',
};

export function StatusBadge({
  variant,
  status,
  label,
  children,
  icon: CustomIcon,
  size = 'sm',
  className = '',
}) {
  const rawKey = variant || status || 'neutral';
  const normalizedKey = ALIAS_MAP[rawKey] || rawKey;
  const config = VARIANT_CONFIG[normalizedKey] || VARIANT_CONFIG.neutral;
  const Icon = CustomIcon || config.Icon;
  const text = children ?? label;

  const sizeClass =
    size === 'md'
      ? 'px-2.5 py-1 text-[13px] gap-1.5'
      : 'px-2 py-0.5 text-xs gap-1';

  return (
    <span
      data-variant={normalizedKey}
      className={`inline-flex items-center font-label font-medium leading-none rounded-sm border whitespace-nowrap ${sizeClass} ${config.container} ${className}`}
    >
      <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

export default StatusBadge;
