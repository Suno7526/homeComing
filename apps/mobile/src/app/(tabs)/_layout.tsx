// 아래 탭: 플랫폼 진짜 탭 바 (NativeTabs). 탭 전환은 애니메이션 없음 (하루 100회 이상, 탭은 위아래가 없는 동료)
import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useTokens } from '@/ui';

export default function TabsLayout() {
  const { c } = useTokens();
  return (
    <NativeTabs tintColor={c.accentText}>
      <NativeTabs.Trigger name="(notices)">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>공고</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(design)">
        <NativeTabs.Trigger.Icon sf={{ default: 'paintpalette', selected: 'paintpalette.fill' }} md="palette" />
        <NativeTabs.Trigger.Label>디자인</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
