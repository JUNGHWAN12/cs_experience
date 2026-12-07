import { useCallback, useEffect, useState } from 'react';

export interface StepPlaybackState {
  currentStep: number;
  totalSteps: number;
  isPlaying: boolean;
  speedMs: number;
  stepLabel?: string;
  onPlayPause: () => void;
  onStepDelta: (delta: number) => void;
  onSeek: (step: number) => void;
  onSpeedChange: (speedMs: number) => void;
}

const MIN_SPEED_MS = 50;
const DEFAULT_SPEED_MS = 600;

/**
 * Manages step-by-step playback state with play/pause, delta stepping, seeking, speed control, and reset.
 */
export function useStepPlayer(
  totalSteps: number,
  initialSpeedMs = DEFAULT_SPEED_MS,
): StepPlaybackState & { reset: () => void } {
  const safeTotalSteps = Number.isFinite(totalSteps)
    ? Math.max(0, Math.floor(totalSteps))
    : 0;
  const maxStep = Math.max(0, safeTotalSteps - 1);

  const [currentStep, setCurrentStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedMs, setSpeedMs] = useState(() =>
    Number.isFinite(initialSpeedMs)
      ? Math.max(MIN_SPEED_MS, Math.floor(initialSpeedMs))
      : DEFAULT_SPEED_MS,
  );

  const clampedStep = Math.min(currentStep, maxStep);
  const effectiveIsPlaying =
    isPlaying && safeTotalSteps > 1 && clampedStep < maxStep;

  useEffect(() => {
    if (currentStep > maxStep) {
      setCurrentStep(maxStep);
      setIsPlaying(false);
    }
  }, [currentStep, maxStep]);

  useEffect(() => {
    if (!isPlaying) {
      return;
    }
    if (safeTotalSteps <= 1 || clampedStep >= maxStep) {
      setIsPlaying(false);
      return;
    }

    const timer = setTimeout(() => {
      const next = clampedStep + 1;
      setCurrentStep(Math.min(next, maxStep));
      if (next >= maxStep) {
        setIsPlaying(false);
      }
    }, speedMs);

    return () => clearTimeout(timer);
  }, [isPlaying, clampedStep, maxStep, safeTotalSteps, speedMs]);

  const onPlayPause = useCallback(() => {
    if (safeTotalSteps <= 1) {
      return;
    }
    if (effectiveIsPlaying) {
      setIsPlaying(false);
      return;
    }
    if (clampedStep >= maxStep) {
      setCurrentStep(0);
    }
    setIsPlaying(true);
  }, [effectiveIsPlaying, safeTotalSteps, clampedStep, maxStep]);

  const onStepDelta = useCallback(
    (delta: number) => {
      if (!Number.isFinite(delta)) {
        return;
      }
      setIsPlaying(false);
      setCurrentStep((prev) =>
        Math.min(
          maxStep,
          Math.max(0, Math.min(prev, maxStep) + Math.trunc(delta)),
        ),
      );
    },
    [maxStep],
  );

  const onSeek = useCallback(
    (step: number) => {
      if (!Number.isFinite(step)) {
        return;
      }
      setIsPlaying(false);
      setCurrentStep(Math.min(maxStep, Math.max(0, Math.round(step))));
    },
    [maxStep],
  );

  const onSpeedChange = useCallback((nextSpeedMs: number) => {
    if (!Number.isFinite(nextSpeedMs)) {
      return;
    }
    setSpeedMs(Math.max(MIN_SPEED_MS, Math.floor(nextSpeedMs)));
  }, []);

  const reset = useCallback(() => {
    setIsPlaying(false);
    setCurrentStep(0);
  }, []);

  return {
    currentStep: clampedStep,
    totalSteps: safeTotalSteps,
    isPlaying: effectiveIsPlaying,
    speedMs,
    onPlayPause,
    onStepDelta,
    onSeek,
    onSpeedChange,
    reset,
  };
}
