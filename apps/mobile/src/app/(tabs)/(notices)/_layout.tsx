// 공고 탭: 전체 목록. 상세는 뿌리 스택의 notice/[id]
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function NoticesLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="index" options={{ title: '공고' }} />
    </Stack>
  );
}
