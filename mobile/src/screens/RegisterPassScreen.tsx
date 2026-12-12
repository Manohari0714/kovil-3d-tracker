import React, { useMemo, useState } from 'react';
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

interface RegisterPassScreenProps {
  snapshot: TempleSnapshot | null;
  nowMs: number;
  loggedInPassCode: string | null;
  onRegister: (payload: {
    fullName: string;
    phone: string;
    groupSize: number;
    avatarColor: string;
  }) => Promise<{ message: string; visitor: VisitorPass }>;
  onLogin: (identifier: string) => Promise<{ message: string; visitor: VisitorPass }>;
  onLogout: () => void;
  onCheckIn: (passCode: string) => Promise<{ message: string }>;
}

const AVATAR_SWATCHES = [
  '#FF7A00',
  '#E63946',
  '#2A9D8F',
  '#2563EB',
  '#9B5DE5',
  '#D97706',
];

export const RegisterPassScreen: React.FC<RegisterPassScreenProps> = ({
  snapshot,
  nowMs,
  loggedInPassCode,
  onRegister,
  onLogin,
  onLogout,
  onCheckIn,
}) => {
  const [authMode, setAuthMode] = useState<'REGISTER' | 'LOGIN'>('REGISTER');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [groupSize, setGroupSize] = useState(1);
  const [avatarColor, setAvatarColor] = useState(AVATAR_SWATCHES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [fallbackPass, setFallbackPass] = useState<VisitorPass | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const config = snapshot?.config;
  const stats = snapshot?.stats;

  // Always resolve live pass from real-time snapshot if logged in
  const activePass = useMemo(() => {
    if (!loggedInPassCode) return fallbackPass;
    return (
      snapshot?.insideVisitors.find((v) => v.passCode === loggedInPassCode) ||
      snapshot?.registeredVisitors.find((v) => v.passCode === loggedInPassCode) ||
      snapshot?.recentExitedVisitors?.find((v) => v.passCode === loggedInPassCode) ||
      fallbackPass
    );
  }, [loggedInPassCode, snapshot, fallbackPass]);

  const activeTiming =
    activePass && config ? getLiveTiming(activePass, config, nowMs) : null;

  const handleRegister = async () => {
    if (!fullName.trim()) {
      Alert.alert('Missing Name', 'Please enter the devotee full name.');
      return;
    }
    const cleanPhone = phone.replace(/\D/g, '');
    if (!/^\d{10}$/.test(cleanPhone)) {
      Alert.alert('Invalid Mobile Number', 'Please enter a valid 10-digit mobile number.');
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await onRegister({
        fullName: fullName.trim(),
        phone: cleanPhone,
        groupSize,
        avatarColor,
      });
      setFallbackPass(res.visitor);
      setStatusMsg(res.message);
      setFullName('');
      setPhone('');
    } catch (err) {
      Alert.alert('Registration Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async () => {
    const trimmed = loginIdentifier.trim();
    if (!trimmed) {
      Alert.alert('Enter Mobile or Pass Code', 'Please enter your 10-digit mobile number or KVL pass code.');
      return;
    }
    const upper = trimmed.toUpperCase();
    const isPassCode = /^KVL-[A-Z0-9]+$/.test(upper);
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (!isPassCode && !/^\d{10}$/.test(digitsOnly)) {
      Alert.alert(
        'Invalid Login Input',
        'Please enter a valid 10-digit mobile number or Pass Code (e.g. KVL-AB12C).'
      );
      return;
    }
    setSubmitting(true);
    setStatusMsg(null);
    try {
      const res = await onLogin(isPassCode ? upper : digitsOnly);
      setFallbackPass(res.visitor);
      setStatusMsg(res.message);
      setLoginIdentifier('');
    } catch (err) {
      Alert.alert('Login Failed', err instanceof Error ? err.message : 'Pass not found');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickEnter = async (passCode: string) => {
    setSubmitting(true);
    try {
      const res = await onCheckIn(passCode);
      setStatusMsg(res.message);
    } catch (err) {
      Alert.alert('Entry Blocked', err instanceof Error ? err.message : 'Capacity or pass error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Devotee Login &amp; Registration</Text>
        <Text style={styles.bannerSub}>
          Live Inside: {stats?.currentInside ?? 0} / {stats?.maxCapacity ?? 500} •{' '}
          {config?.allowedDurationMinutes ?? 30}m limit (alert{' '}
          {config?.alertBeforeMinutes ?? 10}m before) • {config?.currencySymbol ?? '₹'}
          {config?.penaltyPerSlab ?? 20}/{config?.penaltySlabMinutes ?? 5}m penalty
        </Text>
      </View>

      {/* Active Logged-In Devotee Digital Pass */}
      {activePass && (
        <View style={styles.passCard}>
          <View style={styles.passTopRow}>
            <Text style={styles.passHeader}>YOUR DIGITAL KOVIL PASS</Text>
            <TouchableOpacity
              onPress={() => {
                onLogout();
                setFallbackPass(null);
                setStatusMsg(null);
              }}
            >
              <Text style={styles.logoutText}>Switch / Logout</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.passBadgeRow}>
            <View style={[styles.passAvatarDot, { backgroundColor: activePass.avatarColor }]} />
            <Text style={styles.passCodeText}>{activePass.passCode}</Text>
          </View>
          <Text style={styles.passDetails}>
            {activePass.fullName} • {activePass.groupSize} Member(s) • {activePass.status}
          </Text>

          {activePass.status === 'REGISTERED' && (
            <>
              <Text style={styles.passRuleNote}>
                Use Pass Code at IN Gate to enter the 3D Kovil. You have {config?.allowedDurationMinutes ?? 30}m after entry.
              </Text>
              <TouchableOpacity
                style={styles.enterNowBtn}
                onPress={() => handleQuickEnter(activePass.passCode)}
                disabled={submitting}
              >
                <Text style={styles.enterNowText}>Enter Kovil IN Gate Now</Text>
              </TouchableOpacity>
            </>
          )}

          {activePass.status === 'INSIDE' && activeTiming && (
            <View
              style={[
                styles.livePassTimerBox,
                activeTiming.timerState === 'WARNING' && { backgroundColor: '#FEF3C7' },
                activeTiming.timerState === 'OVERTIME' && { backgroundColor: '#FEE2E2' },
              ]}
            >
              <Text
                style={[
                  styles.livePassTimerText,
                  activeTiming.timerState === 'OVERTIME'
                    ? { color: '#B91C1C' }
                    : activeTiming.timerState === 'WARNING'
                    ? { color: '#B45309' }
                    : { color: '#047857' },
                ]}
              >
                {activeTiming.timerState === 'OVERTIME'
                  ? `OVERTIME +${formatSeconds(activeTiming.overtimeSeconds)} • Penalty: ${
                      config?.currencySymbol ?? '₹'
                    }${activeTiming.livePenalty}`
                  : activeTiming.timerState === 'WARNING'
                  ? `10-MIN ALERT! ${formatSeconds(activeTiming.remainingSeconds)} left — Proceed to OUT Gate`
                  : `Inside Kovil • ${formatSeconds(activeTiming.remainingSeconds)} remaining`}
              </Text>
            </View>
          )}

          {activePass.status === 'EXITED' && (
            <Text style={styles.exitedNote}>
              Visit Completed ({activePass.durationMinutes}m) • Penalty:{' '}
              {config?.currencySymbol ?? '₹'}
              {activePass.penaltyAmount}
            </Text>
          )}
        </View>
      )}

      {/* Register / Login Form */}
      <View style={styles.card}>
        <View style={styles.modeSwitch}>
          <TouchableOpacity
            style={[styles.modeBtn, authMode === 'REGISTER' && styles.modeBtnActive]}
            onPress={() => setAuthMode('REGISTER')}
          >
            <Text style={[styles.modeText, authMode === 'REGISTER' && styles.modeTextActive]}>
              New Register
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeBtn, authMode === 'LOGIN' && styles.modeBtnActive]}
            onPress={() => setAuthMode('LOGIN')}
          >
            <Text style={[styles.modeText, authMode === 'LOGIN' && styles.modeTextActive]}>
              Devotee Login
            </Text>
          </TouchableOpacity>
        </View>

        {authMode === 'REGISTER' ? (
          <>
            <Text style={styles.label}>Devotee Full Name</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Muruganandam S"
              value={fullName}
              onChangeText={setFullName}
            />

            <Text style={styles.label}>Mobile Number (10 digits)</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 9876543210"
              keyboardType="number-pad"
              maxLength={10}
              value={phone}
              onChangeText={(text) => setPhone(text.replace(/\D/g, '').slice(0, 10))}
            />
            <Text
              style={[
                styles.phoneHint,
                phone.length === 10 ? { color: '#047857' } : { color: '#9A3412' },
              ]}
            >
              {phone.length === 10
                ? 'Valid 10-digit mobile number'
                : `Enter 10 digits (${phone.length}/10)`}
            </Text>

            <Text style={styles.label}>Members Count (counts toward 500 limit)</Text>
            <View style={styles.stepperRow}>
              {[1, 2, 3, 4, 5].map((num) => (
                <TouchableOpacity
                  key={num}
                  style={[styles.stepBtn, groupSize === num && styles.stepBtnActive]}
                  onPress={() => setGroupSize(num)}
                >
                  <Text style={[styles.stepText, groupSize === num && styles.stepTextActive]}>
                    {num}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>3D Cartoon Outfit Color</Text>
            <View style={styles.swatchRow}>
              {AVATAR_SWATCHES.map((color) => (
                <TouchableOpacity
                  key={color}
                  style={[
                    styles.swatch,
                    { backgroundColor: color },
                    avatarColor === color && styles.swatchSelected,
                  ]}
                  onPress={() => setAvatarColor(color)}
                />
              ))}
            </View>

            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleRegister}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.submitText}>Register &amp; Get Pass</Text>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <>
            <Text style={styles.label}>Registered Mobile Number or Pass Code</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 9876543210 or KVL-AB12C"
              autoCapitalize="characters"
              value={loginIdentifier}
              onChangeText={setLoginIdentifier}
            />
            <TouchableOpacity
              style={styles.submitBtn}
              onPress={handleLogin}
              disabled={submitting}
            >
              {submitting ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.submitText}>Login to View My Pass</Text>
              )}
            </TouchableOpacity>
          </>
        )}

        {statusMsg && <Text style={styles.statusMsg}>{statusMsg}</Text>}
      </View>

      {/* Only real registered / inside devotees */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Registered Waiting at IN Gate ({snapshot?.registeredVisitors.length ?? 0})
        </Text>
        {snapshot?.registeredVisitors.length === 0 && (
          <Text style={styles.emptyText}>No devotees waiting at the IN Gate.</Text>
        )}
        {snapshot?.registeredVisitors.map((v) => (
          <View key={v._id} style={styles.listRow}>
            <View style={styles.listLeft}>
              <View style={[styles.colorDot, { backgroundColor: v.avatarColor }]} />
              <View>
                <Text style={styles.rowTitle}>
                  {v.fullName} ({v.groupSize}x)
                </Text>
                <Text style={styles.rowSub}>
                  {v.passCode} • {v.phone}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.admitSmallBtn}
              onPress={() => handleQuickEnter(v.passCode)}
            >
              <Text style={styles.admitSmallText}>IN Gate</Text>
            </TouchableOpacity>
          </View>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>
          Currently Inside Kovil ({snapshot?.insideVisitors.length ?? 0} passes)
        </Text>
        {snapshot?.insideVisitors.length === 0 && (
          <Text style={styles.emptyText}>No devotees inside right now.</Text>
        )}
        {snapshot?.insideVisitors.map((v) => {
          const t = config ? getLiveTiming(v, config, nowMs) : null;
          const isOver = t?.timerState === 'OVERTIME';
          const isWarn = t?.timerState === 'WARNING';
          return (
            <View key={v._id} style={styles.listRow}>
              <View style={[styles.listLeft, { flex: 1 }]}>
                <View style={[styles.colorDot, { backgroundColor: v.avatarColor }]} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle}>
                    {v.fullName} ({v.groupSize}x)
                  </Text>
                  <Text style={styles.rowSub}>{v.passCode}</Text>
                  {(isWarn || isOver) && (
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: '700',
                        color: isOver ? '#B91C1C' : '#B45309',
                        marginTop: 2,
                      }}
                    >
                      {isOver
                        ? 'Overtime Penalty Alert Active!'
                        : '10-Min Pre-Exit Alert Sent!'}
                    </Text>
                  )}
                </View>
              </View>
              <Text
                style={[
                  styles.timerPill,
                  isOver
                    ? styles.pillRed
                    : isWarn
                    ? styles.pillAmber
                    : styles.pillGreen,
                ]}
              >
                {isOver
                  ? `+${formatSeconds(t?.overtimeSeconds ?? 0)} (${config?.currencySymbol ?? '₹'}${
                      t?.livePenalty ?? 0
                    })`
                  : `${formatSeconds(t?.remainingSeconds ?? 0)} left`}
              </Text>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FFF7ED' },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  banner: {
    backgroundColor: '#7C2D12',
    borderRadius: 16,
    padding: 14,
  },
  bannerTitle: { color: '#FEF3C7', fontSize: 17, fontWeight: '800' },
  bannerSub: { color: '#FDE68A', fontSize: 12, marginTop: 4, fontWeight: '600' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  modeSwitch: {
    flexDirection: 'row',
    backgroundColor: '#F5F5F4',
    borderRadius: 10,
    padding: 4,
    marginBottom: 10,
  },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#C2410C' },
  modeText: { fontSize: 13, fontWeight: '800', color: '#57534E' },
  modeTextActive: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#431407', marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: '#78716C', marginTop: 8, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#E7E5E4',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#FAFAF9',
  },
  stepperRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  stepBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E7E5E4',
    alignItems: 'center',
  },
  stepBtnActive: { backgroundColor: '#EA580C', borderColor: '#EA580C' },
  stepText: { fontWeight: '800', color: '#44403C' },
  stepTextActive: { color: '#FFFFFF' },
  swatchRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  swatch: { width: 32, height: 32, borderRadius: 16 },
  swatchSelected: { borderWidth: 3, borderColor: '#1C1917' },
  submitBtn: {
    marginTop: 14,
    backgroundColor: '#C2410C',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  statusMsg: { marginTop: 10, color: '#047857', fontWeight: '700', fontSize: 13 },
  phoneHint: { marginTop: 4, fontSize: 11, fontWeight: '700' },
  passCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  passTopRow: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  passHeader: { fontSize: 12, fontWeight: '900', color: '#9A3412', letterSpacing: 1 },
  logoutText: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
  passBadgeRow: {
    marginVertical: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  passAvatarDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
  },
  passCodeText: { fontSize: 22, fontWeight: '900', color: '#431407', letterSpacing: 1.5 },
  passDetails: { fontSize: 14, fontWeight: '700', color: '#78716C', marginTop: 4 },
  passRuleNote: { fontSize: 12, color: '#9A3412', textAlign: 'center', marginTop: 6 },
  enterNowBtn: {
    marginTop: 12,
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
  },
  enterNowText: { color: '#FFF', fontWeight: '800', fontSize: 14 },
  livePassTimerBox: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#D1FAE5',
  },
  livePassTimerText: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  exitedNote: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '700',
    color: '#57534E',
  },
  emptyText: { color: '#78716C', fontSize: 13 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F5F5F4',
  },
  listLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  colorDot: { width: 14, height: 14, borderRadius: 7 },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#1C1917' },
  rowSub: { fontSize: 12, color: '#78716C' },
  admitSmallBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  admitSmallText: { color: '#FFF', fontWeight: '800', fontSize: 12 },
  timerPill: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '800',
    overflow: 'hidden',
  },
  pillGreen: { backgroundColor: '#D1FAE5', color: '#065F46' },
  pillAmber: { backgroundColor: '#FEF3C7', color: '#92400E' },
  pillRed: { backgroundColor: '#FEE2E2', color: '#B91C1C' },
});
