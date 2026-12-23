// 공고 그림: 주택 유형에 맞는 건물 그림. 실제 단지 사진이 아니라 장식이라 스크린리더에서는 뺀다.
// 같은 공고는 홈·찾기·상세에서 늘 같은 그림이 나온다 (noticeArt).
import { noticeArt, type ArtKind, type ArtTone } from '@homecoming/shared';
import { Image, type ImageSource } from 'expo-image';
import type { StyleProp, ImageStyle } from 'react-native';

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
