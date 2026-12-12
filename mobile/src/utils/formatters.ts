import { TempleConfig, VisitorPass } from '../types/temple';

export function formatSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function getLiveTiming(visitor: VisitorPass, config: TempleConfig, nowMs: number) {
  if (visitor.status !== 'INSIDE' || !visitor.enteredAt) {
    return {
      elapsedSeconds: visitor.elapsedSeconds,
      remainingSeconds: visitor.remainingSeconds,
      overtimeSeconds: visitor.overtimeSeconds,
      overtimeMinutes: visitor.overtimeMinutes,
      livePenalty: visitor.livePenalty,
      timerState: visitor.timerState,
    };
  }

  const enteredMs = new Date(visitor.enteredAt).getTime();
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - enteredMs) / 1000));
  const allowedSeconds = config.allowedDurationMinutes * 60;
  const alertThresholdSeconds = (config.alertBeforeMinutes || 10) * 60;
  const slabSeconds = config.penaltySlabMinutes * 60;
  const remainingSeconds = Math.max(0, allowedSeconds - elapsedSeconds);
  const overtimeSeconds = Math.max(0, elapsedSeconds - allowedSeconds);
  const overtimeMinutes = overtimeSeconds > 0 ? Math.ceil(overtimeSeconds / 60) : 0;
  const slabs = overtimeSeconds > 0 ? Math.ceil(overtimeSeconds / slabSeconds) : 0;
  const livePenalty = slabs * config.penaltyPerSlab * (visitor.groupSize || 1);

  let timerState = visitor.timerState;
  if (overtimeSeconds > 0) {
    timerState = 'OVERTIME';
  } else if (remainingSeconds <= alertThresholdSeconds) {
    timerState = 'WARNING';
  } else {
    timerState = 'OK';
  }

  return {
    elapsedSeconds,
    remainingSeconds,
    overtimeSeconds,
    overtimeMinutes,
    livePenalty,
    timerState,
  };
}
