import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import * as THREE from 'three';
import { KOVIL_SCENE_ENGINE_BODY } from '../threeScene/kovilSceneCode';
import { Kovil3DViewProps } from './Kovil3DView.types';

interface SceneController {
  syncSnapshot: (s: unknown) => void;
  triggerEvent: (e: unknown) => void;
  setCameraPreset: (p: string) => void;
  focusVisitor: (code: string) => void;
  dispose: () => void;
}

export const Kovil3DView: React.FC<Kovil3DViewProps> = ({
  snapshot,
  latestEvent,
  cameraPreset,
  focusedPassCode,
  onSelectVisitor,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);
  const onSelectRef = useRef(onSelectVisitor);
  onSelectRef.current = onSelectVisitor;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const factory = new Function(
      'THREE',
      'container',
      'callbacks',
      KOVIL_SCENE_ENGINE_BODY
    ) as (
      threeLib: typeof THREE,
      containerEl: HTMLDivElement,
      callbacks: { onSelectVisitor: (passCode: string) => void }
    ) => SceneController;

    const ctrl = factory(THREE, el, {
      onSelectVisitor: (passCode: string) => {
        onSelectRef.current?.(passCode);
      },
    });
    controllerRef.current = ctrl;

    if (snapshot) {
      ctrl.syncSnapshot(snapshot);
    }

    return () => {
      ctrl.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (snapshot) {
      controllerRef.current?.syncSnapshot(snapshot);
    }
  }, [snapshot]);

  useEffect(() => {
    if (latestEvent) {
      controllerRef.current?.triggerEvent(latestEvent);
    }
  }, [latestEvent]);

  useEffect(() => {
    controllerRef.current?.setCameraPreset(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    if (focusedPassCode) {
      controllerRef.current?.focusVisitor(focusedPassCode);
    }
  }, [focusedPassCode]);

  return (
    <View style={styles.container}>
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#FFF4E0',
  },
});
