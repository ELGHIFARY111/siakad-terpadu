import { CheckCircle2, CircleDot, Clock, RotateCcw, XCircle } from 'lucide-react';
import { BPMN_STAGES, getDisplayStageNumber } from '../../constants/workflow';

function getStepState(stage, effectiveStageNumber, currentStage, stageStatus) {
  if (
    currentStage === 'COMPLETED' ||
    effectiveStageNumber > stage.number ||
    (stageStatus === 'COMPLETED' && effectiveStageNumber >= stage.number)
  ) {
    return 'done';
  }

  if (effectiveStageNumber === stage.number) {
    if (stageStatus === 'GATEWAY_BLOCKED') return 'blocked';
    if (stageStatus === 'REWORK_REQUIRED') return 'rework';
    if (stageStatus === 'WAITING_GATEWAY') return 'waiting';
    return 'active';
  }

  return 'pending';
}

const STATE_STYLES = {
  done: {
    card: 'bg-semantic-success-bg/70 border-emerald-200 text-semantic-success',
    badge: 'bg-emerald-100 text-semantic-success',
    label: 'Selesai',
    Icon: CheckCircle2,
  },
  active: {
    card: 'bg-utm-soft border-utm text-utm',
    badge: 'bg-utm text-white',
    label: 'Aktif',
    Icon: CircleDot,
  },
  waiting: {
    card: 'bg-semantic-warning-bg border-amber-300 text-semantic-warning',
    badge: 'bg-amber-100 text-semantic-warning',
    label: 'Menunggu',
    Icon: Clock,
  },
  rework: {
    card: 'bg-semantic-warning-bg border-amber-300 text-semantic-warning',
    badge: 'bg-amber-100 text-semantic-warning',
    label: 'Perbaikan',
    Icon: RotateCcw,
  },
  blocked: {
    card: 'bg-semantic-danger-bg border-rose-300 text-semantic-danger',
    badge: 'bg-rose-100 text-semantic-danger',
    label: 'Terkendala',
    Icon: XCircle,
  },
  pending: {
    card: 'bg-surface border-hairline text-muted',
    badge: 'bg-elevated text-ink',
    label: 'Belum Mulai',
    Icon: null,
  },
};

export function WorkflowStepper({
  currentStage = 'INITIATION',
  stageStatus = 'ACTIVE',
  onStageClick,
  className = '',
}) {
  const effectiveStageNumber = getDisplayStageNumber(currentStage);

  return (
    <nav
      aria-label="Tahapan Alur Skripsi"
      className={`bg-surface border border-hairline rounded-lg p-2.5 ${className}`}
    >
      <ol className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
        {BPMN_STAGES.map((stage) => {
          const state = getStepState(
            stage,
            effectiveStageNumber,
            currentStage,
            stageStatus
          );
          const style = STATE_STYLES[state];
          const Icon = style.Icon;
          const isCurrent =
            state === 'active' ||
            state === 'waiting' ||
            state === 'rework' ||
            state === 'blocked';
          const isClickable = Boolean(onStageClick) && state !== 'pending';
          const stageDataKey =
            stage.number === 1 && (currentStage === 'INITIATION' || currentStage === 'API_VALIDATION')
              ? currentStage
              : stage.key;

          const content = (
            <>
              <div className="flex items-center justify-between gap-1.5 w-full">
                <span
                  className={`inline-flex items-center justify-center w-5 h-5 rounded-sm text-xs font-mono tabular-nums font-semibold shrink-0 ${style.badge}`}
                >
                  {stage.number}
                </span>
                <div className="flex items-center gap-1 min-w-0">
                  {isCurrent && (
                    <span className="text-[11px] font-label font-medium truncate">
                      {style.label}
                    </span>
                  )}
                  {Icon && (
                    <Icon
                      className="w-3.5 h-3.5 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-xs font-label font-semibold leading-snug text-left w-full">
                {stage.number}. {stage.label}
              </p>
            </>
          );

          return (
            <li key={stage.key} className="min-w-0">
              {isClickable ? (
                <button
                  type="button"
                  onClick={() => onStageClick(stage)}
                  aria-current={isCurrent ? 'step' : undefined}
                  data-stage-key={stageDataKey}
                  data-stage-state={state}
                  className={`w-full h-full flex flex-col justify-between p-2 rounded-md border text-left transition-colors duration-150 ease-snappy hover:border-utm ${style.card}`}
                >
                  {content}
                </button>
              ) : (
                <div
                  aria-current={isCurrent ? 'step' : undefined}
                  data-stage-key={stageDataKey}
                  data-stage-state={state}
                  className={`w-full h-full flex flex-col justify-between p-2 rounded-md border text-left ${style.card}`}
                >
                  {content}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export default WorkflowStepper;
