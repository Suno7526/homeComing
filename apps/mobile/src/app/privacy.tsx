// 개인정보 처리방침 (M10). 본문은 src/content/privacy.json 하나에서 읽는다 (웹 게시용 docs/privacy-policy.md도 같은 파일에서 만든다).
// 법률 문서라 꾸밈 없이 읽기 쉽게: 절 제목 + 문단, "- "로 시작하는 줄은 점 목록.
import { layout, size, spacing } from '@homecoming/shared';
import { ScrollView, StyleSheet, View } from 'react-native';

import privacy from '@/content/privacy.json';
import { AppText, useTokens } from '@/ui';

export default function Privacy() {
  const { c } = useTokens();
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content} style={{ backgroundColor: c.bg }}>
      <AppText variant="footnote" tone="textSecondary">{`시행일 ${privacy.effective}`}</AppText>
      <AppText variant="body">{privacy.intro}</AppText>
      {privacy.sections.map((s) => (
        <View key={s.title} style={styles.section}>
          <AppText variant="headline" accessibilityRole="header">
            {s.title}
          </AppText>
          {s.body.map((line) =>
            line.startsWith('- ') ? (
              <View key={line} style={styles.bullet}>
                <View style={[styles.dot, { backgroundColor: c.textTertiary }]} />
                <AppText variant="body" tone="textSecondary" style={styles.grow}>
                  {line.slice(2)}
                </AppText>
              </View>
            ) : (
              <AppText key={line} variant="body" tone="textSecondary">
                {line}
              </AppText>
            ),
          )}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.screenPadding, paddingTop: spacing.md, paddingBottom: spacing['4xl'], gap: spacing.lg },
  section: { gap: spacing.sm },
  bullet: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  // 본문 첫 줄 가운데에 맞춘 점
  dot: { width: size.dot, height: size.dot, borderRadius: size.dot / 2, marginTop: spacing.sm + size.dot / 2 },
  grow: { flex: 1 },
});
