import React, { useState } from 'react';
import {
  Platform,
  SafeAreaView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { useTempleLive } from './src/hooks/useTempleLive';
import { Temple3DScreen } from './src/screens/Temple3DScreen';
import { RegisterPassScreen } from './src/screens/RegisterPassScreen';
import { GateControlScreen } from './src/screens/GateControlScreen';
import { CrowdMonitorScreen } from './src/screens/CrowdMonitorScreen';

type TabKey = '3D' | 'REGISTER' | 'GATE' | 'MONITOR';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: '3D', label: '3D Kovil', icon: 'cube' },
  { key: 'REGISTER', label: 'Register', icon: 'person-add' },
  { key: 'GATE', label: 'IN / OUT', icon: 'enter' },
  { key: 'MONITOR', label: 'Monitor', icon: 'people' },
];

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { errorMessage: string | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { errorMessage: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { errorMessage: error?.message || 'Unexpected render error' };
  }

  render() {
    if (this.state.errorMessage) {
      return (
        <View style={styles.crashFallback}>
          <Text style={styles.crashTitle}>App Error</Text>
          <Text style={styles.crashText}>{this.state.errorMessage}</Text>
          <TouchableOpacity
            style={styles.crashBtn}
            onPress={() => this.setState({ errorMessage: null })}
          >
            <Text style={styles.crashBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function MainApp() {
  const [activeTab, setActiveTab] = useState<TabKey>('3D');
  const [editingUrl, setEditingUrl] = useState(false);
  const {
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
    error,
    nowMs,
    refresh,
    registerVisitor,
    checkInVisitor,
    checkOutVisitor,
    resetTemple,
    updateConfig,
  } = useTempleLive();
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);

  const androidTopPad =
    Platform.OS === 'android' ? (RNStatusBar.currentHeight || 28) : 0;

  return (
    <SafeAreaView style={[styles.safe, { paddingTop: androidTopPad }]}>
      <StatusBar style="dark" />

      {error && (
        <View style={styles.errorContainer}>
          <TouchableOpacity
            style={styles.errorBar}
            onPress={() => {
              setUrlDraft(apiBaseUrl);
              setEditingUrl((prev) => !prev);
            }}
          >
            <Text style={styles.errorText}>
              Backend offline ({apiBaseUrl}) — Tap to edit URL or retry
            </Text>
          </TouchableOpacity>

          {editingUrl && (
            <View style={styles.urlEditor}>
              <TextInput
                style={styles.urlInput}
                value={urlDraft}
                onChangeText={setUrlDraft}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="http://10.227.168.101:5000"
              />
              <TouchableOpacity
                style={styles.urlSaveBtn}
                onPress={() => {
                  changeApiUrl(urlDraft);
                  setEditingUrl(false);
                  setTimeout(refresh, 100);
                }}
              >
                <Text style={styles.urlSaveText}>Connect</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      {activeAlert && (
        <View
          style={[
            styles.alertBanner,
            activeAlert.type === 'OVERTIME_ALERT'
              ? styles.alertOvertime
              : styles.alertWarning,
          ]}
        >
          <Ionicons name="notifications" size={20} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.alertTitle}>
              {activeAlert.type === 'OVERTIME_ALERT'
                ? 'OVERTIME PENALTY ALERT'
                : '10-MIN PRE-EXIT ALERT'}
            </Text>
            <Text style={styles.alertMsg}>{activeAlert.message}</Text>
          </View>
          <TouchableOpacity onPress={dismissAlert}>
            <Ionicons name="close-circle" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.body}>
        {activeTab === '3D' && (
          <Temple3DScreen
            snapshot={snapshot}
            latestEvent={latestEvent}
            connected={connected}
            nowMs={nowMs}
            onCheckIn={checkInVisitor}
            onCheckOut={checkOutVisitor}
          />
        )}

        {activeTab === 'REGISTER' && (
          <RegisterPassScreen
            snapshot={snapshot}
            nowMs={nowMs}
            loggedInPassCode={loggedInPassCode}
            onRegister={registerVisitor}
            onLogin={loginVisitor}
            onLogout={logoutVisitor}
            onCheckIn={checkInVisitor}
          />
        )}

        {activeTab === 'GATE' && (
          <GateControlScreen
            snapshot={snapshot}
            nowMs={nowMs}
            onCheckIn={checkInVisitor}
            onCheckOut={checkOutVisitor}
          />
        )}

        {activeTab === 'MONITOR' && (
          <CrowdMonitorScreen
            snapshot={snapshot}
            nowMs={nowMs}
            onCheckOut={checkOutVisitor}
            onUpdateConfig={updateConfig}
            onResetTemple={resetTemple}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <TouchableOpacity
              key={tab.key}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.key)}
            >
              <Ionicons
                name={tab.icon}
                size={21}
                color={active ? '#C2410C' : '#78716C'}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MainApp />
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#FFF4E0',
  },
  crashFallback: {
    flex: 1,
    backgroundColor: '#FFF4E0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  crashTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#991B1B',
    marginBottom: 8,
  },
  crashText: {
    fontSize: 14,
    color: '#1C1917',
    textAlign: 'center',
    marginBottom: 16,
  },
  crashBtn: {
    backgroundColor: '#C2410C',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  crashBtnText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  errorContainer: {
    backgroundColor: '#991B1B',
  },
  errorBar: {
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  errorText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  urlEditor: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  urlInput: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
    fontWeight: '700',
    color: '#1C1917',
  },
  urlSaveBtn: {
    backgroundColor: '#EA580C',
    paddingHorizontal: 12,
    borderRadius: 8,
    justifyContent: 'center',
  },
  urlSaveText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 12,
  },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  alertWarning: {
    backgroundColor: '#D97706',
  },
  alertOvertime: {
    backgroundColor: '#DC2626',
  },
  alertTitle: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  alertMsg: {
    color: '#FFFBEB',
    fontSize: 12,
    fontWeight: '700',
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#FED7AA',
    paddingVertical: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#78716C',
    marginTop: 2,
  },
  tabLabelActive: {
    color: '#C2410C',
  },
});
