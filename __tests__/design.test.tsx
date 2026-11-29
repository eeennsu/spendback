import { Box, Chip, Icon, Text } from '@eeennsu/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { registerGlobalCss, setColorScheme } from '../jest/css';
import { CATEGORY_COLORS } from '../src/domain/categoryLook';
import { Meter } from '../src/ui/Meter';
import { CategoryAnchor } from '../src/ui/categoryAnchor';

/**
 * DS base 색과 앱 컴포넌트(docs/DESIGN.md 2·5장). 화면은 screens.test.tsx가 본다.
 * 기대값은 DS 0.4.0 base 값이다. 단 brand는 global.css의 시안 A 재선언 값이다.
 */
const BRAND = '#107460';
const DANGER = '#e7000b';
const SURFACE_MUTED = '#e5e7eb';

async function mount(ui: ReactElement, scheme: 'light' | 'dark' = 'light') {
  await registerGlobalCss();
  setColorScheme(scheme);
  await render(ui);
}

function rootStyle() {
  const tree = screen.toJSON();
  if (!tree || Array.isArray(tree)) throw new Error('루트가 하나가 아니다');
  return (tree.props as { style?: Record<string, unknown> }).style ?? {};
}

describe('DS base 색', () => {
  test('brand는 라이트에서 시안 A 청록이다', async () => {
    await mount(<Box className='bg-brand'>{null}</Box>);
    expect(rootStyle()).toMatchObject({ backgroundColor: BRAND });
  });

  test('brand는 다크에서도 같은 청록이다', async () => {
    await mount(<Box className='bg-brand'>{null}</Box>, 'dark');
    expect(rootStyle()).toMatchObject({ backgroundColor: BRAND });
  });

  test('차트 색은 다크에서 다크 값이다(앱 색 토큰은 @theme inline, DS README "앱이 더하는 색 토큰")', async () => {
    await mount(<Box className='bg-chart-2'>{null}</Box>, 'dark');
    expect(rootStyle()).toMatchObject({ backgroundColor: '#d95926' });
  });

  test('danger는 DS base 빨강이다', async () => {
    await mount(<Box className='bg-danger'>{null}</Box>);
    expect(rootStyle()).toMatchObject({ backgroundColor: DANGER });
  });
});

describe('글자', () => {
  // 크기는 global.css가 한 단 줄인 값이다(DS 2xl 28 → 26)
  test('DS Text가 Pretendard와 DS 글자 스텝으로 풀린다(DS 0.4.0 native 래퍼)', async () => {
    await mount(<Text size='2xl'>411,600원</Text>);
    expect(screen.getByText('411,600원')).toHaveStyle({
      fontFamily: 'Pretendard',
      fontSize: 26,
      fontWeight: 700,
    });
  });
});

describe('숫자', () => {
  test('tabular-nums가 RN fontVariant로 풀린다(DS native 래퍼의 RN 선언)', async () => {
    await mount(<Text className='tabular-nums'>411,600원</Text>);
    // 문자열로 나오고 RN이 네이티브로 넘길 때 배열로 나눈다(StyleSheet/processFontVariant)
    expect(screen.getByText('411,600원')).toHaveStyle({ fontVariant: 'tabular-nums' });
  });
});

describe('Chip', () => {
  test('고른 칩은 brand 표면이고 선택 상태를 알린다', async () => {
    await mount(<Chip label='식비' selected />);

    const chip = screen.getByRole('button', { name: '식비' });
    expect(chip).toHaveStyle({ backgroundColor: BRAND });
    expect(chip.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText('식비')).toHaveStyle({ color: '#fff' });
  });

  test('누르는 동안 투명도가 내려가고 배경은 그대로다', async () => {
    await mount(<Chip label='식비' selected className='bg-danger' />);

    const chip = screen.getByRole('button', { name: '식비' });
    await fireEvent(chip, 'pressIn');
    expect(screen.getByRole('button', { name: '식비' })).toHaveStyle({
      backgroundColor: DANGER,
      opacity: 0.8,
    });
  });

  test('누름 영역은 세로 hitSlop 5와 최소 폭 48이다', async () => {
    await mount(<Chip label='예' />);

    const chip = screen.getByRole('button', { name: '예' });
    expect(chip.props.hitSlop).toEqual({ top: 5, bottom: 5 });
    expect(chip).toHaveStyle({ minWidth: 48 });
  });

  test('다크에서도 고른 칩의 글자는 흰색이다', async () => {
    await mount(<Chip label='식비' selected />, 'dark');

    expect(screen.getByRole('button', { name: '식비' })).toHaveStyle({
      backgroundColor: BRAND,
    });
    expect(screen.getByText('식비')).toHaveStyle({ color: '#fff' });
  });

  test('고르지 않은 칩은 테두리 대신 surface-muted 채움이다', async () => {
    await mount(<Chip label='배달' />);
    expect(screen.getByRole('button', { name: '배달' })).toHaveStyle({
      backgroundColor: SURFACE_MUTED,
    });
  });
});

describe('Meter', () => {
  test('사용률을 막대 길이와 스크린 리더 값으로 함께 알린다', async () => {
    await mount(<Meter label='9월 예산 사용률' valueText='예산의 66% 사용' ratio={0.66} />);

    const meter = screen.getByRole('progressbar', { name: '9월 예산 사용률' });
    expect(meter.props.accessibilityValue).toEqual({ text: '예산의 66% 사용' });
  });

  test('예산을 넘으면 막대가 danger 색으로 꽉 찬다', async () => {
    await mount(<Meter label='배달' valueText='초과' ratio={1.18} />);

    const [fill] = screen.getByRole('progressbar').children;
    if (typeof fill === 'string') throw new Error('막대가 없다');
    expect(fill).toHaveStyle({ width: '100%', backgroundColor: DANGER });
  });

  test('다크의 막대는 트랙과 3:1이 넘게 밝은 fg-brand로 찬다', async () => {
    await mount(<Meter label='예산' valueText='66%' ratio={0.66} />, 'dark');

    const [fill] = screen.getByRole('progressbar').children;
    if (typeof fill === 'string') throw new Error('막대가 없다');
    expect(fill).toHaveStyle({ backgroundColor: '#4cc3a5' });
  });
});

/** WCAG 2.1 상대 휘도 대비(DS tokens 대비 테스트와 같은 환산, docs/DESIGN.md 2장) */
function contrast(a: string, b: string) {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map(i => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe('카테고리 앵커 대비(비텍스트 3:1)', () => {
  /** 그려진 앵커의 바탕과 아이콘 선 색 */
  function anchorColors() {
    const anchor = screen.getByTestId('category-anchor', { includeHiddenElements: true });
    const bg = (anchor.props.style as { backgroundColor?: string } | undefined)?.backgroundColor;
    const stroke = JSON.stringify(screen.toJSON()).match(/"stroke":"(#[0-9a-f]{6})"/)?.[1];
    if (!bg || !stroke) throw new Error(`색을 읽지 못했다: ${bg} · ${stroke}`);
    return { bg, stroke };
  }

  test.each(
    CATEGORY_COLORS.flatMap(color =>
      (['light', 'dark'] as const).map(scheme => [color, scheme] as const),
    ),
  )('슬롯 %s의 아이콘은 옅은 바탕과 %s에서 3:1 이상이다', async (color, scheme) => {
    await mount(<CategoryAnchor look={{ color, glyph: { icon: 'tag' } }} />, scheme);
    const { bg, stroke } = anchorColors();
    expect(contrast(stroke, bg)).toBeGreaterThanOrEqual(3);
  });

  test.each(['light', 'dark'] as const)(
    '색 없는 앵커의 fg-muted 아이콘은 surface-muted 바탕과 %s에서 3:1 이상이다',
    async scheme => {
      await mount(<CategoryAnchor look={{ color: null, glyph: { icon: 'tag' } }} />, scheme);
      const { bg, stroke } = anchorColors();
      // 다크는 surface-muted가 카드와 1.13이라 한 단 밝은 DS surface-hover를 쓴다
      expect(bg).toBe(scheme === 'light' ? SURFACE_MUTED : '#3f3f46');
      expect(contrast(stroke, bg)).toBeGreaterThanOrEqual(3);
    },
  );

  // 바탕이 카드에 묻히면 둥근 사각 모양이 사라진다(평가 1회차: 라이트 노랑 1.11, 다크 회색 1.13)
  const SURFACE = { light: '#ffffff', dark: '#1a1e1d' };

  test.each(
    [...CATEGORY_COLORS, null].flatMap(color =>
      (['light', 'dark'] as const).map(scheme => [color, scheme] as const),
    ),
  )('슬롯 %s의 바탕은 %s 카드와 1.2:1 이상 떨어진다', async (color, scheme) => {
    await mount(<CategoryAnchor look={{ color, glyph: { icon: 'tag' } }} />, scheme);
    expect(contrast(anchorColors().bg, SURFACE[scheme])).toBeGreaterThanOrEqual(1.2);
  });

  test.each(['light', 'dark'] as const)(
    '밀린 고정비 앵커 바탕(warning-subtle)은 %s 카드와 1.2:1 이상이고 아이콘과 3:1 이상이다',
    async scheme => {
      await mount(<Icon name='calendar' tone='warning' variant='soft' />, scheme);
      const root = screen.toJSON();
      if (!root || Array.isArray(root)) throw new Error('루트가 하나가 아니다');
      const bg = (root.props.style as { backgroundColor?: string }).backgroundColor ?? '';
      const stroke = JSON.stringify(root).match(/"stroke":"(#[0-9a-f]{6})"/)?.[1] ?? '';
      expect(contrast(bg, SURFACE[scheme])).toBeGreaterThanOrEqual(1.2);
      expect(contrast(stroke, bg)).toBeGreaterThanOrEqual(3);
    },
  );

  test('다크의 옅은 바탕은 라이트와 다른 값이다(@theme inline이 다크 블록을 따라간다)', async () => {
    await mount(<CategoryAnchor look={{ color: 1, glyph: { icon: 'tag' } }} />, 'light');
    const light = anchorColors();
    await mount(<CategoryAnchor look={{ color: 1, glyph: { icon: 'tag' } }} />, 'dark');
    const dark = anchorColors();
    expect(dark.bg).not.toBe(light.bg);
    expect(dark.stroke).not.toBe(light.stroke);
  });
});
