import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Vibration } from 'react-native';
import { io, Socket } from 'socket.io-client';
import {
  apiRequest,
  getApiBaseUrl,
  setApiBaseUrl,
} from '../config/api';
import { AlertLogItem, TempleEvent, TempleSnapshot, VisitorPass } from '../types/temple';
import { getLiveTiming } from '../utils/formatters';

export function useTempleLive() {
  const [apiBaseUrl, setLocalApiUrl] = useState(() => getApiBaseUrl());
  const [snapshot, setSnapshot] = useState<TempleSnapshot | null>(null);
  const [latestEvent, setLatestEvent] = useState<TempleEvent | null>(null);
  const [activeAlert, setActiveAlert] = useState<AlertLogItem | null>(null);
  const [loggedInPassCode, setLoggedInPassCode] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const socketRef = useRef<Socket | null>(null);
  const alertedKeysRef = useRef<Set<string>>(new Set());

  const triggerAlertNotification = useCallback((alert: AlertLogItem) => {
    const key = `${alert.passCode}:${alert.type}`;
    if (alertedKeysRef.current.has(key)) return;
    alertedKeysRef.current.add(key);

    setActiveAlert(alert);
    if (Platform.OS !== 'web') {
      Vibration.vibrate([0, 300, 150, 300]);
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await apiRequest<TempleSnapshot>('/api/temple/status');
      setSnapshot(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();

    const socket = io(apiBaseUrl, {
      transports: ['websocket', 'polling'],
      reconnectionDelay: 1500,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setError(null);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('temple:update', (payload: { snapshot: TempleSnapshot; event?: TempleEvent }) => {
      if (payload?.snapshot) {
        setSnapshot(payload.snapshot);
        setLoading(false);
        setError(null);
      }
      if (payload?.event) {
        setLatestEvent(payload.event);
      }
    });

    socket.on('visitor:alert', (alert: AlertLogItem) => {
      if (alert) {
        triggerAlertNotification(alert);
      }
    });

    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    const syncTimer = setInterval(() => {
      refresh();
    }, 10000);

    return () => {
      clearInterval(tick);
      clearInterval(syncTimer);
      socket.disconnect();
    };
  }, [apiBaseUrl, refresh, triggerAlertNotification]);

  // Detect exact per-second 10-min alert & overtime crossings locally
  useEffect(() => {
    if (!snapshot?.config || !snapshot?.insideVisitors?.length) return;
    const cfg = snapshot.config;
    for (const v of snapshot.insideVisitors) {
      const t = getLiveTiming(v, cfg, nowMs);
      if (t.timerState === 'WARNING') {
        const remMins = Math.max(1, Math.ceil(t.remainingSeconds / 60));
        triggerAlertNotification({
          _id: `local-${v.passCode}-warn`,
          passCode: v.passCode,
          fullName: v.fullName,
          phone: v.phone,
          groupSize: v.groupSize,
          type: 'TEN_MIN_WARNING',
          message: `Alert for ${v.fullName} (${v.passCode}): ${remMins} min(s) left before ${cfg.allowedDurationMinutes}m Kovil limit! Proceed toward OUT Gate.`,
          remainingMinutes: remMins,
          penaltyAmount: 0,
          createdAt: new Date(nowMs).toISOString(),
        });
      } else if (t.timerState === 'OVERTIME') {
        triggerAlertNotification({
          _id: `local-${v.passCode}-over`,
          passCode: v.passCode,
          fullName: v.fullName,
          phone: v.phone,
          groupSize: v.groupSize,
          type: 'OVERTIME_ALERT',
          message: `Overtime Penalty Alert for ${v.fullName} (${v.passCode}): Exceeded ${cfg.allowedDurationMinutes}m! Penalty ${cfg.currencySymbol}${t.livePenalty} active.`,
          remainingMinutes: 0,
          penaltyAmount: t.livePenalty,
          createdAt: new Date(nowMs).toISOString(),
        });
      }
    }
  }, [nowMs, snapshot, triggerAlertNotification]);

  const dismissAlert = useCallback(() => {
    setActiveAlert(null);
  }, []);

  const changeApiUrl = useCallback((nextUrl: string) => {
    const updated = setApiBaseUrl(nextUrl);
    setLocalApiUrl(updated);
    setError(null);
  }, []);

  const registerVisitor = useCallback(
    async (payload: {
      fullName: string;
      phone: string;
      groupSize: number;
      avatarColor: string;
    }) => {
      const res = await apiRequest<{
        message: string;
        visitor: VisitorPass;
        snapshot: TempleSnapshot;
      }>('/api/visitors/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSnapshot(res.snapshot);
      setLoggedInPassCode(res.visitor.passCode);
      return res;
    },
    []
  );

  const loginVisitor = useCallback(
    async (identifier: string) => {
      const res = await apiRequest<{
        message: string;
        visitor: VisitorPass;
      }>('/api/visitors/login', {
        method: 'POST',
        body: JSON.stringify({ identifier }),
      });
      setLoggedInPassCode(res.visitor.passCode);
      await refresh();
      return res;
    },
    [refresh]
  );

  const logoutVisitor = useCallback(() => {
    setLoggedInPassCode(null);
  }, []);

  const checkInVisitor = useCallback(async (passCode: string) => {
    const res = await apiRequest<{
      message: string;
      visitor: VisitorPass;
      snapshot: TempleSnapshot;
    }>('/api/visitors/check-in', {
      method: 'POST',
      body: JSON.stringify({ passCode }),
    });
    setSnapshot(res.snapshot);
    setLatestEvent({ type: 'VISITOR_IN', passCode, visitor: res.visitor });
    return res;
  }, []);

  const checkOutVisitor = useCallback(async (passCode: string, penaltyPaid = true) => {
    const res = await apiRequest<{
      message: string;
      visitor: VisitorPass;
      snapshot: TempleSnapshot;
    }>('/api/visitors/check-out', {
      method: 'POST',
      body: JSON.stringify({ passCode, penaltyPaid }),
    });
    setSnapshot(res.snapshot);
    setLatestEvent({ type: 'VISITOR_OUT', passCode, visitor: res.visitor });
    return res;
  }, []);

  const resetTemple = useCallback(async () => {
    const res = await apiRequest<{ message: string; snapshot: TempleSnapshot }>(
      '/api/temple/reset',
      { method: 'POST' }
    );
    alertedKeysRef.current.clear();
    setActiveAlert(null);
    setLoggedInPassCode(null);
    setSnapshot(res.snapshot);
    return res;
  }, []);

  const updateConfig = useCallback(
    async (payload: {
      maxCapacity?: number;
      allowedDurationMinutes?: number;
      alertBeforeMinutes?: number;
      penaltySlabMinutes?: number;
      penaltyPerSlab?: number;
    }) => {
      const res = await apiRequest<{ message: string; snapshot: TempleSnapshot }>(
        '/api/temple/config',
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      setSnapshot(res.snapshot);
      return res;
    },
    []
  );

  return {
    apiBaseUrl,
    changeApiUrl,
    snapshot,
    latestEvent,
    activeAlert,
    dismissAlert,
    loggedInPassCode,
    loginVisitor,
    logoutVisitor,
    connected,
    loading,
    error,
    nowMs,
    refresh,
    registerVisitor,
    checkInVisitor,
    checkOutVisitor,
    resetTemple,
    updateConfig,
  };
}
