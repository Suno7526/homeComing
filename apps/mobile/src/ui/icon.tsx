// 앱의 모든 아이콘. iOS는 SF Symbols, Android·웹은 같은 뜻의 Material Symbols.
// SF 이름만 넘기면 Android에서는 아무것도 그려지지 않으므로, 화면은 SymbolView 대신 이것을 쓴다.
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ComponentProps, ReactNode } from 'react';
import { Platform, StyleSheet, View, type ColorValue } from 'react-native';

type MaterialName = NonNullable<Extract<SymbolViewProps['name'], object>['android']>;

const MATERIAL = {
  'arrow.up.arrow.down': 'swap_vert',
  'arrow.up.right': 'north_east',
  bell: 'notifications',
  'bell.fill': 'notifications_active',
  'bell.badge.fill': 'notifications_active',
  'bell.slash': 'notifications_off',
  calendar: 'calendar_month',
  checkmark: 'check',
  'checkmark.circle.fill': 'check_circle',
  'checkmark.square.fill': 'check_box',
  square: 'check_box_outline_blank',
  circle: 'radio_button_unchecked',
  'chevron.down': 'keyboard_arrow_down',
  'chevron.left': 'chevron_left',
  'chevron.right': 'chevron_right',
  'doc.text': 'description',
  gear: 'settings',
  heart: 'favorite',
  'heart.fill': 'favorite',
  magnifyingglass: 'search',
  map: 'map',
  moon: 'dark_mode',
  phone: 'call',
  photo: 'image',
  'questionmark.circle.fill': 'help',
  safari: 'explore',
  sparkles: 'auto_awesome',
  'square.and.arrow.up': 'share',
  'square.split.2x1': 'compare_arrows',
  'xmark.circle.fill': 'cancel',
} as const satisfies Record<string, MaterialName>;

export type IconName = keyof typeof MATERIAL;

export interface IconProps {
  name: IconName;
  size?: number;
  tintColor: ColorValue;
  /** iOS에서만 */
  weight?: Extract<ComponentProps<typeof SymbolView>['weight'], string>;
  fallback?: ReactNode;
}

export function Icon({ name, size = 24, tintColor, weight, fallback = null }: IconProps) {
  if (Platform.OS === 'ios') return <SymbolView name={name} size={size} tintColor={tintColor} weight={weight} fallback={fallback} />;
  // Material Symbols 글꼴에는 채운 하트가 없다 → 도형으로 그린다
  if (name === 'heart.fill') return <FilledHeart size={size} color={tintColor} />;
  return <SymbolView name={{ android: MATERIAL[name], web: MATERIAL[name] }} size={size} tintColor={tintColor} fallback={fallback} />;
}

/** 45도 돌린 정사각형 하나와 원 두 개 */
function FilledHeart({ size, color }: { size: number; color: ColorValue }) {
  const s = size * 0.46;
  const left = (size - s) / 2;
  const top = size * 0.36;
  const r = s / 2;
  // 정사각형 위쪽 두 변의 가운데가 원의 중심이다
  const shift = (s * Math.SQRT2) / 4;
  const cy = top + s / 2 - shift;
  const lobe = { width: s, height: s, borderRadius: r, backgroundColor: color, top: cy - r };
  return (
    <View style={{ width: size, height: size }}>
      <View style={[styles.part, { width: s, height: s, left, top, backgroundColor: color, transform: [{ rotate: '45deg' }] }]} />
      <View style={[styles.part, lobe, { left: size / 2 - shift - r }]} />
      <View style={[styles.part, lobe, { left: size / 2 + shift - r }]} />
    </View>
  );
}

const styles = StyleSheet.create({ part: { position: 'absolute' } });
