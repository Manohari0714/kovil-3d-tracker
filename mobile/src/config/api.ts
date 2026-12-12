import { NativeModules, Platform } from 'react-native';
import Constants from 'expo-constants';

function extractHost(uri?: string | null): string | null {
  if (!uri || typeof uri !== 'string') return null;
  const withoutScheme = uri.replace(/^[a-zA-Z0-9+.-]+:\/\//, '');
  const hostPart = withoutScheme.split('/')[0]?.split(':')[0];
  if (hostPart && hostPart !== 'localhost' && hostPart !== '127.0.0.1') {
    return hostPart;
  }
  return null;
}

export function resolveDefaultApiUrl(): string {
  try {
    if (process.env.EXPO_PUBLIC_API_URL && process.env.EXPO_PUBLIC_API_URL.trim()) {
      return process.env.EXPO_PUBLIC_API_URL.trim().replace(/\/+$/, '');
    }

    try {
      const extraApiUrl = (
        Constants?.expoConfig?.extra as { apiUrl?: string } | undefined
      )?.apiUrl;
      if (extraApiUrl && extraApiUrl.trim()) {
        return extraApiUrl.trim().replace(/\/+$/, '');
      }
    } catch {
      // ignore
    }

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.location?.hostname) {
        return `http://${window.location.hostname}:5000`;
      }
      return 'http://localhost:5000';
    }

    let expoConfigHost: string | null = null;
    let expoGoHost: string | null = null;
    let linkingHost: string | null = null;

    try {
      expoConfigHost = extractHost(Constants?.expoConfig?.hostUri);
    } catch {
      // ignore if manifest unavailable
    }

    try {
      const goCfg = (
        Constants as unknown as { expoGoConfig?: { debuggerHost?: string } }
      )?.expoGoConfig;
      expoGoHost = extractHost(goCfg?.debuggerHost);
    } catch {
      // ignore
    }

    try {
      linkingHost = extractHost(Constants?.linkingUri);
    } catch {
      // ignore
    }

    let scriptHost: string | null = null;
    try {
      const sourceCode = NativeModules?.SourceCode;
      const scriptURL: string | undefined =
        sourceCode?.getConstants?.()?.scriptURL || sourceCode?.scriptURL;
      scriptHost = extractHost(scriptURL);
    } catch {
      // ignore
    }

    const detectedHost = expoConfigHost || expoGoHost || linkingHost || scriptHost;
    if (detectedHost) {
      return `http://${detectedHost}:5000`;
    }

    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:5000';
    }
  } catch {
    // fallback safely
  }

  return 'http://localhost:5000';
}

let currentApiBaseUrl = resolveDefaultApiUrl();

export function getApiBaseUrl(): string {
  return currentApiBaseUrl;
}

export function setApiBaseUrl(nextUrl: string): string {
  const cleaned = nextUrl.trim().replace(/\/+$/, '');
  if (cleaned) {
    currentApiBaseUrl = cleaned.startsWith('http') ? cleaned : `http://${cleaned}`;
  }
  return currentApiBaseUrl;
}

export const API_BASE_URL = currentApiBaseUrl;

export async function apiRequest<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const res = await fetch(`${currentApiBaseUrl}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
