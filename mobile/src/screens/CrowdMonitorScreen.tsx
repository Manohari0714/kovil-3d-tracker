import React, { useEffect, useState } from 'react';
import {
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { TempleSnapshot } from '../types/temple';
import { formatSeconds, getLiveTiming } from '../utils/formatters';

interface CrowdMonitorScreenProps {
  snapshot: TempleSnapshot | null;
  nowMs: number;
  onCheckOut: (passCode: string, penaltyPaid?: boolean) => Promise<unknown>;
  onUpdateConfig: (payload: {
    maxCapacity?: number;
    allowedDurationMinutes?: number;
    alertBeforeMinutes?: number;
    penaltySlabMinutes?: number;
    penaltyPerSlab?: number;
  }) => Promise<unknown>;
  onResetTemple: () => Promise<unknown>;
}

export const CrowdMonitorScreen: React.FC<CrowdMonitorScreenProps> = ({
  snapshot,
  nowMs,
  onCheckOut,
  onUpdateConfig,
  onResetTemple,
}) => {
  const config = snapshot?.config;
  const stats = snapshot?.stats;

  const [maxCapacity, setMaxCapacity] = useState(String(config?.maxCapacity ?? 500));
  const [allowedMins, setAllowedMins] = useState(
    String(config?.allowedDurationMinutes ?? 30)
  );
  const [alertBeforeMins, setAlertBeforeMins] = useState(
    String(config?.alertBeforeMinutes ?? 10)
  );
  const [slabMins, setSlabMins] = useState(String(config?.penaltySlabMinutes ?? 5));
  const [penaltyFee, setPenaltyFee] = useState(String(config?.penaltyPerSlab ?? 20));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (config) {
      setMaxCapacity(String(config.maxCapacity));
      setAllowedMins(String(config.allowedDurationMinutes));
      setAlertBeforeMins(String(config.alertBeforeMinutes ?? 10));
      setSlabMins(String(config.penaltySlabMinutes));
      setPenaltyFee(String(config.penaltyPerSlab));
    }
  }, [
    config?.maxCapacity,
    config?.allowedDurationMinutes,
    config?.alertBeforeMinutes,
    config?.penaltySlabMinutes,
    config?.penaltyPerSlab,
  ]);

  const sortedInside = [...(snapshot?.insideVisitors || [])].sort((a, b) => {
    if (!config) return 0;
    const ta = getLiveTiming(a, config, nowMs);
    const tb = getLiveTiming(b, config, nowMs);
    return tb.elapsedSeconds - ta.elapsedSeconds;
  });

  const handleSaveRules = async () => {
    setSaving(true);
    try {
      await onUpdateConfig({
        maxCapacity: Number(maxCapacity) || 500,
        allowedDurationMinutes: Number(allowedMins) || 30,
        alertBeforeMinutes: Number(alertBeforeMins) || 10,
        penaltySlabMinutes: Number(slabMins) || 5,
        penaltyPerSlab: Number(penaltyFee) || 20,
      });
      Alert.alert('Saved', 'Kovil capacity, 10-min alert, and penalty rules updated.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{stats?.currentInside ?? 0}</Text>
          <Text style={styles.statLbl}>Inside Now</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#047857' }]}>
            {stats?.availableSlots ?? 500}
          </Text>
          <Text style={styles.statLbl}>Free Slots</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#D97706' }]}>
            {stats?.warningCount ?? 0}
          </Text>
          <Text style={styles.statLbl}>10m Alerts</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#DC2626' }]}>
            {stats?.overtimeCount ?? 0}
          </Text>
          <Text style={styles.statLbl}>Overtime</Text>
        </View>
      </View>

      {/* Real-Time Per-Person Alerts Feed */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Real-Time Per-Person Alerts &amp; Gate Feed ({snapshot?.recentAlerts?.length ?? 0})
        </Text>
        {(!snapshot?.recentAlerts || snapshot.recentAlerts.length === 0) && (
          <Text style={styles.emptyText}>
            No real-time alerts yet. Register &amp; admit a devotee at IN Gate to track live alerts.
          </Text>
        )}
        {snapshot?.recentAlerts?.slice(0, 12).map((item) => {
          const isWarn = item.type === 'TEN_MIN_WARNING';
          const isOver = item.type === 'OVERTIME_ALERT';
          return (
            <View
              key={item._id}
              style={[
                styles.feedRow,
                isWarn && { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
                isOver && { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
              ]}
            >
              <Text
                style={[
                  styles.feedType,
                  isWarn && { color: '#B45309' },
                  isOver && { color: '#B91C1C' },
                ]}
              >
                {item.type.replace(/_/g, ' ')} • {new Date(item.createdAt).toLocaleTimeString()}
              </Text>
              <Text style={styles.feedMsg}>{item.message}</Text>
            </View>
          );
        })}
      </View>

      {/* Live Inside Devotees */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Live Inside Devotees ({sortedInside.length} passes)
        </Text>
        {sortedInside.length === 0 && (
          <Text style={styles.emptyText}>
            No devotees currently inside. Register a pass and scan at IN Gate to start real-time tracking.
          </Text>
        )}

        {sortedInside.map((v) => {
          const t = config ? getLiveTiming(v, config, nowMs) : null;
          const isOver = t?.timerState === 'OVERTIME';
          const isWarn = t?.timerState === 'WARNING';

          return (
            <View
              key={v._id}
              style={[
                styles.visitorCard,
                isOver && styles.visitorOvertime,
                isWarn && styles.visitorWarn,
              ]}
            >
              <View style={styles.visitorTop}>
                <View style={styles.visitorLeft}>
                  <View style={[styles.dot, { backgroundColor: v.avatarColor }]} />
                  <View>
                    <Text style={styles.vName}>
                      {v.fullName} ({v.groupSize}x)
                    </Text>
                    <Text style={styles.vMeta}>
                      {v.passCode} • {v.phone}
                    </Text>
                  </View>
                </View>

                <Text
                  style={[
                    styles.badge,
                    isOver
                      ? styles.badgeRed
                      : isWarn
                      ? styles.badgeAmber
                      : styles.badgeGreen,
                  ]}
                >
                  {isOver
                    ? `PENALTY ${config?.currencySymbol ?? '₹'}${t?.livePenalty ?? 0}`
                    : isWarn
                    ? `10m ALERT • ${formatSeconds(t?.remainingSeconds ?? 0)}`
                    : `${formatSeconds(t?.remainingSeconds ?? 0)} left`}
                </Text>
              </View>

              {(isWarn || isOver) && (
                <Text
                  style={[
                    styles.personalAlertNote,
                    isOver ? { color: '#B91C1C' } : { color: '#B45309' },
                  ]}
                >
                  {isOver
                    ? `Alert: ${v.fullName} exceeded ${config?.allowedDurationMinutes ?? 30}m!`
                    : `10-Min Alert sent to ${v.fullName} (${v.phone}) — Head to OUT Gate`}
                </Text>
              )}

              <View style={styles.visitorBottom}>
                <Text style={styles.elapsedText}>
                  Elapsed: {formatSeconds(t?.elapsedSeconds ?? 0)} /{' '}
                  {config?.allowedDurationMinutes ?? 30}m
                </Text>
                <View style={styles.vActions}>
                  <TouchableOpacity
                    style={styles.exitBtn}
                    onPress={() => onCheckOut(v.passCode, true)}
                  >
                    <Text style={styles.exitText}>Check Out</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        })}
      </View>

      {/* Rules & Capacity Config */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Kovil Rules &amp; Real-Time Controls</Text>

        <View style={styles.formGrid}>
          <View style={styles.formField}>
            <Text style={styles.label}>Max Members Inside</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={maxCapacity}
              onChangeText={setMaxCapacity}
            />
          </View>
          <View style={styles.formField}>
            <Text style={styles.label}>Allowed Time (mins)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={allowedMins}
              onChangeText={setAllowedMins}
            />
          </View>
          <View style={styles.formField}>
            <Text style={styles.label}>Alert Before Exit (mins)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={alertBeforeMins}
              onChangeText={setAlertBeforeMins}
            />
          </View>
          <View style={styles.formField}>
            <Text style={styles.label}>Penalty Slab (mins)</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={slabMins}
              onChangeText={setSlabMins}
            />
          </View>
          <View style={styles.formField}>
            <Text style={styles.label}>Penalty Fee ({config?.currencySymbol ?? '₹'})</Text>
            <TextInput
              style={styles.input}
              keyboardType="numeric"
              value={penaltyFee}
              onChangeText={setPenaltyFee}
            />
          </View>
        </View>

        <TouchableOpacity
          style={styles.saveBtn}
          onPress={handleSaveRules}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>
            {saving ? 'Saving...' : 'Update Kovil Rules'}
          </Text>
        </TouchableOpacity>

        <View style={styles.adminToolsRow}>
          <TouchableOpacity
            style={styles.resetBtn}
            onPress={() => onResetTemple()}
          >
            <Text style={styles.resetBtnText}>Clear All / Reset Real-Time Session</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF7ED' },
  content: { padding: 14, paddingBottom: 32, gap: 12 },
  statsGrid: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  statNum: { fontSize: 20, fontWeight: '900', color: '#C2410C' },
  statLbl: { fontSize: 10, fontWeight: '700', color: '#78716C', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#431407', marginBottom: 10 },
  emptyText: { color: '#78716C', fontSize: 13 },
  feedRow: {
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    backgroundColor: '#FAFAF9',
    marginBottom: 6,
  },
  feedType: { fontSize: 10, fontWeight: '900', color: '#57534E' },
  feedMsg: { fontSize: 12, fontWeight: '700', color: '#1C1917', marginTop: 2 },
  visitorCard: {
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#FAFAF9',
    borderWidth: 1,
    borderColor: '#E7E5E4',
    marginBottom: 8,
  },
  visitorOvertime: { backgroundColor: '#FEF2F2', borderColor: '#FCA5A5' },
  visitorWarn: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  visitorTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  visitorLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  vName: { fontSize: 14, fontWeight: '800', color: '#1C1917' },
  vMeta: { fontSize: 11, color: '#78716C', fontWeight: '600' },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
  },
  badgeGreen: { backgroundColor: '#D1FAE5', color: '#065F46' },
  badgeAmber: { backgroundColor: '#FEF3C7', color: '#92400E' },
  badgeRed: { backgroundColor: '#FEE2E2', color: '#B91C1C' },
  personalAlertNote: {
    fontSize: 11,
    fontWeight: '800',
    marginTop: 6,
  },
  visitorBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
    flexWrap: 'wrap',
    gap: 6,
  },
  elapsedText: { fontSize: 12, color: '#57534E', fontWeight: '600' },
  vActions: { flexDirection: 'row', gap: 6 },
  warnBtn: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  ffBtn: {
    backgroundColor: '#D97706',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 7,
  },
  ffText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  exitBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
  },
  exitText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  formGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  formField: { width: '48%' },
  label: { fontSize: 11, fontWeight: '700', color: '#78716C', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E7E5E4',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    backgroundColor: '#FAFAF9',
    fontWeight: '700',
  },
  saveBtn: {
    marginTop: 12,
    backgroundColor: '#7C2D12',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#FEF3C7', fontWeight: '800', fontSize: 14 },
  adminToolsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  resetBtn: {
    flex: 1,
    backgroundColor: '#FEE2E2',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FCA5A5',
  },
  resetBtnText: { color: '#991B1B', fontWeight: '800', fontSize: 12 },
  demoBtn: {
    flex: 1,
    backgroundColor: '#FFEDD5',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  demoBtnText: { color: '#9A3412', fontWeight: '800', fontSize: 12 },
});
