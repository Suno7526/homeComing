// 앱 뼈대: 글꼴을 불러오고 테마를 깐 뒤 탭으로 들어간다. 탭마다 자기 스택(큰 제목)을 가진다.
// Pretendard를 불러올 때까지 스플래시를 유지한다. 불러오기에 실패하면 시스템 글꼴로 그린다.
import { fontFamily } from '@homecoming/shared';
import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';

import { setPretendardReady, useTokens } from '@/ui';

SplashScreen.preventAutoHideAsync();

const FONTS = {
  [fontFamily.regular]: require('../../assets/fonts/Pretendard-Regular.otf'),
  [fontFamily.medium]: require('../../assets/fonts/Pretendard-Medium.otf'),
  [fontFamily.semibold]: require('../../assets/fonts/Pretendard-SemiBold.otf'),
  [fontFamily.bold]: require('../../assets/fonts/Pretendard-Bold.otf'),
  [fontFamily.extrabold]: require('../../assets/fonts/Pretendard-ExtraBold.otf'),
};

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
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: c.accentText, background: c.bg, card: c.surface, text: c.text, border: c.separator },
  };
  return (
    <ThemeProvider value={theme}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
      </Stack>
    </ThemeProvider>
  );
}
