// 지도 캔버스 (iOS: Apple 지도, Android: Google 지도). 화면은 마커 목록만 넘기고, 클러스터 계산은 화면이 한다.
// 마커 누름 피드백은 지도가 스스로 한다. 확대 이동은 지도 자체 애니메이션(animateToRegion)만 쓰고, 동작 줄이기면 바로 이동한다.
// 웹은 map-canvas.web.tsx (react-native-maps가 웹을 지원하지 않는다).
import { radius, size, spacing, type MapRegion } from '@homecoming/shared';
import { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { AppText } from './text';
import { useTokens } from './tokens';

export interface MapMarker {
  key: string;
  lat: number;
  lng: number;
  /** 묶인 공고 수 */
  count: number;
  /** 시군구 자리(정확한 위치 아님) */
  approximate: boolean;
  /** 스크린리더 이름 */
  label: string;
}

export interface MapCanvasHandle {
  moveTo(region: MapRegion): void;
}

export interface MapCanvasProps {
  initialRegion: MapRegion;
  markers: readonly MapMarker[];
  onRegionChange(region: MapRegion): void;
  onPressMarker(key: string): void;
  onPressMap?(): void;
}

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  { initialRegion, markers, onRegionChange, onPressMarker, onPressMap },
  ref,
) {
  const { scheme, reduceMotion } = useTokens();
  const map = useRef<MapView>(null);
  useImperativeHandle(ref, () => ({
    moveTo: (region) => map.current?.animateToRegion(region, reduceMotion ? 0 : 350),
  }));

  return (
    <MapView
      ref={map}
      style={StyleSheet.absoluteFill}
      initialRegion={initialRegion}
      onRegionChangeComplete={(r) => onRegionChange(r)}
      onPress={onPressMap}
      userInterfaceStyle={scheme}
      showsPointsOfInterests={false}
      showsBuildings={false}
      toolbarEnabled={false}
      rotateEnabled={false}
      pitchEnabled={false}>
      {markers.map((m) => (
        <Marker
          // 개수가 바뀌면 새로 그린다 (tracksViewChanges를 끈 대신)
          key={`${m.key}:${m.count}`}
          coordinate={{ latitude: m.lat, longitude: m.lng }}
          tracksViewChanges={false}
          onPress={(e) => {
            e.stopPropagation();
            onPressMarker(m.key);
          }}
          accessibilityLabel={m.label}>
          <Bubble count={m.count} approximate={m.approximate} />
        </Marker>
      ))}
    </MapView>
  );
});

function Bubble({ count, approximate }: { count: number; approximate: boolean }) {
  const { c } = useTokens();
  // 정확한 위치: 액센트로 채운 원. 시군구 자리: 점선 테두리 원 (위치가 대략이라는 뜻)
  return (
    <View
      style={[
        styles.bubble,
        approximate
          ? { backgroundColor: c.surfaceRaised, borderColor: c.accentText, borderStyle: 'dashed' }
          : { backgroundColor: c.accent, borderColor: c.surface },
      ]}>
      <AppText variant="footnote" numeric style={{ color: approximate ? c.accentText : c.onAccent }} allowFontScaling={false}>
        {count > 99 ? '99+' : count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    minWidth: size.marker,
    height: size.marker,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
