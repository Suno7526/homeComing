// 웹 미리보기용: react-native-maps가 웹을 지원하지 않아 지도 대신 안내만 보여 준다.
import { forwardRef, useImperativeHandle } from 'react';

import type { MapCanvasHandle, MapCanvasProps } from './map-canvas';
import { MapPlaceholder } from './map-placeholder';

export type { MapCanvasHandle, MapCanvasProps, MapMarker } from './map-canvas';

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas({ markers }, ref) {
  useImperativeHandle(ref, () => ({ moveTo: () => {} }));
  return <MapPlaceholder title="지도는 앱에서 볼 수 있어요" count={markers.length} />;
});
