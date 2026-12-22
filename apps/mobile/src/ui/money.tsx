// 금액 한 칸: 작은 이름 + 큰 숫자 + 작은 단위 (DESIGN.md 6절 "숫자를 먼저"). 범위면 "5,235~8,851만 원"
import { spacing, splitWonRange } from '@homecoming/shared';
import { StyleSheet, View } from 'react-native';

import { AppText } from './text';

export interface Price {
  label: string;
  min: number;
  max: number | null | undefined;
}

// 범위는 글자가 길어서 주인공 카드에서도 큰 숫자(numeral) 대신 title2로 그린다
export function Money({ label, min, max, big }: Price & { big: boolean }) {
  return <Stat label={label} {...splitWonRange(min, max)} big={big} />;
}

/** 작은 이름 + 큰 숫자 + 작은 단위. 금액과 면적이 같은 모양을 쓴다 */
export function Stat({ label, value, unit, big }: { label: string; value: string; unit: string; big: boolean }) {
  const large = big && !value.includes('~');
  return (
    <View style={styles.money}>
      <AppText variant="footnote" tone="textSecondary" numeric>
        {label}
      </AppText>
      <View style={styles.moneyRow}>
        <AppText variant={large ? 'numeral' : 'title2'} numeric>
          {value}
        </AppText>
        <AppText variant={large ? 'headline' : 'subhead'} tone="textSecondary">
          {unit}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  money: { gap: spacing.xs / 2 },
  moneyRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs / 2 },
});
