// 내 정보 탭: 프로필 요약·수정·삭제. 디자인 미리보기는 개발 중에만 여기서 연다
import { Stack } from 'expo-router';

import { useStackOptions } from '@/ui';

export default function MeLayout() {
  return (
    <Stack screenOptions={useStackOptions()}>
      <Stack.Screen name="index" options={{ title: '내 정보' }} />
      <Stack.Screen name="design" options={{ title: '디자인 미리보기' }} />
    </Stack>
  );
}
