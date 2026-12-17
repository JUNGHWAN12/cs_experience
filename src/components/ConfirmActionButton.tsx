import { useEffect, useState, type ReactNode } from 'react';

interface ConfirmActionButtonProps {
  label: string;
  compact?: boolean;
  confirmLabel: string;
  onConfirm: () => boolean | void | Promise<boolean | void>;
  className?: string;
  icon?: ReactNode;
  timeoutMs?: number;
  title?: string;
  'aria-describedby'?: string;
  successMessage?: string;
  errorMessage?: string;
  /** Share the live region with other actions in the same toolbar. */
  toolbarMessage?: string | null;
}

export function ConfirmActionButton({
  label,
  compact,
  confirmLabel,
  onConfirm,
  className,
  icon,
  timeoutMs = 5000,
  title,
  'aria-describedby': describedBy,
  successMessage,
  errorMessage,
  toolbarMessage,
}: ConfirmActionButtonProps) {
  const [state, setState] = useState<'idle' | 'armed' | 'pending' | 'success' | 'error'>('idle');
  const armed = state === 'armed';

  useEffect(() => {
    if (state === 'idle' || state === 'pending') return;
    const timer = window.setTimeout(() => setState('idle'), state === 'armed' ? timeoutMs : 4000);
    return () => window.clearTimeout(timer);
  }, [state, timeoutMs]);

  const disarm = () => {
    if (armed) setState('idle');
  };

  const handleClick = async () => {
    if (state === 'pending') return;
    if (!armed) {
      setState('armed');
      return;
    }
    setState('pending');
    try {
      const completion = onConfirm();
      const outcome = typeof completion === 'object' ? await completion : completion;
      if (outcome === false) {
        setState(errorMessage ? 'error' : 'idle');
      } else {
        setState(successMessage ? 'success' : 'idle');
      }
    } catch (error) {
      setState(errorMessage ? 'error' : 'idle');
      if (!errorMessage) throw error;
    }
  };

  const result = state === 'success' ? successMessage : state === 'error' ? errorMessage : '';

  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={compact && armed ? `모두 삭제. ${confirmLabel}` : undefined}
        style={armed ? { color: '#b3261e', borderColor: '#b3261e', backgroundColor: '#fff' } : undefined}
        title={title}
        aria-disabled={state === 'pending' || undefined}
        aria-describedby={describedBy}
        onClick={handleClick}
        onBlur={disarm}
        onKeyDown={(event) => {
          if (event.key === 'Escape') disarm();
          if (event.key === 'Enter' && event.repeat) event.preventDefault();
        }}
      >
        {icon}
        {/* Compact toolbars show the full warning just below the same target. */}
        {compact ? <span>{armed ? '모두 삭제' : label}</span> : <span
          className="grid max-w-[var(--confirm-width,11em)] text-balance leading-[1.45] break-keep after:invisible after:col-start-1 after:row-start-1 after:content-[attr(data-confirm)]"
          data-confirm={confirmLabel}
        >
          <span className="col-start-1 row-start-1 self-center">
            {armed ? confirmLabel : label}
            {state === 'success' && <span aria-hidden="true"> · 완료</span>}
            {state === 'error' && <span aria-hidden="true"> · 삭제 실패</span>}
          </span>
        </span>}
      </button>
      <span role="status" aria-live="polite" aria-atomic="true" className={compact ? `reset-note ${state}` : 'sr-only'}>
        {armed ? confirmLabel : toolbarMessage ?? result}
      </span>
    </>
  );
}
