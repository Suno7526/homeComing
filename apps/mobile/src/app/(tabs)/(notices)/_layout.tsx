// 찾기 탭: 검색창이 머리 역할을 하므로 네이티브 헤더를 쓰지 않는다. 상세는 뿌리 스택의 notice/[id]
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function NoticesLayout() {
  return (
    <Stack screenOptions={{ ...useStackOptions('surface'), headerShown: false }}>
      <Stack.Screen name="index" options={{ title: '찾기' }} />
    </Stack>
  );
}
