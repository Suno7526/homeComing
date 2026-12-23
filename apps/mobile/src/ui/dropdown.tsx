// 드롭다운: 누르면 버튼 바로 아래에 고르는 상자가 열린다 (목록 필터·정렬).
// 하나 고르기는 고르면 바로 닫히고, 여러 개 고르기는 고른 만큼 바로 반영하면서 "완료"나 바깥을 누를 때까지 열려 있다.
// 모션: 가끔 여는 상자라 누른 버튼 쪽에서 0.95 → 1로 짧게(180ms ease-out). 닫힘은 바로. 동작 줄이기면 페이드만.
import { duration, layout, radius, size, spacing } from '@homecoming/shared';
import * as Haptics from 'expo-haptics';
import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { type CSSAnimationKeyframes } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from './button';
import { Icon, type IconName } from './icon';
import { PressableScale } from './pressable-scale';
import { AppText } from './text';
import { cardShadow, cssEase, useTokens } from './tokens';

export interface DropdownOption<K extends string> {
  key: K;
  label: string;
}

export interface DropdownProps<K extends string> {
  /** 무엇을 고르는지 ("지역"). 고른 것이 없을 때 버튼에 보인다 */
  name: string;
  options: readonly DropdownOption<K>[];
  selected: readonly K[];
  onChange: (keys: K[]) => void;
  multiple?: boolean;
  /** 하나 고르기에서 "전체"를 둔다 (정렬처럼 꼭 하나여야 하면 끈다) */
  clearable?: boolean;
  /** 상자 아래 작은 안내 */
  note?: string;
  icon?: IconName;
  /** 테두리 없는 글자 버튼 (정렬) */
  plain?: boolean;
  /** 고르기 전에도 늘 파란 버튼 (지도 위에서 까맣게 보이지 않게) */
  accent?: boolean;
}

// 모달 안에서는 entering(레이아웃 애니메이션)이 시작되지 않아 상자가 숨은 채 남는 일이 있다 → CSS 키프레임
const grow: CSSAnimationKeyframes = { from: { opacity: 0, transform: [{ scale: 0.95 }] }, to: { opacity: 1, transform: [{ scale: 1 }] } };
const fade: CSSAnimationKeyframes = { from: { opacity: 0 }, to: { opacity: 1 } };

export function Dropdown<K extends string>({ name, options, selected, onChange, multiple = false, clearable = true, note, icon, plain = false, accent = false }: DropdownProps<K>) {
  const { c, scheme, reduceMotion } = useTokens();
  const win = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const anchor = useRef<ComponentRef<typeof View>>(null);
  const [at, setAt] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const chosen = options.filter((o) => selected.includes(o.key));
  const value = chosen.length === 0 ? name : chosen.length === 1 ? chosen[0].label : `${chosen[0].label} 외 ${chosen.length - 1}`;
  const active = clearable && chosen.length > 0;
  const filled = active || accent;
  const [fill, on] = accent ? (['accent', 'onAccent'] as const) : (['ink', 'onInk'] as const);

  const open = () => anchor.current?.measureInWindow((x, y, w, h) => setAt({ x, y, w, h }));
  const close = () => setAt(null);
  const pick = (key: K | null) => {
    void Haptics.selectionAsync();
    if (key === null) onChange([]);
    else if (multiple) onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
    else onChange([key]);
    if (!multiple) close();
  };

  const left = at ? Math.max(layout.screenPadding, Math.min(at.x, win.width - size.menu - layout.screenPadding)) : 0;
  const top = at ? at.y + at.h + spacing.sm : 0;
  const maxHeight = Math.min(size.menuMax, win.height - top - insets.bottom - spacing.lg);

  return (
    <View ref={anchor} collapsable={false}>
      <PressableScale
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={active || !clearable ? `${name}, ${chosen.map((o) => o.label).join(', ')}` : name}
        accessibilityHint="고르는 상자를 열어요"
        accessibilityState={{ expanded: at !== null }}
        hitSlop={(layout.minTouch - size.chip) / 2}
        style={[styles.trigger, plain && styles.plain, filled ? { backgroundColor: c[fill], borderColor: c[fill] } : plain ? { backgroundColor: c.surface, borderColor: c.surface } : { backgroundColor: c.surface, borderColor: c.separator }]}>
        {icon ? <Icon name={icon} size={spacing.lg} tintColor={c.textSecondary} /> : null}
        <AppText variant="chip" tone={filled ? on : plain ? 'textSecondary' : 'text'} numberOfLines={1}>
          {value}
        </AppText>
        <Icon name="chevron.down" size={spacing.lg} tintColor={filled ? c[on] : c.textSecondary} weight="semibold" />
      </PressableScale>

      <Modal visible={at !== null} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityRole="button" accessibilityLabel="닫기" />
        <Animated.View
          accessibilityViewIsModal
          style={[
            styles.menu,
            { animationName: reduceMotion ? fade : grow, animationDuration: duration.small, animationTimingFunction: cssEase.out },
            { left, top, maxHeight, backgroundColor: c.surfaceRaised, borderColor: c.separator, boxShadow: cardShadow(scheme) },
          ]}>
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} bounces={false}>
            {clearable ? <Row label="전체" on={chosen.length === 0} onPress={() => pick(null)} /> : null}
            {options.map((o) => (
              <Row key={o.key} label={o.label} on={selected.includes(o.key)} multiple={multiple} onPress={() => pick(o.key)} />
            ))}
          </ScrollView>
          {note ? (
            <AppText variant="footnote" tone="textSecondary" style={styles.note}>
              {note}
            </AppText>
          ) : null}
          {multiple ? (
            <View style={[styles.done, { borderColor: c.separator }]}>
              <Button variant="plain" compact label="완료" onPress={close} />
            </View>
          ) : null}
        </Animated.View>
      </Modal>
    </View>
  );
}

function Row({ label, on, multiple = false, onPress }: { label: string; on: boolean; multiple?: boolean; onPress: () => void }) {
  const { c } = useTokens();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      style={[styles.row, on && { backgroundColor: c.accentSoft }]}>
      <AppText variant="callout" tone={on ? 'accentText' : 'text'} style={styles.rowLabel}>
        {label}
      </AppText>
      {on ? <Icon name="checkmark" size={spacing.xl} tintColor={c.accentText} weight="semibold" /> : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: size.chip,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    borderRadius: radius.pill,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  plain: { paddingLeft: 0, paddingRight: 0 },
  menu: {
    position: 'absolute',
    width: size.menu,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    transformOrigin: 'top',
  },
  list: { flexShrink: 1 },
  listContent: { padding: spacing.sm, gap: spacing.xs / 2 },
  row: {
    minHeight: layout.minTouch,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
  rowLabel: { flex: 1 },
  note: { paddingHorizontal: spacing.xl, paddingBottom: spacing.md },
  done: { alignItems: 'flex-end', paddingHorizontal: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
