// 지도 캔버스 (iOS: Apple 지도, Android: Google 지도). 화면은 마커 목록만 넘기고, 클러스터 계산은 화면이 한다.
// 마커 누름 피드백은 지도가 스스로 한다. 확대 이동은 지도 자체 애니메이션(animateToRegion)만 쓰고, 동작 줄이기면 바로 이동한다.
// 웹은 map-canvas.web.tsx (react-native-maps가 웹을 지원하지 않는다).
import { radius, size, type MapRegion } from '@homecoming/shared';
import Constants from 'expo-constants';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';

import { MapPlaceholder } from './map-placeholder';
import { AppText } from './text';
import { useTokens } from './tokens';

export interface MapMarker {
  key: string;
  lat: number;
  lng: number;
  /** 이 자리(묶음)에 있는 주택 수 */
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

/**
 * 설치용 안드로이드 앱은 구글 지도 키가 없으면 지도를 여는 순간 꺼진다 → 키를 넣기 전(app.json extra.androidMaps)에는 안내로 대신한다.
 * Expo Go는 자기 키가 있어 그대로 보인다.
 */
const MAP_READY = Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient' || Constants.expoConfig?.extra?.androidMaps === true;

export const MapCanvas = forwardRef<MapCanvasHandle, MapCanvasProps>(function MapCanvas(
  { initialRegion, markers, onRegionChange, onPressMarker, onPressMap },
  ref,
) {
  const { scheme, reduceMotion } = useTokens();
  const map = useRef<MapView>(null);
  useImperativeHandle(ref, () => ({
    moveTo: (region) => map.current?.animateToRegion(region, reduceMotion ? 0 : 350),
  }));

  if (!MAP_READY) return <MapPlaceholder title="지도는 준비하고 있어요" count={markers.length} />;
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
        // 개수나 화면 모드가 바뀌면 새로 그린다
        <CountMarker key={`${m.key}:${m.count}:${scheme}`} marker={m} onPress={onPressMarker} />
      ))}
    </MapView>
  );
});

/** 원이 지도 그림으로 굳기 전에 숫자까지 그려질 시간 */
const DRAW_MS = 600;

/**
 * 지도는 마커를 그림으로 찍어 쓴다. 처음부터 tracksViewChanges를 끄면 숫자가 그려지기 전에 찍혀 빈 원이 된다 (Android).
 * 그래서 처음 잠깐만 다시 찍게 두고, 그 뒤에는 꺼서 지도를 움직일 때 버벅이지 않게 한다.
 */
function CountMarker({ marker: m, onPress }: { marker: MapMarker; onPress(key: string): void }) {
  const [drawing, setDrawing] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setDrawing(false), DRAW_MS);
    return () => clearTimeout(t);
  }, []);
  return (
    <Marker
      coordinate={{ latitude: m.lat, longitude: m.lng }}
      anchor={{ x: 0.5, y: 0.5 }}
      tracksViewChanges={drawing}
      onPress={(e) => {
        e.stopPropagation();
        onPress(m.key);
      }}
      accessibilityLabel={m.label}>
      <Bubble count={m.count} approximate={m.approximate} />
    </Marker>
  );
}

function Bubble({ count, approximate }: { count: number; approximate: boolean }) {
  const { c } = useTokens();
  // 많이 묶일수록 큰 원. 너비를 고정해 두어야 지도가 잘린 그림을 찍지 않는다
  const side = count >= 30 ? size.markerLg : count >= 10 ? size.markerMd : size.marker;
  // 정확한 위치: 액센트로 채운 원. 시군구 자리: 점선 테두리 원 (위치가 대략이라는 뜻)
  return (
    <View
      collapsable={false}
      style={[
        styles.bubble,
        { width: side, height: side },
        approximate
          ? { backgroundColor: c.surfaceRaised, borderColor: c.accentText, borderStyle: 'dashed' }
          : { backgroundColor: c.accent, borderColor: c.surface },
      ]}>
      <AppText variant={count >= 10 ? 'headline' : 'footnote'} numeric style={{ color: approximate ? c.accentText : c.onAccent }} allowFontScaling={false}>
        {count > 999 ? '999+' : count}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  bubble: {
    borderRadius: radius.pill,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
