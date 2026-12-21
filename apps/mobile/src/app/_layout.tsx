// 앱 뼈대: 글꼴을 불러오고 테마를 깐 뒤 탭으로 들어간다. 탭마다 자기 스택(큰 제목)을 가진다.
// 공고 상세는 어느 탭(추천·공고)에서 열어도 같은 화면이라 뿌리 스택에 두고, 온보딩은 전체 화면 모달로 띄운다.
// 알림(M7): 앱이 켜져 있을 때도 배너를 보이고, 알림을 누르면 공고 상세로 간다. 알림 시점·권한 안내는 시트로 띄운다.
// Pretendard를 불러올 때까지 스플래시를 유지한다. 불러오기에 실패하면 시스템 글꼴로 그린다.
import { fontFamily } from '@homecoming/shared';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, router, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { BackHandler, Platform, ToastAndroid } from 'react-native';

import { loadAppearance } from '@/data/appearance';
import { setupNotifications, useNotificationRouting } from '@/data/push';
import { setPretendardReady, useStackOptions, useTokens } from '@/ui';

SplashScreen.preventAutoHideAsync();
setupNotifications();
void loadAppearance();

const FONTS = {
  [fontFamily.regular]: require('../../assets/fonts/Pretendard-Regular.otf'),
  [fontFamily.medium]: require('../../assets/fonts/Pretendard-Medium.otf'),
  [fontFamily.semibold]: require('../../assets/fonts/Pretendard-SemiBold.otf'),
  [fontFamily.bold]: require('../../assets/fonts/Pretendard-Bold.otf'),
  [fontFamily.extrabold]: require('../../assets/fonts/Pretendard-ExtraBold.otf'),
};

/** Android: 더 돌아갈 화면이 없을 때 뒤로 가기를 한 번 더 눌러야 앱이 닫힌다 (이 시간 안에) */
const EXIT_WINDOW_MS = 2000;

function useBackToExit() {
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let last = 0;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      const now = Date.now();
      if (now - last < EXIT_WINDOW_MS) return false;
      last = now;
      ToastAndroid.show('한 번 더 누르면 앱이 닫혀요', ToastAndroid.SHORT);
      return true;
    });
    return () => sub.remove();
  }, []);
}

/** 알림 시점·권한 안내 시트: 내용 높이만큼, 손잡이 표시 (iOS 네이티브 시트) */
const SHEET = {
  presentation: 'formSheet',
  sheetAllowedDetents: 'fitToContents',
  sheetGrabberVisible: true,
} as const;

export default function RootLayout() {
  const [loaded, error] = useFonts(FONTS);
  const done = loaded || !!error;

  useEffect(() => {
    if (done) SplashScreen.hideAsync();
  }, [done]);

  if (!done) return null;
  setPretendardReady(loaded);
  return <Root />;
}

function Root() {
  const { scheme, c } = useTokens();
  const stack = useStackOptions();
  useNotificationRouting();
  useBackToExit();
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: c.accentText, background: c.bg, card: c.surface, text: c.text, border: c.separator },
  };
  return (
    <ThemeProvider value={theme}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="notice/[id]" options={{ ...stack, headerShown: true, title: '', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="onboarding" options={{ presentation: 'fullScreenModal', gestureEnabled: false }} />
        <Stack.Screen name="compare" options={{ ...stack, headerShown: true, title: '공고 비교', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="calendar" options={{ ...stack, headerShown: true, title: '일정', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="map" options={{ ...stack, headerShown: true, title: '지도', headerLargeTitleEnabled: false, headerTransparent: false }} />
        <Stack.Screen name="privacy" options={{ ...stack, headerShown: true, title: '개인정보 처리방침', headerLargeTitleEnabled: false }} />
        <Stack.Screen name="alerts" options={SHEET} />
        <Stack.Screen name="push-primer" options={SHEET} />
      </Stack>
    </ThemeProvider>
  );
}
