// 공고 탭: 전체 목록. 상세는 뿌리 스택의 notice/[id]
import { router, Stack } from 'expo-router';

import { HeaderButton, useStackOptions } from '@/ui';

export default function NoticesLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen
        name="index"
        options={{
          title: '공고',
          headerRight: () => <HeaderButton icon="map" label="지도로 보기" fallback="지도" onPress={() => router.push('/map')} />,
        }}
      />
    </Stack>
  );
}
