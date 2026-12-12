import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { WebView, WebViewMessageEvent, WebViewProps } from 'react-native-webview';
import { getApiBaseUrl } from '../config/api';
import { KOVIL_SCENE_ENGINE_BODY } from '../threeScene/kovilSceneCode';
import { Kovil3DViewProps } from './Kovil3DView.types';

const SafeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

export const Kovil3DView: React.FC<Kovil3DViewProps> = ({
  snapshot,
  latestEvent,
  cameraPreset,
  focusedPassCode,
  onSelectVisitor,
}) => {
  const webViewRef = useRef<WebView | null>(null);
  const [sceneReady, setSceneReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const apiBase = getApiBaseUrl();

  const html = useMemo(() => {
    const localThreeUrl = `${apiBase}/vendor/three/three.module.js`;
    const cdnThreeUrl = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';
    const unpkgThreeUrl = 'https://unpkg.com/three@0.170.0/build/three.module.js';

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #stage { width: 100%; height: 100%; overflow: hidden; background: #FFF4E0; touch-action: none; }
  </style>
</head>
<body>
  <div id="stage"></div>
  <script type="module">
    function postToRN(msg) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      }
    }

    window.addEventListener('error', (e) => {
      postToRN({ type: 'ERROR', message: e.message || 'WebGL script error' });
    });

    function importWithTimeout(url, ms) {
      return Promise.race([
        import(url),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout: ' + url)), ms))
      ]);
    }

    async function loadThree() {
      const urls = [
        [${JSON.stringify(localThreeUrl)}, 5000],
        [${JSON.stringify(cdnThreeUrl)}, 8000],
        [${JSON.stringify(unpkgThreeUrl)}, 8000]
      ];
      let lastErr = null;
      for (const [url, timeout] of urls) {
        try {
          return await importWithTimeout(url, timeout);
        } catch (err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('Could not load Three.js');
    }

    loadThree().then((THREE) => {
      const container = document.getElementById('stage');
      const initScene = new Function('THREE', 'container', 'callbacks', ${JSON.stringify(
        KOVIL_SCENE_ENGINE_BODY
      )});
      const ctrl = initScene(THREE, container, {
        onSelectVisitor: (passCode) => postToRN({ type: 'SELECT_VISITOR', passCode }),
      });

      window.__kovilCtrl = ctrl;

      function handleMsg(raw) {
        try {
          const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
          if (!data || !ctrl) return;
          if (data.type === 'SYNC_SNAPSHOT') ctrl.syncSnapshot(data.snapshot);
          if (data.type === 'TRIGGER_EVENT') ctrl.triggerEvent(data.event);
          if (data.type === 'CAMERA_PRESET') ctrl.setCameraPreset(data.preset);
          if (data.type === 'FOCUS_VISITOR') ctrl.focusVisitor(data.passCode);
        } catch (err) {
          // ignore malformed bridge message
        }
      }

      document.addEventListener('message', (e) => handleMsg(e.data));
      window.addEventListener('message', (e) => handleMsg(e.data));
      setTimeout(() => window.dispatchEvent(new Event('resize')), 80);
      postToRN({ type: 'READY' });
    }).catch((err) => {
      postToRN({ type: 'ERROR', message: err.message || '3D init failed' });
    });
  </script>
</body>
</html>`;
  }, [apiBase]);

  const postBridgeMessage = (payload: object) => {
    if (!sceneReady || !webViewRef.current) return;
    webViewRef.current.postMessage(JSON.stringify(payload));
  };

  useEffect(() => {
    if (sceneReady && snapshot) {
      postBridgeMessage({ type: 'SYNC_SNAPSHOT', snapshot });
    }
  }, [sceneReady, snapshot]);

  useEffect(() => {
    if (sceneReady && latestEvent) {
      postBridgeMessage({ type: 'TRIGGER_EVENT', event: latestEvent });
    }
  }, [sceneReady, latestEvent]);

  useEffect(() => {
    if (sceneReady) {
      postBridgeMessage({ type: 'CAMERA_PRESET', preset: cameraPreset });
    }
  }, [sceneReady, cameraPreset]);

  useEffect(() => {
    if (sceneReady && focusedPassCode) {
      postBridgeMessage({ type: 'FOCUS_VISITOR', passCode: focusedPassCode });
    }
  }, [sceneReady, focusedPassCode]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'READY') {
        setSceneReady(true);
        setLoadError(null);
      } else if (msg.type === 'SELECT_VISITOR' && msg.passCode) {
        onSelectVisitor?.(msg.passCode);
      } else if (msg.type === 'ERROR') {
        setLoadError(msg.message || '3D Scene failed to load');
      }
    } catch {
      // ignore non-JSON messages
    }
  };

  return (
    <View style={styles.container}>
      <SafeWebView
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html, baseUrl: apiBase }}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mixedContentMode="always"
        onMessage={handleMessage}
        style={styles.webview}
      />
      {!sceneReady && !loadError && (
        <View style={styles.loaderOverlay}>
          <ActivityIndicator size="large" color="#C2410C" />
          <Text style={styles.loaderText}>Loading 3D Kovil...</Text>
        </View>
      )}
      {loadError && (
        <View style={styles.loaderOverlay}>
          <Text style={styles.errorText}>{loadError}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF4E0',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  loaderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(255, 244, 224, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  loaderText: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: '600',
    color: '#7C2D12',
  },
  errorText: {
    fontSize: 14,
    color: '#B91C1C',
    textAlign: 'center',
  },
});
