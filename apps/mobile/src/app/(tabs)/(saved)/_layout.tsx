// 관심 탭 (M8): 관심·최근 본 공고, 비교, 일정 캘린더로 가는 입구 (큰 제목)
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function SavedLayout() {
  return (
    <Stack screenOptions={useStackOptions('surface')}>
      <Stack.Screen name="index" options={{ title: '관심' }} />
    </Stack>
  );
}
