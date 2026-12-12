export type VisitorStatus = 'REGISTERED' | 'INSIDE' | 'EXITED' | 'CANCELLED';
export type TimerState = 'WAITING' | 'OK' | 'WARNING' | 'OVERTIME';

export interface TempleConfig {
  templeName: string;
  maxCapacity: number;
  allowedDurationMinutes: number;
  alertBeforeMinutes: number;
  penaltySlabMinutes: number;
  penaltyPerSlab: number;
  currencySymbol: string;
}

export interface TempleStats {
  currentInside: number;
  maxCapacity: number;
  availableSlots: number;
  occupancyPercent: number;
  insidePassesCount: number;
  registeredWaitingCount: number;
  warningCount: number;
  overtimeCount: number;
  overtimeMembers: number;
  totalExitedToday: number;
}

export interface VisitorPass {
  _id: string;
  passCode: string;
  fullName: string;
  phone: string;
  groupSize: number;
  avatarColor: string;
  status: VisitorStatus;
  zone: string;
  registeredAt: string;
  enteredAt: string | null;
  expectedExitAt: string | null;
  exitedAt: string | null;
  durationMinutes: number;
  overtimeMinutes: number;
  penaltyAmount: number;
  penaltyPaid: boolean;
  alertSentAt?: string | null;
  alertMessage?: string | null;
  elapsedSeconds: number;
  elapsedMinutes: number;
  remainingSeconds: number;
  overtimeSeconds: number;
  livePenalty: number;
  timerState: TimerState;
}

export interface AlertLogItem {
  _id: string;
  passCode: string;
  fullName: string;
  phone: string;
  groupSize: number;
  type: 'TEN_MIN_WARNING' | 'OVERTIME_ALERT' | 'CHECK_IN' | 'CHECK_OUT';
  message: string;
  remainingMinutes: number;
  penaltyAmount: number;
  createdAt: string;
}

export interface TempleSnapshot {
  timestamp: string;
  config: TempleConfig;
  stats: TempleStats;
  insideVisitors: VisitorPass[];
  registeredVisitors: VisitorPass[];
  recentExitedVisitors: VisitorPass[];
  recentAlerts: AlertLogItem[];
}

export interface TempleEvent {
  type:
    | 'CONNECTED'
    | 'CONFIG_UPDATED'
    | 'TEMPLE_RESET'
    | 'VISITOR_REGISTERED'
    | 'VISITOR_IN'
    | 'VISITOR_OUT'
    | 'PENALTY_PAID'
    | 'ALERT_TRIGGERED';
  passCode?: string;
  visitor?: VisitorPass;
}
