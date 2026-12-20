// 추천 탭: "나에게 맞는 공고" (큰 제목)
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function HomeLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="index" options={{ title: '추천' }} />
    </Stack>
  );
}
