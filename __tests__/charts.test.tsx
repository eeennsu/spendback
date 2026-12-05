import { render, screen } from '@testing-library/react-native';

import { registerGlobalCss } from '../jest/css';
import {
  Donut,
  Swatch,
  amountWidth,
  labelWidth,
  percentWidth,
  stackChartRow,
} from '../src/ui/charts';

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

  test('이어진 작은 색 없는 조각의 % 글자가 서로 겹치지 않고 모두 그림 안에 든다', async () => {
    // 12시 방향 바로 왼쪽에 1~3%가 이어진다(10월 내역에서 "3%1%"로 겹쳤다). 1% 조각 일곱 개가 이어진 경우도 같다
    const tiny = Array.from({ length: 7 }, (_, i) => ({
      key: `t${i}`,
      label: `t${i}`,
      amount: i === 0 ? 4 : 3,
      color: null,
    }));
    // 회색 조각은 3%부터 글자가 붙어 모두 3% 이상으로 잡는다(합 92라 3은 3.3%)
    const slices = [{ key: 'big', label: '큰', amount: 70, color: 1 as const }, ...tiny];
    const percents = slices.map(slice => `${slice.amount}%`);
    await render(<Donut slices={slices} percents={percents} />);
    const { minX, minY, vbWidth, vbHeight } = find('donut').props;
    const boxes = tiny.map(slice => {
      const label = find(`label-${slice.key}`).props;
      const w = labelWidth(`${slice.amount}%`);
      // 글자 기준선이 가운데보다 4 아래다
      return { x: label.x[0], y: label.y[0] - 4, w };
    });
    for (const [i, a] of boxes.entries()) {
      expect(a.x - a.w / 2).toBeGreaterThanOrEqual(minX);
      expect(a.x + a.w / 2).toBeLessThanOrEqual(minX + vbWidth);
      expect(a.y - 8).toBeGreaterThanOrEqual(minY);
      expect(a.y + 8).toBeLessThanOrEqual(minY + vbHeight);
      for (const b of boxes.slice(i + 1)) {
        const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= 16;
        expect(apart).toBe(true);
      }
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

  test('색 없는 조각은 3%부터 %를 적고, 2% 밑과 색이 있는 3% 조각은 적지 않는다', async () => {
    await render(
      <Donut
        slices={[
          { key: 'big', label: '큰', amount: 88, color: 1 },
          { key: 'gray', label: '회색', amount: 3, color: null },
          { key: 'gray-small', label: '작은 회색', amount: 2, color: null },
          { key: 'tiny', label: '작은 색', amount: 3, color: 2 },
          { key: 'rest', label: '그 외 2개', amount: 4, color: null, rest: true },
        ]}
        percents={['88%', '3%', '2%', '3%', '4%']}
      />,
    );
    expect(has('label-big')).toBe(true);
    expect(has('label-gray')).toBe(true);
    // 2% 회색 조각들이 이어지면 글자끼리 뭉쳤다(2026-11-29 폰)
    expect(has('label-gray-small')).toBe(false);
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

describe('percentWidth', () => {
  test('글자 배율이 커질수록 % 열이 넓어져 줄마다 오른쪽 끝이 같다', () => {
    expect(percentWidth(1)).toBe('w-12');
    expect(percentWidth(1.29)).toBe('w-12');
    expect(percentWidth(1.3)).toBe('w-16');
    expect(percentWidth(1.69)).toBe('w-16');
    expect(percentWidth(1.7)).toBe('w-20');
    expect(percentWidth(2)).toBe('w-20');
  });

  // sm 13px, 숫자 3개와 %를 넉넉히 2.7em으로 잡은 "100%"의 폭이 열 폭(w-12 48 · w-16 64 · w-20 80)에 든다
  test.each([1, 1.15, 1.3, 1.5, 1.7, 2])('글자 %s배에서 "100%%"가 열에 든다', fontScale => {
    const column = { 'w-12': 48, 'w-16': 64, 'w-20': 80 }[percentWidth(fontScale)];
    expect(13 * 2.7 * fontScale).toBeLessThanOrEqual(column);
  });
});

describe('amountWidth', () => {
  const widths = {
    'min-w-24': 96,
    'min-w-32': 128,
    'min-w-40': 160,
    'min-w-48': 192,
    'min-w-64': 256,
    'min-w-80': 320,
    'min-w-96': 384,
  };

  test('글자 100%에서는 지금과 같은 min-w-24다', () => {
    expect(amountWidth(['95,250원', '300,000원', '1,200,000원'], 1)).toBe('min-w-24');
    expect(amountWidth(['0원'], 1)).toBe('min-w-24');
    expect(amountWidth([], 1)).toBe('min-w-24');
  });

  test('글자 200%에서는 가장 긴 금액이 드는 가장 작은 폭이다', () => {
    expect(amountWidth(['95,250원'], 2)).toBe('min-w-40');
    expect(amountWidth(['300,000원'], 2)).toBe('min-w-40');
    expect(amountWidth(['1,200,000원'], 2)).toBe('min-w-48');
  });

  test('한 표의 줄은 금액 자릿수가 달라도 같은 폭을 쓴다', () => {
    const table = ['1,200,000원', '95,250원', '300,000원', '0원'];
    for (const fontScale of [1, 1.3, 2]) {
      expect(new Set(table.map(() => amountWidth(table, fontScale))).size).toBe(1);
    }
  });

  // 숫자 0.6em, 쉼표 0.3em, "원" 1em로 넉넉히 잡은 md 15px(global.css 밀도) 폭이 고른 클래스에 든다
  test.each([1, 1.3, 1.7, 2])('글자 %s배에서 금액이 고른 폭에 든다', fontScale => {
    for (const text of ['95,250원', '300,000원', '1,200,000원']) {
      const em = [...text].reduce((n, c) => n + (c === '원' ? 1 : /[0-9]/.test(c) ? 0.6 : 0.3), 0);
      expect(em * 15 * fontScale).toBeLessThanOrEqual(widths[amountWidth([text], fontScale)]);
    }
  });
});

describe('stackChartRow', () => {
  const long = ['1,200,000원', '95,250원'];
  const short = ['300,000원', '95,250원'];

  // 줄 폭 = 화면 여백 28 + 카드 안쪽 40 + 테두리 2 + 견본 12 + 간격 33 = 115, 이름에 "주거·통신" 68px × 글자 배율을 남긴다
  test.each([
    [393, 1, long, false],
    [360, 1, long, false],
    [393, 1.15, long, false],
    [360, 1.15, long, true],
    [393, 1.3, short, false],
    [393, 1.3, long, true],
    [360, 1.3, short, true],
    [393, 2, short, true],
    [360, 2, long, true],
  ])('폭 %sdp · 글자 %s배 · %j면 두 단으로 쌓는가: %s', (width, fontScale, amounts, stacked) => {
    expect(stackChartRow(width, fontScale, amounts)).toBe(stacked);
  });
});
