// 관심 하트 (카드·상세 공통): 누르면 바로 바뀌고, 저장에 실패하면 되돌린 뒤 알린다.
import * as Haptics from 'expo-haptics';
import { Alert } from 'react-native';

import type { Like } from '@/ui';

import { toggleBookmark, useCollections } from './collections';

export function useLikes(): (noticeId: string) => Like {
  const { bookmarks } = useCollections();
  return (id) => ({
    on: bookmarks.includes(id),
    onToggle: () => {
      void Haptics.selectionAsync();
      toggleBookmark(id).catch(() => Alert.alert('저장하지 못했어요', '인터넷 연결을 확인하고 다시 시도해 주세요.'));
    },
  });
}
