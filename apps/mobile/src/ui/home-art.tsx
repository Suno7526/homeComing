// 공고 그림: 주택 유형에 맞는 건물 그림. 실제 단지 사진이 아니라 장식이라 스크린리더에서는 뺀다.
// 같은 공고는 홈·찾기·상세에서 늘 같은 그림이 나온다 (noticeArt).
import { noticeArt, radius, spacing, type ArtKind, type ArtTone } from '@homecoming/shared';
import { Image, type ImageSource } from 'expo-image';
import { StyleSheet, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from './text';
import { useTokens } from './tokens';

const ART: Record<ArtKind, Record<ArtTone, ImageSource>> = {
  twin: {
    day: require('../../assets/images/homes/twin-day.png'),
    dusk: require('../../assets/images/homes/twin-dusk.png'),
    lilac: require('../../assets/images/homes/twin-lilac.png'),
    mint: require('../../assets/images/homes/twin-mint.png'),
    pink: require('../../assets/images/homes/twin-pink.png'),
  },
  slab: {
    day: require('../../assets/images/homes/slab-day.png'),
    dusk: require('../../assets/images/homes/slab-dusk.png'),
    lilac: require('../../assets/images/homes/slab-lilac.png'),
    mint: require('../../assets/images/homes/slab-mint.png'),
    pink: require('../../assets/images/homes/slab-pink.png'),
  },
  tower: {
    day: require('../../assets/images/homes/tower-day.png'),
    dusk: require('../../assets/images/homes/tower-dusk.png'),
    lilac: require('../../assets/images/homes/tower-lilac.png'),
    mint: require('../../assets/images/homes/tower-mint.png'),
    pink: require('../../assets/images/homes/tower-pink.png'),
  },
  village: {
    day: require('../../assets/images/homes/village-day.png'),
    dusk: require('../../assets/images/homes/village-dusk.png'),
    lilac: require('../../assets/images/homes/village-lilac.png'),
    mint: require('../../assets/images/homes/village-mint.png'),
    pink: require('../../assets/images/homes/village-pink.png'),
  },
  court: {
    day: require('../../assets/images/homes/court-day.png'),
    dusk: require('../../assets/images/homes/court-dusk.png'),
    lilac: require('../../assets/images/homes/court-lilac.png'),
    mint: require('../../assets/images/homes/court-mint.png'),
    pink: require('../../assets/images/homes/court-pink.png'),
  },
};

export interface HomeArtProps {
  notice: { id?: string; title: string; houseType: string | null };
  style?: StyleProp<ImageStyle>;
}

export function HomeArt({ notice, style }: HomeArtProps) {
  const { kind, tone } = noticeArt(notice.id ?? notice.title, notice.houseType, notice.title);
  return <Image source={ART[kind][tone]} style={style} contentFit="cover" contentPosition="bottom" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

/** 카드용 그림: 왼쪽 아래에 주택 유형 배지. 유형은 카드의 접근성 이름이 읽어 준다 */
export function TypeArt({ notice, style }: { notice: HomeArtProps['notice'] & { typeLabel?: string | null }; style?: StyleProp<ViewStyle> }) {
  const { c } = useTokens();
  return (
    <View style={[style, styles.clip]}>
      <HomeArt notice={notice} style={StyleSheet.absoluteFill} />
      {notice.typeLabel ? (
        <View style={[styles.badge, { backgroundColor: c.surface }]}>
          {/* 그림 폭을 넘지 않게 배율을 제한한다 */}
          <AppText variant="caption" numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {notice.typeLabel}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
  badge: { position: 'absolute', left: spacing.xs, bottom: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.pill },
});
