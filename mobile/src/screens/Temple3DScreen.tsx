import React, { useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Kovil3DView } from '../components/Kovil3DView';
import { CameraPreset } from '../components/Kovil3DView.types';
import { TempleEvent, TempleSnapshot } from '../types/temple';
import { formatSeconds, getLiveTiming } from '../utils/formatters';

interface Temple3DScreenProps {
  snapshot: TempleSnapshot | null;
  latestEvent: TempleEvent | null;
  connected: boolean;
  nowMs: number;
  onCheckIn: (passCode: string) => Promise<unknown>;
  onCheckOut: (passCode: string, penaltyPaid?: boolean) => Promise<unknown>;
}

const PRESETS: { key: CameraPreset; label: string }[] = [
  { key: 'OVERVIEW', label: 'Overview' },
  { key: 'IN_GATE', label: 'IN Gate' },
  { key: 'SANCTUM', label: 'Sanctum' },
  { key: 'OUT_GATE', label: 'OUT Gate' },
];

export const Temple3DScreen: React.FC<Temple3DScreenProps> = ({
  snapshot,
  latestEvent,
  connected,
  nowMs,
  onCheckIn,
  onCheckOut,
}) => {
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('OVERVIEW');
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedVisitor = useMemo(() => {
    if (!snapshot || !selectedCode) return null;
    return (
      snapshot.insideVisitors.find((v) => v.passCode === selectedCode) ||
      snapshot.registeredVisitors.find((v) => v.passCode === selectedCode) ||
      null
    );
  }, [snapshot, selectedCode]);

  const stats = snapshot?.stats;
  const config = snapshot?.config;

  const selectedTiming =
    selectedVisitor && config ? getLiveTiming(selectedVisitor, config, nowMs) : null;

  const handleQuickAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.root}>
      <Kovil3DView
        snapshot={snapshot}
        latestEvent={latestEvent}
        cameraPreset={cameraPreset}
        focusedPassCode={selectedCode}
        onSelectVisitor={(code) => setSelectedCode(code)}
      />

      {/* Top Real-Time HUD */}
      <View style={styles.topHud} pointerEvents="box-none">
        <View style={styles.hudCard}>
          <View style={styles.hudHeader}>
            <View>
              <Text style={styles.templeTitle}>
                {config?.templeName || 'Sri Arulmigu 3D Kovil'}
              </Text>
              <Text style={styles.subRule}>
                Limit: {config?.allowedDurationMinutes ?? 30}m • Alert:{' '}
                {config?.alertBeforeMinutes ?? 10}m before • Penalty:{' '}
                {config?.currencySymbol ?? '₹'}
                {config?.penaltyPerSlab ?? 20}/{config?.penaltySlabMinutes ?? 5}m
              </Text>
            </View>
            <View style={[styles.livePill, connected ? styles.liveOn : styles.liveOff]}>
              <View style={[styles.dot, { backgroundColor: connected ? '#10B981' : '#EF4444' }]} />
              <Text style={styles.liveText}>{connected ? 'REALTIME' : 'SYNC'}</Text>
            </View>
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricBox}>
              <Text style={styles.metricValue}>
                {stats?.currentInside ?? 0}
                <Text style={styles.metricMax}>/{stats?.maxCapacity ?? 500}</Text>
              </Text>
              <Text style={styles.metricLabel}>Inside Kovil</Text>
            </View>

            <View style={styles.metricBox}>
              <Text style={[styles.metricValue, { color: '#047857' }]}>
                {stats?.availableSlots ?? 500}
              </Text>
              <Text style={styles.metricLabel}>Slots Free</Text>
            </View>

            <View style={styles.metricBox}>
              <Text
                style={[
                  styles.metricValue,
                  { color: (stats?.warningCount ?? 0) > 0 ? '#D97706' : '#6B7280' },
                ]}
              >
                {stats?.warningCount ?? 0}
              </Text>
              <Text style={styles.metricLabel}>10m Alerts</Text>
            </View>

            <View style={styles.metricBox}>
              <Text
                style={[
                  styles.metricValue,
                  { color: (stats?.overtimeCount ?? 0) > 0 ? '#DC2626' : '#6B7280' },
                ]}
              >
                {stats?.overtimeCount ?? 0}
              </Text>
              <Text style={styles.metricLabel}>Overtime</Text>
            </View>
          </View>

          {/* Capacity progress bar */}
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(100, stats?.occupancyPercent ?? 0)}%`,
                  backgroundColor:
                    (stats?.occupancyPercent ?? 0) > 85 ? '#DC2626' : '#EA580C',
                },
              ]}
            />
          </View>
          {(stats?.currentInside ?? 0) === 0 && (stats?.registeredWaitingCount ?? 0) === 0 && (
            <Text style={styles.emptyHint}>
              Only logged-in / checked-in devotees appear here. Register &amp; enter IN Gate.
            </Text>
          )}
        </View>
      </View>

      {/* Selected 3D Cartoon Devotee Card */}
      {selectedVisitor && selectedTiming && config && (
        <View style={styles.selectedCard}>
          <View style={styles.selectedHeader}>
            <View style={styles.selectedIdentity}>
              <View
                style={[styles.avatarDot, { backgroundColor: selectedVisitor.avatarColor }]}
              />
              <View>
                <Text style={styles.selectedName}>
                  {selectedVisitor.fullName} ({selectedVisitor.groupSize}x)
                </Text>
                <Text style={styles.selectedCode}>
                  {selectedVisitor.passCode} • {selectedVisitor.status}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => setSelectedCode(null)}>
              <Ionicons name="close-circle" size={24} color="#78716C" />
            </TouchableOpacity>
          </View>

          {selectedVisitor.status === 'INSIDE' ? (
            <View
              style={[
                styles.timerBanner,
                selectedTiming.timerState === 'WARNING' && { backgroundColor: '#FEF3C7' },
                selectedTiming.timerState === 'OVERTIME' && { backgroundColor: '#FEE2E2' },
              ]}
            >
              {selectedTiming.timerState === 'OVERTIME' ? (
                <Text style={styles.overtimeBannerText}>
                  OVERTIME +{formatSeconds(selectedTiming.overtimeSeconds)} • Penalty:{' '}
                  {config.currencySymbol}
                  {selectedTiming.livePenalty}
                </Text>
              ) : selectedTiming.timerState === 'WARNING' ? (
                <Text style={styles.warnBannerText}>
                  10-Min Alert! {formatSeconds(selectedTiming.remainingSeconds)} left — Head to OUT Gate
                </Text>
              ) : (
                <Text style={styles.okBannerText}>
                  Remaining: {formatSeconds(selectedTiming.remainingSeconds)} (Alert at{' '}
                  {config.alertBeforeMinutes ?? 10}m left)
                </Text>
              )}
            </View>
          ) : (
            <View style={styles.timerBanner}>
              <Text style={styles.waitBannerText}>Waiting outside IN Gate</Text>
            </View>
          )}

          <View style={styles.selectedActions}>
            {selectedVisitor.status === 'REGISTERED' && (
              <TouchableOpacity
                style={[styles.actionBtn, styles.inBtn]}
                disabled={busy}
                onPress={() => handleQuickAction(() => onCheckIn(selectedVisitor.passCode))}
              >
                <Text style={styles.actionBtnText}>Admit IN Gate</Text>
              </TouchableOpacity>
            )}
            {selectedVisitor.status === 'INSIDE' && (
              <TouchableOpacity
                style={[styles.actionBtn, styles.outBtn]}
                disabled={busy}
                onPress={() => {
                  handleQuickAction(() =>
                    onCheckOut(selectedVisitor.passCode, true)
                  ).then(() => setSelectedCode(null));
                }}
              >
                <Text style={styles.actionBtnText}>Exit OUT Gate</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      )}

      {/* Bottom Controls */}
      <View style={styles.bottomControls} pointerEvents="box-none">
        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#10B981' }]} />
            <Text style={styles.legendLabel}>OK (&lt;20m)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]} />
            <Text style={styles.legendLabel}>10m Alert (20-30m)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#EF4444' }]} />
            <Text style={styles.legendLabel}>Penalty (&gt;30m)</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#3B82F6' }]} />
            <Text style={styles.legendLabel}>IN Queue</Text>
          </View>
        </View>

        <View style={styles.presetRow}>
          {PRESETS.map((p) => (
            <TouchableOpacity
              key={p.key}
              style={[
                styles.presetBtn,
                cameraPreset === p.key && styles.presetBtnActive,
              ]}
              onPress={() => setCameraPreset(p.key)}
            >
              <Text
                style={[
                  styles.presetText,
                  cameraPreset === p.key && styles.presetTextActive,
                ]}
              >
                {p.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFF4E0',
  },
  topHud: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
  },
  hudCard: {
    backgroundColor: 'rgba(255, 251, 244, 0.94)',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 4,
  },
  hudHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  templeTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#7C2D12',
  },
  subRule: {
    fontSize: 11,
    color: '#9A3412',
    marginTop: 2,
    fontWeight: '600',
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  liveOn: { backgroundColor: '#D1FAE5' },
  liveOff: { backgroundColor: '#FEE2E2' },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 5 },
  liveText: { fontSize: 10, fontWeight: '800', color: '#1F2937' },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  metricBox: {
    flex: 1,
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#C2410C',
  },
  metricMax: {
    fontSize: 12,
    fontWeight: '600',
    color: '#78716C',
  },
  metricLabel: {
    fontSize: 10,
    color: '#57534E',
    fontWeight: '600',
  },
  progressTrack: {
    height: 6,
    backgroundColor: '#F3E8D2',
    borderRadius: 999,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  emptyHint: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '700',
    color: '#9A3412',
    textAlign: 'center',
  },
  selectedCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 92,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 6,
  },
  selectedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectedIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatarDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  selectedName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1C1917',
  },
  selectedCode: {
    fontSize: 12,
    color: '#78716C',
    fontWeight: '600',
  },
  timerBanner: {
    marginTop: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#FFFBEB',
  },
  overtimeBannerText: {
    color: '#DC2626',
    fontWeight: '800',
    fontSize: 13,
  },
  warnBannerText: {
    color: '#B45309',
    fontWeight: '800',
    fontSize: 13,
  },
  okBannerText: {
    color: '#047857',
    fontWeight: '700',
    fontSize: 13,
  },
  waitBannerText: {
    color: '#1D4ED8',
    fontWeight: '700',
    fontSize: 13,
  },
  selectedActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  actionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    alignItems: 'center',
  },
  inBtn: { backgroundColor: '#059669' },
  ffBtn: { backgroundColor: '#D97706' },
  outBtn: { backgroundColor: '#DC2626' },
  actionBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 12,
  },
  bottomControls: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    gap: 6,
  },
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: 'rgba(255,255,255,0.88)',
    borderRadius: 10,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#44403C',
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    justifyContent: 'center',
  },
  presetBtn: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E7E5E4',
  },
  presetBtnActive: {
    backgroundColor: '#9A3412',
    borderColor: '#9A3412',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#44403C',
  },
  presetTextActive: {
    color: '#FFFFFF',
  },
});
