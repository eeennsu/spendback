import { Icon } from '@eeennsu/native';
import { isHiddenFromAccessibility, render, screen } from '@testing-library/react-native';

import { registerGlobalCss, setColorScheme } from '../jest/css';
import { CATEGORY_COLORS, anchorLook } from '../src/domain/categoryLook';
import { COLOR_ANCHOR, CategoryAnchor } from '../src/ui/categoryAnchor';
import { CATEGORY_ICON_COMPONENTS } from '../src/ui/categoryIcons';

/**
 * 줄 앞 앵커(docs/DESIGN.md 2장, 4.2). 옅은 카테고리 색 바탕의 둥근 사각에 같은 색 아이콘, 색이 없으면 회색이다.
 * 앵커는 스크린 리더에서 숨긴다. 줄 이름이 카테고리를 읽는다
 */
const HIDDEN = { includeHiddenElements: true };
const SURFACE_MUTED = '#e5e7eb';

async function mount(ui: Parameters<typeof render>[0]) {
  await registerGlobalCss();
  setColorScheme('light');
  await render(ui);
}

const anchor = () => screen.getByTestId('category-anchor', HIDDEN);
/** lucide 아이콘의 경로들. 어떤 아이콘인지 견줄 때 쓴다 */
const paths = () => JSON.stringify(screen.toJSON()).match(/"d":"[^"]+"/g) ?? [];
const stroke = () => JSON.stringify(screen.toJSON()).match(/"stroke":"(#[0-9a-f]{6})"/)?.[1];

test('색 1 · utensils는 chart-2의 옅은 바탕 둥근 사각에 utensils 아이콘이다', async () => {
  await mount(<Icon svg={CATEGORY_ICON_COMPONENTS.utensils} />);
  const utensils = paths();
  await mount(<CategoryAnchor look={anchorLook({ name: '식비', color: 1, icon: 'utensils' })} />);

  expect(COLOR_ANCHOR[1].bg).toBe('bg-chart-2-subtle');
  // 크기 · 모서리는 DS 키(size-8 · rounded-md)다. 앱이 간격 8을 28로 줄였다(global.css 밀도)
  expect(anchor()).toHaveStyle({
    backgroundColor: '#fceae3',
    width: 28,
    height: 28,
    borderRadius: 12,
  });
  expect(paths()).toEqual(utensils);
  // DS Icon className의 앱 색이 tone(fg-muted)을 이긴다
  expect(stroke()).toBe('#d65f2f');
});

test('색이 없고 이름이 이모지로 시작하면 회색 바탕에 그 이모지다', async () => {
  await mount(
    <CategoryAnchor look={anchorLook({ name: '💰 개인 용돈', color: null, icon: null })} />,
  );

  expect(anchor()).toHaveStyle({ backgroundColor: SURFACE_MUTED });
  expect(screen.getByText('💰', HIDDEN)).toBeTruthy();
});

test('이름이 이모지뿐이면 tag 아이콘이다', async () => {
  await mount(<Icon svg={CATEGORY_ICON_COMPONENTS.tag} />);
  const tag = paths();
  await mount(<CategoryAnchor look={anchorLook({ name: '💰', color: null, icon: null })} />);

  expect(screen.queryByText('💰', HIDDEN)).toBeNull();
  expect(paths()).toEqual(tag);
});

test('앵커는 스크린 리더에서 숨긴다', async () => {
  await mount(<CategoryAnchor look={anchorLook({ name: '💰 개인 용돈', color: 2, icon: null })} />);

  expect(isHiddenFromAccessibility(anchor())).toBe(true);
  expect(screen.queryByText('💰')).toBeNull();
});

test('색 슬롯마다 글자 그대로의 바탕 · 아이콘 클래스가 있다', () => {
  for (const color of CATEGORY_COLORS) {
    expect(COLOR_ANCHOR[color].bg).toBe(`bg-chart-${color + 1}-subtle`);
    expect(COLOR_ANCHOR[color].fg).toBe(`text-chart-${color + 1}-ink!`);
  }
});
