// 추천 목록에서 길게 눌렀을 때 묻는 시트 ("관심 없어요"). iOS는 액션 시트, Android는 대화상자, 웹은 확인 창
import * as Haptics from 'expo-haptics';
import { ActionSheetIOS, Alert, Platform } from 'react-native';

export function askDismiss(title: string, onDismiss: () => void) {
  void Haptics.selectionAsync();
  const label = '관심 없어요';
  const hint = '추천에서 숨기고, 비슷한 공고는 덜 보여 드려요';
  if (Platform.OS === 'ios') {
    ActionSheetIOS.showActionSheetWithOptions(
      { title, message: hint, options: [label, '취소'], destructiveButtonIndex: 0, cancelButtonIndex: 1 },
      (i) => i === 0 && onDismiss(),
    );
  } else if (Platform.OS === 'web') {
    if (globalThis.confirm?.(`${label}\n${hint}`)) onDismiss();
  } else {
    Alert.alert(label, hint, [
      { text: '취소', style: 'cancel' },
      { text: label, style: 'destructive', onPress: onDismiss },
    ]);
  }
}
