// 디자인 미리보기 탭 (개발 중 확인용, 출시 전에 뺀다)
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function DesignLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="design" options={{ title: "디자인 미리보기" }} />
    </Stack>
  );
}
