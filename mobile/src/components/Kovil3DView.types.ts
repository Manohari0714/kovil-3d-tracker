import { TempleEvent, TempleSnapshot } from '../types/temple';

export type CameraPreset = 'OVERVIEW' | 'IN_GATE' | 'SANCTUM' | 'OUT_GATE';

export interface Kovil3DViewProps {
  snapshot: TempleSnapshot | null;
  latestEvent: TempleEvent | null;
  cameraPreset: CameraPreset;
  focusedPassCode: string | null;
  onSelectVisitor?: (passCode: string) => void;
}
