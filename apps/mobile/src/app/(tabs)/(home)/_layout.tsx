// 홈 탭: 파란 머리 영역이 상태 표시줄까지 이어지므로 네이티브 헤더를 쓰지 않는다
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function HomeLayout() {
  return (
    <Stack screenOptions={{ ...useStackOptions(), headerShown: false }}>
      <Stack.Screen name="index" options={{ title: '홈' }} />
    </Stack>
  );
}
