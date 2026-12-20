// 공고 탭: 목록 → 상세 (네이티브 푸시)
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function NoticesLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="index" options={{ title: '공고' }} />
      <Stack.Screen name="notice/[id]" options={{ title: '', headerLargeTitleEnabled: false }} />
    </Stack>
  );
}
