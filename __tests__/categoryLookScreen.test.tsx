import { Icon } from '@eeennsu/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { eq } from 'drizzle-orm';
import type { ReactElement } from 'react';
import { Dimensions } from 'react-native';

import { registerGlobalCss, setColorScheme } from '../jest/css';
import { db } from '../src/db';
import { setCategoryColor, setCategoryIcon } from '../src/db/lists';
import { categories } from '../src/db/schema';
import { CATEGORY_ICONS } from '../src/domain/categoryLook';
import { CategoriesScreen } from '../src/screens/CategoriesScreen';
import { CategoryLookSheet, iconColumns } from '../src/screens/CategoryLookSheet';
import { CATEGORY_ICON_COMPONENTS, ICON_NAMES } from '../src/ui/categoryIcons';

/**
 * 카테고리 색 · 아이콘 고르기(PRD 4.2, docs/DESIGN.md 4.4). 카테고리 설정의 줄(앵커 + 이름)을 누르면 시트가 열리고,
 * 고르면 바로 저장한다. 시드: 식비 주황(1) · 카페·간식 갈색(7) · 배달 노랑(3) · 교통 파랑(2) · 쇼핑 분홍(4) ·
 * 생활 하늘(6) · 주거·통신 보라(5)
 */
jest.mock('../src/db', () => {
  const { testDb } = jest.requireActual('../jest/db');
  return { db: testDb(), runMigrations: jest.fn(async () => undefined) };
});

// 쓰기 실패를 흉내 낼 수 있게 감싼다. 평소에는 실제 함수를 부른다
jest.mock('../src/db/lists', () => {
  const actual = jest.requireActual('../src/db/lists');
  return {
    ...actual,
    setCategoryColor: jest.fn(actual.setCategoryColor),
    setCategoryIcon: jest.fn(actual.setCategoryIcon),
  };
});

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() };
let mockRouteName = 'Categories';
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  useRoute: () => ({ name: mockRouteName }),
}));

const HIDDEN = { includeHiddenElements: true };
// global.css의 chart-2-subtle(주황 바탕)과 색 없는 앵커 바탕(surface-muted), 라이트
const ORANGE_BG = '#fce5dc';
const GRAY_BG = '#e5e7eb';

const DELIVERY = 3;
const sheet = (id: number) => (
  <CategoryLookSheet route={{ key: 'look', name: 'CategoryLook', params: { id } } as never} />
);

async function mount(ui: ReactElement) {
  await registerGlobalCss();
  setColorScheme('light');
  await render(ui);
}

/** 카테고리 설정 줄의 고르기 진입 안 앵커 */
const rowAnchor = (name: string) =>
  within(screen.getByRole('button', { name: `${name} 색과 아이콘 고르기` })).getByTestId(
    'category-anchor',
    HIDDEN,
  );
const paths = (node: unknown) => JSON.stringify(node).match(/"d":"[^"]+"/g) ?? [];

let seed: (typeof categories.$inferSelect)[];

beforeAll(async () => {
  await registerGlobalCss();
  seed = await db.select().from(categories);
});

// 앞 테스트가 바꾼 것을 그리기 전에 되돌린다(앞 화면은 RNTL이 이미 내렸다)
beforeEach(async () => {
  jest.clearAllMocks();
  mockRouteName = 'Categories';
  // 색은 고유 인덱스라 모두 비운 뒤 시드 값을 다시 넣는다
  await db.update(categories).set({ color: null });
  for (const row of seed) {
    await db
      .update(categories)
      .set({ name: row.name, color: row.color, icon: row.icon, hidden: row.hidden })
      .where(eq(categories.id, row.id));
  }
});

// 저장 실패 테스트가 잠재운 console.error를 되돌린다. restoreAllMocks는 Jest 29에서 위 jest.fn(실제 함수)까지 비워 쓰지 않는다
let silenced: ReturnType<typeof jest.spyOn> | undefined;
afterEach(() => {
  silenced?.mockRestore();
  silenced = undefined;
});

describe('색', () => {
  test('7색과 "색 없음"이 있고, 색마다 지금 주인이 보인다. 숨긴 주인은 "생활 · 숨김"이다', async () => {
    await db.update(categories).set({ hidden: true }).where(eq(categories.name, '생활'));
    await mount(sheet(DELIVERY));

    expect(await screen.findByRole('radio', { name: '주황, 식비가 쓰는 중' })).toBeOnTheScreen();
    for (const name of [
      '파랑, 교통이 쓰는 중',
      '분홍, 쇼핑이 쓰는 중',
      '보라, 주거·통신이 쓰는 중',
      '하늘, 숨긴 생활이 쓰는 중',
      '갈색, 카페·간식이 쓰는 중',
      '색 없음',
    ]) {
      expect(screen.getByRole('radio', { name })).toBeOnTheScreen();
    }
    expect(screen.getByRole('radio', { name: '노랑, 배달이 쓰는 중' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '주황, 식비가 쓰는 중' })).not.toBeChecked();
    expect(screen.getByText('주황')).toBeOnTheScreen();
    expect(screen.getByText('식비')).toBeOnTheScreen();
    expect(screen.getByText('생활 · 숨김')).toBeOnTheScreen();
    // 고르기 전에는 옮기기가 무엇인지 미리 말한다
    expect(
      within(screen.getByTestId('look-status')).getByText(
        '다른 카테고리가 쓰는 색을 고르면 그 색을 옮겨 오고, 그 카테고리는 색이 비어요',
      ),
    ).toBeOnTheScreen();
  });

  test('배달에서 식비의 주황을 고르면 배달 앵커가 주황, 식비는 회색이 되고 결과 한 줄이 live region에 나온다', async () => {
    await mount(
      <>
        <CategoriesScreen />
        {sheet(DELIVERY)}
      </>,
    );
    expect(rowAnchor('배달')).not.toHaveStyle({ backgroundColor: ORANGE_BG });

    await fireEvent.press(await screen.findByRole('radio', { name: '주황, 식비가 쓰는 중' }));

    const status = screen.getByTestId('look-status');
    expect(status.props.accessibilityLiveRegion).toBe('polite');
    // 큰 글자에서 가운뎃점이 줄 끝에 남지 않게 두 문장을 가운뎃점 없이 두 줄로 따로 그린다
    expect(await within(status).findByText('식비의 주황을 옮겨 왔어요')).toBeOnTheScreen();
    expect(within(status).getByText('식비는 이제 색이 없어요')).toBeOnTheScreen();
    expect(within(status).queryByText(/·/)).toBeNull();
    expect(rowAnchor('배달')).toHaveStyle({ backgroundColor: ORANGE_BG });
    expect(rowAnchor('식비')).toHaveStyle({ backgroundColor: GRAY_BG });
    expect(screen.getByRole('radio', { name: '주황, 배달이 쓰는 중' })).toBeChecked();
    // 배달이 두고 온 노랑은 비었다
    expect(screen.getByRole('radio', { name: '노랑, 비어 있음' })).toBeOnTheScreen();
  });

  test('저장하지 못하면 한 줄로 알리고 고르기 전 값이 그대로다', async () => {
    silenced = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(setCategoryColor).mockRejectedValueOnce(new Error('disk I/O error'));
    await mount(
      <>
        <CategoriesScreen />
        {sheet(DELIVERY)}
      </>,
    );

    await fireEvent.press(await screen.findByRole('radio', { name: '주황, 식비가 쓰는 중' }));

    expect(
      await within(screen.getByTestId('look-status')).findByText(
        '저장하지 못했어요. 다시 눌러 주세요',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: '노랑, 배달이 쓰는 중' })).toBeChecked();
    expect(screen.getByRole('radio', { name: '주황, 식비가 쓰는 중' })).not.toBeChecked();
    expect(rowAnchor('식비')).toHaveStyle({ backgroundColor: ORANGE_BG });
  });
});

describe('아이콘', () => {
  test('아이콘 26개와 "아이콘 없음"이 있고, 고르면 줄 앞 앵커가 바뀐다', async () => {
    await mount(<Icon svg={CATEGORY_ICON_COMPONENTS.bus} />);
    const bus = paths(screen.toJSON());
    await act(() => screen.unmount());
    await mount(
      <>
        <CategoriesScreen />
        {sheet(DELIVERY)}
      </>,
    );

    expect(await screen.findByRole('radio', { name: '아이콘 없음' })).toBeOnTheScreen();
    expect(CATEGORY_ICONS).toHaveLength(26);
    for (const icon of CATEGORY_ICONS) {
      expect(screen.getByRole('radio', { name: ICON_NAMES[icon] })).toBeOnTheScreen();
    }
    expect(screen.getByRole('radio', { name: ICON_NAMES.bike })).toBeChecked();
    expect(paths(rowAnchor('배달'))).not.toEqual(bus);

    await fireEvent.press(screen.getByRole('radio', { name: ICON_NAMES.bus }));

    expect(await screen.findByRole('radio', { name: ICON_NAMES.bus, checked: true })).toBeTruthy();
    expect(paths(rowAnchor('배달'))).toEqual(bus);
    const [row] = await db.select().from(categories).where(eq(categories.id, DELIVERY));
    expect(row.icon).toBe('bus');
  });

  test('"아이콘 없음"을 고르면 줄 앞에 무엇이 보일지 결과 줄이 말한다(태그 또는 이름 앞 이모지)', async () => {
    await mount(sheet(DELIVERY));
    await fireEvent.press(await screen.findByRole('radio', { name: '아이콘 없음' }));
    const status = screen.getByTestId('look-status');
    expect(await within(status).findByText('아이콘을 비웠어요')).toBeOnTheScreen();
    expect(within(status).getByText('줄 앞에는 태그가 보여요')).toBeOnTheScreen();
    // 다른 아이콘을 고르면 결과 줄은 안내로 돌아간다
    await fireEvent.press(screen.getByRole('radio', { name: ICON_NAMES.bus }));
    expect(await screen.findByText(/다른 카테고리가 쓰는 색을 고르면/)).toBeOnTheScreen();
    await act(() => screen.unmount());

    await db.update(categories).set({ name: '💰 개인 용돈' }).where(eq(categories.id, DELIVERY));
    await mount(sheet(DELIVERY));
    await fireEvent.press(await screen.findByRole('radio', { name: '아이콘 없음' }));
    expect(
      await within(screen.getByTestId('look-status')).findByText('줄 앞에는 💰가 보여요'),
    ).toBeOnTheScreen();
  });

  describe('큰 글자', () => {
    const jestWindow = Dimensions.get('window');
    afterEach(() => Dimensions.set({ window: jestWindow }));

    test('"없음" 칸이 잘리지 않게 글자 배율이 크면 열을 줄인다(393dp 100%는 7열)', () => {
      expect(iconColumns(393, 1)).toBe(7);
      expect(iconColumns(393, 1.3)).toBe(7);
      expect(iconColumns(360, 1)).toBe(7);
      expect(iconColumns(393, 2)).toBe(5);
      expect(iconColumns(360, 2)).toBe(4);
    });

    test('393dp 200%에서는 아이콘 격자가 5열이다', async () => {
      Dimensions.set({ window: { ...jestWindow, width: 393, fontScale: 2 } });
      await mount(sheet(DELIVERY));

      expect(await screen.findByRole('radio', { name: '아이콘 없음' })).toBeOnTheScreen();
      const rows = screen.getAllByTestId('icon-row');
      expect(rows).toHaveLength(Math.ceil((CATEGORY_ICONS.length + 1) / 5));
      expect(within(rows[0]).getAllByRole('radio')).toHaveLength(5);
    });
  });

  test('저장하지 못하면 한 줄로 알리고 고르기 전 아이콘이 그대로다', async () => {
    silenced = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(setCategoryIcon).mockRejectedValueOnce(new Error('disk I/O error'));
    await mount(
      <>
        <CategoriesScreen />
        {sheet(DELIVERY)}
      </>,
    );
    const before = paths(rowAnchor('배달'));

    await fireEvent.press(await screen.findByRole('radio', { name: ICON_NAMES.bus }));

    expect(
      await within(screen.getByTestId('look-status')).findByText(
        '저장하지 못했어요. 다시 눌러 주세요',
      ),
    ).toBeOnTheScreen();
    expect(screen.getByRole('radio', { name: ICON_NAMES.bike })).toBeChecked();
    expect(screen.getByRole('radio', { name: ICON_NAMES.bus })).not.toBeChecked();
    expect(paths(rowAnchor('배달'))).toEqual(before);
    const [row] = await db.select().from(categories).where(eq(categories.id, DELIVERY));
    expect(row.icon).toBe('bike');
  });
});

describe('수입 · 이유 태그', () => {
  test('수입 카테고리는 색 고르기 없이 아이콘만 고른다', async () => {
    const [salary] = await db.select().from(categories).where(eq(categories.name, '급여'));
    await mount(sheet(salary.id));

    // 안내문이 결과 줄(live region)의 기본 문장이다. 따로 두면 빈 결과 줄이 안내문과 "아이콘" 사이에 빈 띠를 남겼다
    expect(
      await within(screen.getByTestId('look-status')).findByText(
        '수입 카테고리는 색을 고르지 않아요. 차트에서는 순서대로 색이 붙어요',
      ),
    ).toBeOnTheScreen();
    expect(
      screen.getAllByText('수입 카테고리는 색을 고르지 않아요. 차트에서는 순서대로 색이 붙어요'),
    ).toHaveLength(1);
    expect(screen.queryByRole('radio', { name: '색 없음' })).toBeNull();
    expect(screen.getAllByRole('radio')).toHaveLength(CATEGORY_ICONS.length + 1);
    expect(screen.getByRole('radio', { name: ICON_NAMES.wallet })).toBeChecked();
  });

  test('카테고리 줄을 누르면 고르기 시트로 가고(숨긴 것도), 수입 줄은 아이콘만 고른다고 읽는다', async () => {
    await db.update(categories).set({ hidden: true }).where(eq(categories.name, '생활'));
    await mount(<CategoriesScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: '배달 색과 아이콘 고르기' }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('CategoryLook', { id: DELIVERY });
    // 버튼 이름이 줄 글("생활 · 숨김")을 덮으므로 숨김을 이름에 붙인다
    expect(screen.getByRole('button', { name: '생활 색과 아이콘 고르기, 숨김' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '수입' }));
    expect(await screen.findByRole('button', { name: '급여 아이콘 고르기' })).toBeOnTheScreen();
  });

  test('이유 태그 화면에는 고르기 진입이 없다', async () => {
    mockRouteName = 'ReasonTags';
    await mount(<CategoriesScreen />);

    expect(await screen.findByText(/연필을 누르면 이름을 바꿔요/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /고르기$/ })).toBeNull();
  });

  test('완료는 시트를 닫는다', async () => {
    await mount(sheet(DELIVERY));

    await fireEvent.press(await screen.findByRole('button', { name: '완료' }));
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });
});
