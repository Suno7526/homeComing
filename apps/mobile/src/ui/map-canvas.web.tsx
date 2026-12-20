// 웹 미리보기용: react-native-maps가 웹을 지원하지 않아 지도 대신 안내만 보여 준다. 화면 아래 목록·요약은 그대로 동작한다.
import { radius, spacing } from '@homecoming/shared';
import { forwardRef, useImperativeHandle } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';
import { useTokens } from './tokens';
import type { MapCanvasHandle, MapCanvasProps } from './map-canvas';

export type { MapCanvasHandle, MapCanvasProps, MapMarker } from './map-canvas';

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas({ markers }, ref) {
  const { c } = useTokens();
  useImperativeHandle(ref, () => ({ moveTo: () => {} }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: c.surfaceRaised }]}>
      <View style={[styles.card, { backgroundColor: c.surface }]}>
        <AppText variant="headline">지도는 앱에서 볼 수 있어요</AppText>
        <AppText variant="subhead" tone="textSecondary" numeric>
          {`지도 표시 ${markers.length}곳`}
        </AppText>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center' },
  card: { padding: spacing.xl, borderRadius: radius.lg, gap: spacing.xs, alignItems: 'center' },
});
