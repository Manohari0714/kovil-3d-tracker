import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { TempleSnapshot, VisitorPass } from '../types/temple';
import { formatSeconds, getLiveTiming } from '../utils/formatters';

interface GateControlScreenProps {
  snapshot: TempleSnapshot | null;
  nowMs: number;
  onCheckIn: (passCode: string) => Promise<{ message: string; visitor: VisitorPass }>;
  onCheckOut: (
    passCode: string,
    penaltyPaid?: boolean
  ) => Promise<{ message: string; visitor: VisitorPass }>;
}

export const GateControlScreen: React.FC<GateControlScreenProps> = ({
  snapshot,
  nowMs,
  onCheckIn,
  onCheckOut,
}) => {
  const [gateMode, setGateMode] = useState<'IN' | 'OUT'>('IN');
  const [passInput, setPassInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastResult, setLastResult] = useState<{ ok: boolean; text: string } | null>(null);

  const config = snapshot?.config;
  const stats = snapshot?.stats;

  const processPass = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    setBusy(true);
    try {
      if (gateMode === 'IN') {
        const res = await onCheckIn(code);
        setLastResult({ ok: true, text: res.message });
      } else {
        const res = await onCheckOut(code, true);
        setLastResult({ ok: true, text: res.message });
      }
      setPassInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gate operation failed';
      setLastResult({ ok: false, text: msg });
      Alert.alert(gateMode === 'IN' ? 'IN Gate Blocked' : 'OUT Gate Error', msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Gate Mode Switch */}
      <View style={styles.modeSwitch}>
        <TouchableOpacity
          style={[styles.modeBtn, gateMode === 'IN' && styles.modeInActive]}
          onPress={() => {
            setGateMode('IN');
            setLastResult(null);
          }}
        >
          <Text style={[styles.modeText, gateMode === 'IN' && styles.modeTextActive]}>
            IN GATE (Entry)
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.modeBtn, gateMode === 'OUT' && styles.modeOutActive]}
          onPress={() => {
            setGateMode('OUT');
            setLastResult(null);
          }}
        >
          <Text style={[styles.modeText, gateMode === 'OUT' && styles.modeTextActive]}>
            OUT GATE (Exit &amp; Penalty)
          </Text>
        </TouchableOpacity>
      </View>

      {/* Capacity Warning Banner */}
      <View style={styles.capacityCard}>
        <Text style={styles.capacityText}>
          Kovil Occupancy: {stats?.currentInside ?? 0} / {stats?.maxCapacity ?? 500} members
        </Text>
        <Text style={styles.capacitySub}>
          {(stats?.availableSlots ?? 0) === 0
            ? 'FULL CAPACITY REACHED — Wait for OUT Gate exits!'
            : `${stats?.availableSlots ?? 500} slots available for IN Gate entry`}
        </Text>
      </View>

      {/* Manual Pass Code Entry */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {gateMode === 'IN' ? 'Enter Pass Code at IN Gate' : 'Enter Pass Code at OUT Gate'}
        </Text>

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Pass Code (e.g. KVL-ABC12)"
            autoCapitalize="characters"
            value={passInput}
            onChangeText={setPassInput}
          />
          <TouchableOpacity
            style={[
              styles.goBtn,
              { backgroundColor: gateMode === 'IN' ? '#059669' : '#DC2626' },
            ]}
            disabled={busy}
            onPress={() => processPass(passInput)}
          >
            {busy ? (
              <ActivityIndicator color="#FFF" />
            ) : (
              <Text style={styles.goBtnText}>{gateMode === 'IN' ? 'Admit' : 'Check Out'}</Text>
            )}
          </TouchableOpacity>
        </View>

        {lastResult && (
          <View
            style={[
              styles.resultBox,
              lastResult.ok ? styles.resultOk : styles.resultErr,
            ]}
          >
            <Text style={styles.resultText}>{lastResult.text}</Text>
          </View>
        )}
      </View>

      {/* Quick Tap Queue / Inside List */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          {gateMode === 'IN'
            ? `Waiting at IN Gate (${snapshot?.registeredVisitors.length ?? 0})`
            : `Inside Kovil — Ready for OUT Gate (${snapshot?.insideVisitors.length ?? 0})`}
        </Text>

        {gateMode === 'IN' &&
          (snapshot?.registeredVisitors.length === 0 ? (
            <Text style={styles.emptyText}>No pre-registered passes waiting.</Text>
          ) : (
            snapshot?.registeredVisitors.map((v) => (
              <View key={v._id} style={styles.row}>
                <View>
                  <Text style={styles.rowName}>
                    {v.fullName} ({v.groupSize}x)
                  </Text>
                  <Text style={styles.rowSub}>
                    {v.passCode} • {v.phone}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.quickInBtn}
                  disabled={busy}
                  onPress={() => processPass(v.passCode)}
                >
                  <Text style={styles.quickBtnText}>Check IN</Text>
                </TouchableOpacity>
              </View>
            ))
          ))}

        {gateMode === 'OUT' &&
          (snapshot?.insideVisitors.length === 0 ? (
            <Text style={styles.emptyText}>No devotees currently inside.</Text>
          ) : (
            snapshot?.insideVisitors.map((v) => {
              const t = config ? getLiveTiming(v, config, nowMs) : null;
              const isOver = t?.timerState === 'OVERTIME';
              return (
                <View key={v._id} style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowName}>
                      {v.fullName} ({v.groupSize}x) • {v.passCode}
                    </Text>
                    <Text style={[styles.rowSub, isOver && { color: '#DC2626', fontWeight: '800' }]}>
                      {isOver
                        ? `OVERTIME +${formatSeconds(t?.overtimeSeconds ?? 0)} • Penalty: ${
                            config?.currencySymbol ?? '₹'
                          }${t?.livePenalty ?? 0}`
                        : `Inside ${formatSeconds(t?.elapsedSeconds ?? 0)} • No Penalty`}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[
                      styles.quickOutBtn,
                      isOver && { backgroundColor: '#B91C1C' },
                    ]}
                    disabled={busy}
                    onPress={() => processPass(v.passCode)}
                  >
                    <Text style={styles.quickBtnText}>
                      {isOver
                        ? `Pay ${config?.currencySymbol ?? '₹'}${t?.livePenalty ?? 0} & Exit`
                        : 'Check OUT'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            })
          ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF7ED' },
  content: { padding: 14, paddingBottom: 32, gap: 12 },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#E7E5E4',
    borderRadius: 12,
    padding: 4,
  },
  modeBtn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  modeInActive: { backgroundColor: '#059669' },
  modeOutActive: { backgroundColor: '#DC2626' },
  modeText: { fontWeight: '800', fontSize: 13, color: '#44403C' },
  modeTextActive: { color: '#FFFFFF' },
  capacityCard: {
    backgroundColor: '#FEF3C7',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  capacityText: { fontSize: 15, fontWeight: '800', color: '#7C2D12' },
  capacitySub: { fontSize: 12, fontWeight: '600', color: '#9A3412', marginTop: 2 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#431407', marginBottom: 10 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FAFAF9',
    fontWeight: '700',
  },
  goBtn: {
    paddingHorizontal: 16,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  resultBox: {
    marginTop: 10,
    padding: 10,
    borderRadius: 10,
  },
  resultOk: { backgroundColor: '#D1FAE5' },
  resultErr: { backgroundColor: '#FEE2E2' },
  resultText: { fontWeight: '700', fontSize: 13, color: '#1C1917' },
  emptyText: { color: '#78716C', fontSize: 13 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F4',
    gap: 8,
  },
  rowName: { fontSize: 14, fontWeight: '700', color: '#1C1917' },
  rowSub: { fontSize: 12, color: '#78716C', marginTop: 2 },
  quickInBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  quickOutBtn: {
    backgroundColor: '#EA580C',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  quickBtnText: { color: '#FFF', fontWeight: '800', fontSize: 12 },
});
