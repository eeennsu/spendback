import { Icon, cn } from '@eeennsu/native';
import { Text as RNText, View } from 'react-native-css/components';

import type { AnchorLook, CategoryColor } from '../domain/categoryLook';
import { CATEGORY_ICON_COMPONENTS } from './categoryIcons';

/**
 * 줄 앞 앵커의 틀(docs/DESIGN.md 4.2, 4.4). DS 간격 8(앱 밀도에서 28)의 둥근 사각이고 모서리는 DS md(12)다.
 * DS Icon의 soft는 원이라 쓰지 않는다. 홈 할 일 줄(고정비, 이유·만족도)도 같은 틀을 쓴다
 */
export const ANCHOR_SHAPE = 'size-8 items-center justify-center rounded-md';

/**
 * 색 슬롯 → 앵커 바탕 · 아이콘 클래스. Tailwind가 동적 문자열을 만들지 못해 글자 그대로 적는다(charts.tsx COLOR_STROKE와 같다).
 * 아이콘 클래스의 `!`(important)는 DS Icon이 tone 클래스(text-fg-*)와 함께 병합해 앱 색이 지기 때문이다(DS README
 * "앱이 더하는 색 토큰", docs/ds-feedback.md)
 */
export const COLOR_ANCHOR: Record<CategoryColor, { bg: string; fg: string }> = {
  1: { bg: 'bg-chart-2-subtle', fg: 'text-chart-2-ink!' },
  2: { bg: 'bg-chart-3-subtle', fg: 'text-chart-3-ink!' },
  3: { bg: 'bg-chart-4-subtle', fg: 'text-chart-4-ink!' },
  4: { bg: 'bg-chart-5-subtle', fg: 'text-chart-5-ink!' },
  5: { bg: 'bg-chart-6-subtle', fg: 'text-chart-6-ink!' },
  6: { bg: 'bg-chart-7-subtle', fg: 'text-chart-7-ink!' },
  7: { bg: 'bg-chart-8-subtle', fg: 'text-chart-8-ink!' },
};

/**
 * 카테고리 줄 앞 앵커. 옅은 카테고리 색 바탕에 같은 색 아이콘이고, 색이 없으면 surface-muted(다크는 surface-hover) 바탕에
 * fg-muted 아이콘이다.
 * 이모지 앵커는 같은 바탕 위 이모지다. 줄 이름이 카테고리를 읽으므로 스크린 리더에서 숨긴다
 */
export function CategoryAnchor({ look }: { look: AnchorLook }) {
  const color = look.color === null ? undefined : COLOR_ANCHOR[look.color];
  return (
    <View
      testID='category-anchor'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
      // 다크의 surface-muted는 카드와 1.13이라 모양이 묻힌다. 한 단 밝은 DS surface-hover를 쓴다(docs/DESIGN.md 2장)
      className={cn(ANCHOR_SHAPE, color?.bg ?? 'bg-surface-muted dark:bg-surface-hover')}
    >
      {'icon' in look.glyph ? (
        <Icon svg={CATEGORY_ICON_COMPONENTS[look.glyph.icon]} tone='muted' className={color?.fg} />
      ) : (
        // 이모지는 아이콘(JS 숫자 20)과 같은 그림이라 글자 크기 설정을 따라 칸 밖으로 커지지 않게 한다. DS Text는 이 통로가 없다
        <RNText allowFontScaling={false} className='text-lg'>
          {look.glyph.emoji}
        </RNText>
      )}
    </View>
  );
}
