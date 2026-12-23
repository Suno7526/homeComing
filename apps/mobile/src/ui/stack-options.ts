// 탭마다 쓰는 네이티브 스택 공통 옵션: 큰 제목 + iOS 반투명 블러 헤더 (DESIGN.md 2절). 화면 전환은 플랫폼 기본값.
import type { Stack } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform } from 'react-native';

import { textStyle, useTokens } from './tokens';

export type StackOptions = Extract<ComponentProps<typeof Stack>['screenOptions'], { headerShown?: boolean }>;

/** 목록이 바로 놓이는 화면은 surface(흰 바탕), 카드가 놓이는 화면은 bg */
export function useStackOptions(background: 'bg' | 'surface' = 'bg'): StackOptions {
  const { c } = useTokens();
  const ios = Platform.OS === 'ios';
  const headline = textStyle('headline');
  const largeTitle = textStyle('largeTitle');
  return {
    headerLargeTitleEnabled: true,
    headerTransparent: ios,
    headerBlurEffect: ios ? 'systemChromeMaterial' : undefined,
    headerShadowVisible: false,
    headerLargeTitleShadowVisible: false,
    headerStyle: ios ? undefined : { backgroundColor: c[background] },
    headerTintColor: c.accentText,
    headerBackButtonDisplayMode: 'minimal',
    headerTitleStyle: { fontFamily: headline.fontFamily, fontSize: headline.fontSize, color: c.text },
    headerLargeTitleStyle: { fontFamily: largeTitle.fontFamily, fontSize: largeTitle.fontSize, color: c.text },
    contentStyle: { backgroundColor: c[background] },
  };
}
