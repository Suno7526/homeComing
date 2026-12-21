// 화면 모드 (시스템·라이트·다크). 기기에만 저장한다.
// 네이티브는 Appearance.setColorScheme으로 앱 전체(내비게이션 바·탭 바·스위치)를 바꾸고, 토큰(useTokens)은 이 값을 먼저 본다 (웹 포함).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance, Platform } from 'react-native';

export type AppearanceMode = 'system' | 'light' | 'dark';

export const APPEARANCE_OPTIONS: readonly { value: AppearanceMode; label: string }[] = [
  { value: 'system', label: '기기 설정' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
];

const KEY = 'jibalim.appearance';
let mode: AppearanceMode = 'system';
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function apply(next: AppearanceMode) {
  mode = next;
  if (Platform.OS !== 'web') Appearance.setColorScheme(next === 'system' ? 'unspecified' : next);
  listeners.forEach((l) => l());
}

/** 앱 시작 때 한 번: 저장한 모드를 되살린다 */
export function loadAppearance(): Promise<void> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((v) => {
      if (v === 'light' || v === 'dark') apply(v);
    })
    .catch(() => undefined);
  return loading;
}

export async function setAppearance(next: AppearanceMode): Promise<void> {
  apply(next);
  await AsyncStorage.setItem(KEY, next);
}

export function useAppearanceMode(): AppearanceMode {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
    () => mode,
  );
}
