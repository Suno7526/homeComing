// 공고 지도 (M8): 열린·예정 공고의 단지 위치를 묶음(클러스터)으로 보여 준다. 공고 탭 오른쪽 위에서 들어온다.
// 묶음을 누르면 그 묶음이 다 보이게 확대하고, 한 자리면 아래 패널에 공고 카드를 띄운다.
// 위치: 정확한 단지 좌표 / 같은 시군구 단지들의 평균 자리(패널에 "위치는 대략이에요") / 둘 다 없으면 "위치 미정" 수만 센다.
// 모션: 패널은 가끔 여는 것이라 짧은 등장(FadeInDown 240ms ease-out, 퇴장 180ms). 동작 줄이기면 페이드만. 지도 이동은 지도 자체 애니메이션.
import { clusterPoints, duration, ease, HOME_TYPES, homeCount, KOREA_REGION, layout, radius, regionFor, spacing, type HomeType, type MapRegion } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { chanceTags } from '@/data/chance';
import { fitProps, useFits } from '@/data/eligibility';
import { useLikes } from '@/data/likes';
import { useMapData, type MapSpot } from '@/data/map';
import { useProfile } from '@/data/profile';
import { AppText, Button, cardShadow, Dropdown, MapCanvas, NoticeCard, useTokens, type MapCanvasHandle, type MapMarker } from '@/ui';

const easeOut = Easing.bezier(...ease.out);

export default function MapScreen() {
  const { c, scheme, reduceMotion } = useTokens();
  const insets = useSafeAreaInsets();
  const [now] = useState(() => new Date());
  const [types, setTypes] = useState<HomeType[]>([]);
  const { state, retry } = useMapData(now, [], types);
  const likes = useLikes();
  const profileState = useProfile();
  const profile = profileState.status === 'ready' ? profileState.profile : null;
  const [region, setRegion] = useState<MapRegion>(KOREA_REGION);
  const [selected, setSelected] = useState<{ key: string; spots: MapSpot[] } | null>(null);
  const canvas = useRef<MapCanvasHandle>(null);

  const data = state.status === 'ready' ? state.data : null;
  const clusters = useMemo(() => (data ? clusterPoints(data.spots, region) : []), [data, region]);
  const markers: MapMarker[] = clusters.map((cl) => {
    const count = homeCount(cl.points);
    const approximate = cl.points.every((p) => p.approximate);
    const name = cl.points.length === 1 ? cl.points[0].label : null;
    return {
      key: cl.key,
      lat: cl.lat,
      lng: cl.lng,
      count,
      approximate,
      label: [name, `주택 ${count}곳`, approximate ? '대략적인 위치' : null].filter(Boolean).join(', '),
    };
  });

  const onPressMarker = (key: string) => {
    const cl = clusters.find((x) => x.key === key);
    if (!cl) return;
    void Haptics.selectionAsync();
    const target = regionFor(cl.points, 1.6);
    // 여러 자리가 묶였고 더 확대할 여지가 있으면 확대, 아니면 공고를 보여 준다
    if (cl.points.length > 1 && target && target.longitudeDelta < region.longitudeDelta * 0.6) {
      setSelected(null);
      canvas.current?.moveTo(target);
      return;
    }
    setSelected({ key, spots: cl.points });
  };

  const selectedIds = selected ? [...new Set(selected.spots.flatMap((s) => s.noticeIds))] : [];
  const selectedCards = selectedIds.map((id) => data?.notices.get(id)).filter((n) => n !== undefined);
  const fits = useFits(selectedCards, profile, now);
  const selectedTitle = selected
    ? selected.spots.length === 1
      ? selected.spots[0].approximate
        ? `${selected.spots[0].label ?? '이 지역'} 일대`
        : (selected.spots[0].label ?? '이 단지')
      : `이 근처 ${selected.spots.length}곳`
    : '';
  const selectedApprox = !!selected && selected.spots.every((s) => s.approximate);

  return (
    <View style={[styles.fill, { backgroundColor: c.bg }]}>
      <MapCanvas
        ref={canvas}
        initialRegion={KOREA_REGION}
        markers={markers}
        onRegionChange={setRegion}
        onPressMarker={onPressMarker}
        onPressMap={() => setSelected(null)}
      />

      {/* 위쪽 요약: 몇 개를 정확히·대략 놓았고 몇 개는 위치를 모르는지 */}
      <View style={styles.top} pointerEvents="box-none">
        <Dropdown
          name="주택 유형"
          multiple
          accent
          options={HOME_TYPES}
          selected={types}
          onChange={(next) => {
            setSelected(null);
            setTypes(next);
          }}
        />
        {state.status === 'loading' ? (
          <View style={[styles.pill, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }]}>
            <ActivityIndicator color={c.textSecondary} />
            <AppText variant="footnote" tone="textSecondary">
              공고 위치를 불러오는 중
            </AppText>
          </View>
        ) : state.status === 'error' ? (
          <View style={[styles.pill, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }]}>
            <AppText variant="footnote">지도를 불러오지 못했어요</AppText>
            <Button variant="plain" compact label="다시 시도" onPress={retry} />
          </View>
        ) : data ? (
          <Summary counts={data.counts} />
        ) : null}
      </View>

      {data && data.spots.length === 0 ? (
        <Animated.View entering={FadeIn.duration(duration.small)} style={[styles.empty, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }]}>
          <AppText variant="headline">{types.length ? '고른 유형의 공고가 없어요' : '단지 위치를 준비하고 있어요'}</AppText>
          <AppText variant="subhead" tone="textSecondary">
            {types.length ? '다른 유형을 골라 보세요.' : '공고 주소를 좌표로 바꾸는 중이에요. 그동안 공고 목록에서 지역으로 찾아 주세요.'}
          </AppText>
          <Button variant="secondary" compact label="공고 목록 보기" onPress={() => router.back()} />
        </Animated.View>
      ) : null}

      {selected ? (
        <Animated.View
          key={selected.key}
          entering={(reduceMotion ? FadeIn : FadeInDown).duration(duration.medium).easing(easeOut)}
          exiting={FadeOut.duration(duration.exit)}
          style={[styles.panel, { backgroundColor: c.surface, boxShadow: cardShadow(scheme), paddingBottom: insets.bottom + spacing.md }]}>
          <View style={styles.panelHead}>
            <View style={styles.panelTitle}>
              <AppText variant="headline" numberOfLines={2}>
                {selectedTitle}
              </AppText>
              <AppText variant="footnote" tone="textSecondary" numeric>
                {[`주택 ${homeCount(selected.spots)}곳`, `공고 ${selectedIds.length}개`, selectedApprox ? '위치는 대략이에요' : null].filter(Boolean).join(' · ')}
              </AppText>
            </View>
            <Button variant="plain" compact label="닫기" onPress={() => setSelected(null)} />
          </View>
          <ScrollView contentContainerStyle={styles.cards} showsVerticalScrollIndicator={false}>
            {selectedCards.map((n) => {
              const { match, tags } = fitProps(fits.get(n.id));
              return (
                <NoticeCard
                  key={n.id}
                  notice={n}
                  now={now}
                  match={match}
                  tags={[...tags, ...chanceTags(n, profile, now)]}
                  like={likes(n.id)}
                  onPress={() => router.push({ pathname: '/notice/[id]', params: { id: n.id } })}
                />
              );
            })}
          </ScrollView>
        </Animated.View>
      ) : null}
    </View>
  );
}

function Summary({ counts }: { counts: { exact: number; approximate: number; unplaced: number } }) {
  const { c, scheme } = useTokens();
  const parts = [
    counts.exact ? `단지 위치 ${counts.exact}` : null,
    counts.approximate ? `지역만 ${counts.approximate}` : null,
    counts.unplaced ? `위치 미정 ${counts.unplaced}` : null,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <View
      style={[styles.pill, { backgroundColor: c.surface, boxShadow: cardShadow(scheme) }]}
      accessible
      accessibilityLabel={`지도에 놓은 공고: ${parts.join(', ')}`}>
      <AppText variant="footnote" tone="textSecondary" numeric>
        {parts.join(' · ')}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { position: 'absolute', top: spacing.md, left: layout.screenPadding, right: layout.screenPadding, alignItems: 'center', gap: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: layout.minTouch,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
  },
  empty: {
    position: 'absolute',
    left: layout.screenPadding,
    right: layout.screenPadding,
    bottom: spacing['4xl'],
    padding: spacing.xl,
    gap: spacing.sm,
    borderRadius: radius.xl,
    alignItems: 'flex-start',
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '55%',
    paddingTop: spacing.lg,
    paddingHorizontal: layout.screenPadding,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    gap: spacing.md,
  },
  panelHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  panelTitle: { flex: 1, gap: spacing.xs },
  cards: { gap: spacing.xl, paddingBottom: spacing.sm },
});
