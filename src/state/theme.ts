import { Appearance } from 'react-native';

import type { Settings } from '../db/settings';

/**
 * 앱 테마를 RN 색 구성표에 건다. DS 다크 블록(@media prefers-color-scheme)과 useColorScheme이 따라간다
 * (DS 소비 규칙 "다크 방식"). Android는 AppCompat 야간 모드라 앱 테마(values-night)도 같이 바뀐다
 */
export function applyTheme(theme: Settings['theme'] = 'system') {
  Appearance.setColorScheme(theme === 'system' ? 'unspecified' : theme);
}
