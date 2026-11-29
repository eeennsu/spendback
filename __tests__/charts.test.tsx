import { render, screen } from '@testing-library/react-native';

import { registerGlobalCss } from '../jest/css';
import { Donut, Swatch } from '../src/ui/charts';

// 차트는 스크린 리더에서 숨겨 두어 숨긴 요소까지 찾는다
const HIDDEN = { includeHiddenElements: true };
const find = (testID: string) => screen.getByTestId(testID, HIDDEN);
const has = (testID: string) => screen.queryByTestId(testID, HIDDEN) !== null;

beforeAll(registerGlobalCss);

describe('Donut', () => {
  test('오른쪽 가장자리의 % 글자가 그림 밖으로 나가 잘리지 않는다', async () => {
    // 48% 조각의 중심이 거의 3시 방향이다(11월 내역에서 %가 잘렸다)
    await render(
      <Donut
        slices={[
          { key: 'a', label: 'a', amount: 48, color: 1 },
          { key: 'b', label: 'b', amount: 52, color: 2 },
        ]}
        percents={['48%', '52%']}
      />,
    );
    const { minX, vbWidth } = find('donut').props;
    for (const [key, text] of [
      ['a', '48%'],
      ['b', '52%'],
    ]) {
      const [x] = find(`label-${key}`).props.x;
      // 14px 글자에서 글자 하나를 0.75em으로 넉넉히 잡은 반쪽 폭
      const half = (text.length * 14 * 0.75) / 2;
      expect(x + half).toBeLessThanOrEqual(minX + vbWidth);
      expect(x - half).toBeGreaterThanOrEqual(minX);
    }
  });

  test('"그 외" 조각에만 빗금을 덮고, 카테고리 하나인 회색 조각은 민무늬다', async () => {
    await render(
      <Donut
        slices={[
          { key: 'pets', label: 'Pets', amount: 30, color: null },
          { key: 'rest', label: '그 외 3개', amount: 30, color: null, rest: true },
          { key: 'food', label: '식비', amount: 40, color: 1 },
        ]}
        percents={['30%', '30%', '40%']}
      />,
    );
    expect(has('hatch-rest')).toBe(true);
    expect(has('hatch-pets')).toBe(false);
    expect(has('hatch-food')).toBe(false);
  });

  test('색 없는 조각은 1~4%여도 %를 적고, 색이 있는 3% 조각은 적지 않는다', async () => {
    await render(
      <Donut
        slices={[
          { key: 'big', label: '큰', amount: 90, color: 1 },
          { key: 'gray', label: '회색', amount: 3, color: null },
          { key: 'tiny', label: '작은 색', amount: 3, color: 2 },
          { key: 'rest', label: '그 외 2개', amount: 4, color: null, rest: true },
        ]}
        percents={['90%', '3%', '3%', '4%']}
      />,
    );
    expect(has('label-big')).toBe(true);
    expect(has('label-gray')).toBe(true);
    expect(has('label-tiny')).toBe(false);
    // 묶음은 크기 규칙을 그대로 따른다
    expect(has('label-rest')).toBe(false);
  });
});

describe('Swatch', () => {
  test('"그 외" 견본에만 빗금이 있다', async () => {
    await render(
      <>
        <Swatch color={null} rest testID='swatch-rest' />
        <Swatch color={null} testID='swatch-gray' />
        <Swatch color={1} testID='swatch-food' />
      </>,
    );
    expect(has('swatch-rest-hatch')).toBe(true);
    expect(has('swatch-gray-hatch')).toBe(false);
    expect(has('swatch-food-hatch')).toBe(false);
  });
});
