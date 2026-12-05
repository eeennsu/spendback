import { usePreventRemove } from '@react-navigation/native';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { eq, inArray, ne } from 'drizzle-orm';
import { type ReactElement, type ReactNode, useState } from 'react';
import { Dimensions, Platform, StyleSheet } from 'react-native';

import { registerGlobalCss } from '../jest/css';
import { db } from '../src/db';
import { setBudget } from '../src/db/budgets';
import {
  addCategory,
  addFixedCost,
  addInstallment,
  renameCategory,
  setCategoryHidden,
  setCategoryIcon,
} from '../src/db/lists';
import { budgets, categories, fixedCosts, transactions } from '../src/db/schema';
import { type TransactionInput, addTransaction } from '../src/db/transactions';
import { BudgetScreen, stackBudgetRow } from '../src/screens/BudgetScreen';
import { CategoriesScreen } from '../src/screens/CategoriesScreen';
import { EntrySheet } from '../src/screens/EntrySheet';
import { FixedCostsScreen } from '../src/screens/FixedCostsScreen';
import { HistoryScreen } from '../src/screens/HistoryScreen';
import { HomeScreen } from '../src/screens/HomeScreen';
import { TaggingScreen } from '../src/screens/TaggingScreen';
import { mutate } from '../src/state/data';
import { useHistoryFilter } from '../src/state/ui';
import { keepWords } from '../src/ui/prose';

/**
 * 홈, 입력 시트, 내역(docs/DESIGN.md 4.2~4.4). 앱과 같은 drizzle 드라이버를 Node 내장 SQLite로 잇고(jest/db.ts),
 * 내비게이션은 이동 요청만 받는다. 오늘은 2026-09-24다
 */
jest.mock('../src/db', () => {
  const { testDb } = jest.requireActual('../jest/db');
  return { db: testDb(), runMigrations: jest.fn(async () => undefined) };
});

// 저장 실패를 흉내 낼 수 있게 감싼다. 평소에는 실제 함수를 부른다
jest.mock('../src/db/transactions', () => {
  const actual = jest.requireActual('../src/db/transactions');
  return { ...actual, addTransaction: jest.fn(actual.addTransaction) };
});

const mockNavigation = {
  navigate: jest.fn(),
  goBack: jest.fn(),
  setOptions: jest.fn(),
  dispatch: jest.fn(),
  addListener: jest.fn((_event: string, _listener: () => void) => () => undefined),
  isFocused: jest.fn(() => true),
};
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  useNavigation: () => mockNavigation,
  usePreventRemove: jest.fn(),
  // 탭을 다시 누르면 맨 위로 가는 훅. 내비게이터 밖이라 아무 일도 하지 않게 둔다
  useScrollToTop: jest.fn(),
  // 홈의 카드 알림 추천은 화면이 보일 때 돈다(src/screens/CardInboxSection.tsx). 내비게이터 밖이라 부르지 않는다
  useFocusEffect: jest.fn(),
  useRoute: () => ({ name: 'Categories' }),
}));

// global.css의 시안 A 브랜드 색(라이트)
const BRAND = '#107460';
const BRAND_HOVER = '#0c5e4e';
/** 글자 빨강은 채움 빨강과 다른 변수다 — 회색 canvas 위에서도 4.5:1(DS 스펙 R26 fg.danger) */
const FG_DANGER = '#c10007';
const FG_WARNING = '#973c00';

// 줄 앞 앵커는 스크린 리더에서 숨겨 두어 숨긴 요소까지 찾는다
const HIDDEN = { includeHiddenElements: true };
const ANCHOR = 'category-anchor';

const expense = (overrides: Partial<TransactionInput>): TransactionInput => ({
  type: 'expense',
  amount: 9500,
  date: '2026-09-24',
  categoryId: 1,
  reasonTagId: null,
  satisfaction: null,
  memo: null,
  paymentMethod: null,
  isFixed: false,
  fixedCostId: null,
  ...overrides,
});

// react-native-css/jest는 테스트마다 등록한 스타일을 비운다. 컴파일 결과는 캐시라 두 번째부터 빠르다
async function mount(ui: ReactElement) {
  await registerGlobalCss();
  await render(ui);
}

beforeAll(async () => {
  // 처음 한 번 Tailwind로 global.css를 컴파일한다. 첫 테스트의 findBy 시간 안에 끝나지 않을 수 있다
  await registerGlobalCss();
  jest.useFakeTimers({ now: new Date('2026-09-24T12:00:00'), advanceTimers: true });
});

afterAll(() => {
  jest.useRealTimers();
});

beforeEach(async () => {
  jest.clearAllMocks();
  await db.delete(transactions);
  await db.delete(fixedCosts);
  await db.delete(budgets);
});

/** 산 날(1회차)에 기록한 할부. 항목도 산 날에 만든 것으로 둔다 */
async function installment(name: string, date: string, months: number) {
  await addInstallment(db, expense({ amount: 100000, date, categoryId: 5, memo: name }), {
    months,
    name,
  });
  await db
    .update(fixedCosts)
    .set({ createdAt: Date.parse(`${date}T12:00:00`) })
    .where(eq(fixedCosts.name, name));
}

async function fixedItem() {
  await addFixedCost(db, {
    name: '휴대폰 요금',
    amount: 55000,
    categoryId: 7,
    dayOfMonth: 21,
    paymentMethod: 'card',
  });
  // 9월 1일에 등록했다. 등록 전 결제일은 체크리스트가 보지 않는다(PRD 4.4)
  await db.update(fixedCosts).set({ createdAt: Date.parse('2026-09-01T00:00:00') });
}

describe('홈', () => {
  test('최근 지출 줄은 내역과 같이 아이콘 없는 카테고리의 이모지를 앵커로 떼고 제목과 금액을 한 줄에 둔다', async () => {
    await renameCategory(db, 2, '💰 개인 용돈');
    await setCategoryIcon(db, 2, null);
    try {
      await addTransaction(db, expense({ memo: '햄버거', categoryId: 2 }));
      await mount(<HomeScreen />);

      const row = await screen.findByRole('button', { name: '햄버거, 개인 용돈 · 오늘, 9,500원' });
      expect(within(within(row).getByTestId(ANCHOR, HIDDEN)).getByText('💰', HIDDEN)).toBeTruthy();
      expect(within(row).getByText('개인 용돈 · 오늘')).toBeOnTheScreen();
    } finally {
      await renameCategory(db, 2, '카페·간식');
      await setCategoryIcon(db, 2, 'coffee');
    }
  });

  test('카테고리 예산과 최근 지출 줄 앞에 앵커가 있고, 할 일 줄 앞은 같은 둥근 사각이다', async () => {
    await setBudget(db, '2026-09', 1200000, [{ categoryId: 1, amount: 100000 }]);
    await fixedItem();
    await addTransaction(db, expense({ amount: 90000, memo: '점심 순대국' }));
    await mount(<HomeScreen />);

    const recent = await screen.findByRole('button', {
      name: '점심 순대국, 식비 · 오늘, 90,000원',
    });
    expect(within(recent).getByTestId(ANCHOR, HIDDEN)).toBeTruthy();
    // 카테고리 예산 한 줄 + 최근 지출 한 줄
    expect(screen.getAllByTestId(ANCHOR, HIDDEN)).toHaveLength(2);
    // 고정비 줄의 앵커는 원이 아니라 카테고리 앵커와 같은 둥근 사각이다
    const fixed = screen.getByRole('button', { name: /^휴대폰 요금 기록/ });
    expect(within(fixed).getByTestId('todo-anchor', HIDDEN)).toHaveStyle({
      width: 28,
      height: 28,
      borderRadius: 12,
    });
    // 예산 막대는 카테고리 색이 아니라 상태색이다(90%부터 warning)
    const [fill] = screen.getByRole('progressbar', { name: '식비 예산 사용률' }).children;
    if (typeof fill === 'string') throw new Error('막대가 없다');
    expect(fill).toHaveStyle({ backgroundColor: FG_WARNING });
  });

  test('남은 예산, 미기록 고정비, 초과한 카테고리, 최근 지출, 기록 버튼을 보여 준다', async () => {
    await setBudget(db, '2026-09', 1200000, [{ categoryId: 3, amount: 100000 }]);
    await fixedItem();
    await addTransaction(
      db,
      expense({ amount: 118000, categoryId: 3, memo: '야식 치킨', date: '2026-09-20' }),
    );
    await addTransaction(db, expense({ amount: 9500, memo: '점심 순대국' }));
    await mount(<HomeScreen />);

    expect(await screen.findByText('남은 예산')).toBeOnTheScreen();
    expect(screen.getByText('1,072,500원')).toBeOnTheScreen();
    expect(screen.getByText('남은 7일 · 하루 153,214원까지 쓸 수 있어요')).toBeOnTheScreen();
    expect(screen.getByRole('progressbar', { name: '이번 달 예산 사용률' })).toBeOnTheScreen();
    // 게이지 기준선의 뜻은 설명 줄 대신 선 옆 라벨이 말한다(24 ÷ 30)
    expect(screen.getByText('오늘 · 80% 지남')).toBeOnTheScreen();
    // 결제일(21일)이 지났는데 기록하지 않은 항목. 같은 이름의 버튼이 여럿이면 구분하지 못한다
    expect(screen.getByRole('button', { name: /^휴대폰 요금 기록/ })).toBeOnTheScreen();
    expect(screen.getByText('18,000원 초과')).toHaveStyle({ color: FG_DANGER });
    expect(screen.getByText('점심 순대국')).toBeOnTheScreen();
    expect(screen.getByText('식비 · 오늘')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '기록' })).toHaveStyle({ backgroundColor: BRAND });
  });

  test('고정비 줄을 누르면 그 항목으로 채운 입력 시트를 연다', async () => {
    await fixedItem();
    await mount(<HomeScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: /^휴대폰 요금 기록/ }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Entry', {
      fixedCostId: expect.any(Number),
    });
  });

  test('밀린 할부 줄은 "예상" 대신 회차를 쓴다', async () => {
    await installment('TV', '2026-08-10', 3);
    // 회차 거래를 미리 만들기 전(2026-12-05 전)에 만든 할부는 2회차부터 체크리스트로 기록한다
    await db.delete(transactions).where(ne(transactions.date, '2026-08-10'));
    await mount(<HomeScreen />);

    expect(
      await screen.findByRole('button', { name: 'TV 기록, 10일 결제 · 33,333원 · 할부 2/3회차' }),
    ).toBeOnTheScreen();
  });

  test('떠 있는 기록 버튼은 누르는 동안 투명해지지 않고 표면색이 진해진다', async () => {
    await mount(<HomeScreen />);

    // 투명도 눌림(DS 기본)은 아래 내용을 비치게 한다(docs/DESIGN.md 3.5)
    await fireEvent(await screen.findByRole('button', { name: '기록' }), 'pressIn');
    expect(screen.getByRole('button', { name: '기록' })).toHaveStyle({
      backgroundColor: BRAND_HOVER,
      opacity: 1,
    });
  });

  test('카테고리 예산의 금액 분수는 Android에서 "원"이 금액과 떨어져 줄을 바꾸지 않는다', async () => {
    // Android RN Text는 숫자와 한글 사이에서도 줄을 바꿔 큰 글자에서 "원"이 혼자 내려갔다(평가 1회차)
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await setBudget(db, '2026-09', 1200000, [{ categoryId: 3, amount: 120000 }]);
      await addTransaction(db, expense({ amount: 83600, categoryId: 3 }));
      await mount(<HomeScreen />);

      expect(await screen.findByText(keepWords('83,600 / 120,000원'))).toBeOnTheScreen();
    } finally {
      os.restore();
    }
  });

  test('카테고리 예산은 사용률을 큰 숫자로 쓰고, 90%부터 warning, 넘으면 danger다', async () => {
    await setBudget(db, '2026-09', 1200000, [
      { categoryId: 1, amount: 100000 },
      { categoryId: 3, amount: 100000 },
      { categoryId: 4, amount: 100000 },
    ]);
    await addTransaction(db, expense({ amount: 89000, categoryId: 1 }));
    await addTransaction(db, expense({ amount: 90000, categoryId: 3 }));
    await addTransaction(db, expense({ amount: 118000, categoryId: 4 }));
    await mount(<HomeScreen />);

    expect(await screen.findByText('89%')).not.toHaveStyle({ color: FG_WARNING });
    expect(screen.getByText('90%')).toHaveStyle({ color: FG_WARNING });
    expect(screen.getByText('118%')).toHaveStyle({ color: FG_DANGER });
  });

  test('총예산을 넘으면 금액을 초과액으로 바꾸고 danger로 쓴다', async () => {
    await setBudget(db, '2026-09', 100000, []);
    await addTransaction(db, expense({ amount: 118000 }));
    await mount(<HomeScreen />);

    expect(await screen.findByText('예산')).toBeOnTheScreen();
    expect(screen.getAllByText('18,000원 초과')[0]).toHaveStyle({ color: FG_DANGER });
    expect(screen.getByText('남은 7일 · 지금부터 쓰는 만큼 초과가 늘어요')).toBeOnTheScreen();
    expect(screen.queryByText(/하루 .*원까지/)).toBeNull();
  });

  test('이번 달 지출은 내역의 합계와 같이 고정비를 넣고, 누르면 조건 없는 이번 달 내역을 연다', async () => {
    await addTransaction(db, expense({ amount: 9500 }));
    await addTransaction(db, expense({ amount: 55000, isFixed: true, date: '2026-09-21' }));
    await addTransaction(db, expense({ type: 'income', categoryId: 12, amount: 3000000 }));
    await addTransaction(db, expense({ date: '2026-08-31' }));
    // 오늘(24일) 뒤로 미리 적은 지출은 합계에서 빼고 예정으로 쓰며, 최근 지출에도 넣지 않는다
    await addTransaction(
      db,
      expense({ amount: 70000, date: '2026-09-28', memo: '미리 적은 결제' }),
    );
    useHistoryFilter.getState().showMonth('2026-08', '2026-09-24');
    await mount(<HomeScreen />);

    await fireEvent.press(
      await screen.findByRole('button', {
        name: '이번 달 지출 64,500원, 변동비 9,500원, 고정비 55,000원, 수입 3,000,000원, 예정 70,000원. 내역 보기',
      }),
    );
    expect(screen.queryByText('미리 적은 결제')).toBeNull();
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Tabs', { screen: 'History' });
    expect(useHistoryFilter.getState().filter.month).toBeUndefined();
  });

  test('10월부터 이유·만족도가 빈 지출이 있으면 몰아 고르는 화면으로 가는 줄이 있다', async () => {
    jest.setSystemTime(new Date('2026-10-05T12:00:00'));
    await addTransaction(db, expense({ date: '2026-09-30' }));
    await mount(<HomeScreen />);
    expect(await screen.findByText('최근 지출')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: /^이유·만족도 고르기/ })).toBeNull();

    await act(() => mutate(d => addTransaction(d, expense({ date: '2026-10-02' }))));
    await fireEvent.press(
      await screen.findByRole('button', {
        name: '이유·만족도 고르기, 이유나 만족도가 빈 지출 1건',
      }),
    );
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Tagging');
    jest.setSystemTime(new Date('2026-09-24T12:00:00'));
  });

  test('이유·만족도 줄의 제목과 건수는 폭이 모자라면 줄을 바꿔 꺾쇠 자리를 넘지 않는다', async () => {
    // 글자 200%에서 "89건"의 "건"이 꺾쇠와 겹쳤다(평가 2회차)
    jest.setSystemTime(new Date('2026-10-05T12:00:00'));
    try {
      await addTransaction(db, expense({ date: '2026-10-02' }));
      await mount(<HomeScreen />);

      const count = await screen.findByText('1건');
      expect(count.parent).toHaveStyle({ flexWrap: 'wrap' });
    } finally {
      jest.setSystemTime(new Date('2026-09-24T12:00:00'));
    }
  });

  test('첫 실행에는 예산을 정하라는 안내와 동작이 있다', async () => {
    await mount(<HomeScreen />);

    expect(await screen.findByText('아직 예산이 없어요')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '예산 정하기' }));
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Budget');
    expect(screen.getByText(/아직 기록이 없어요/)).toBeOnTheScreen();
  });
});

describe('이유·만족도 고르기', () => {
  const apply = () => screen.getByRole('button', { name: /적용$/ });
  // 몰아 고르기는 10월부터이고 오늘 뒤의 지출은 묻지 않아, 이 묶음의 오늘은 10월이다
  beforeEach(() => jest.setSystemTime(new Date('2026-10-05T12:00:00')));
  afterEach(() => jest.setSystemTime(new Date('2026-09-24T12:00:00')));

  test('줄의 아랫줄은 Android에서 낱말 사이에서만 줄을 바꾼다("이유 습/관"으로 꺾이지 않는다)', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    try {
      await addTransaction(db, expense({ date: '2026-10-03', memo: '점심', reasonTagId: 1 }));
      await mount(<TaggingScreen />);

      expect(await screen.findByText(keepWords('식비 · 10월 3일 · 이유 필요'))).toBeOnTheScreen();
    } finally {
      os.restore();
    }
  });

  test('여러 지출을 골라 고른 값만 한 번에 붙이고, 둘 다 채운 지출은 목록에서 빠진다', async () => {
    const coffee = await addTransaction(db, expense({ date: '2026-10-02', memo: '커피' }));
    const lunch = await addTransaction(
      db,
      expense({ date: '2026-10-03', memo: '점심', reasonTagId: 1 }),
    );
    await addTransaction(db, expense({ date: '2026-10-04', memo: '택시' }));
    await mount(<TaggingScreen />);

    expect(
      await screen.findByText('이유나 만족도가 빈 지출 3건이에요. 골라서 한 번에 정해요'),
    ).toBeOnTheScreen();
    // 이미 고른 값은 이름을 붙여 아랫줄에 보인다
    expect(
      screen.getByRole('checkbox', { name: '점심, 식비 · 10월 3일 · 이유 필요, 9,500원' }),
    ).toBeOnTheScreen();
    // 버튼이 꺼진 이유는 버튼 위 줄이 말한다
    expect(apply()).toBeDisabled();
    expect(screen.getByText('지출을 고르세요')).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('checkbox', { name: /^커피/ }));
    await fireEvent.press(screen.getByRole('checkbox', { name: /^점심/ }));
    expect(screen.getByRole('checkbox', { name: /^커피/ })).toBeChecked();
    expect(apply()).toBeDisabled();
    expect(screen.getByText('이유나 만족도를 골라 주세요')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '후회' }));
    await fireEvent.press(screen.getByRole('button', { name: '2건에 적용' }));

    expect(await screen.findByText('2건에 적용했어요')).toBeOnTheScreen();
    expect(
      screen.getByText('이유나 만족도가 빈 지출 2건이에요. 골라서 한 번에 정해요'),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('checkbox', { name: /^점심/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /^커피/ })).not.toBeChecked();
    expect(screen.getByRole('button', { name: '후회' })).not.toBeSelected();
    const rows = await db.select().from(transactions);
    expect(rows.find(r => r.id === coffee)).toMatchObject({
      reasonTagId: null,
      satisfaction: 'regret',
    });
    expect(rows.find(r => r.id === lunch)).toMatchObject({
      reasonTagId: 1,
      satisfaction: 'regret',
    });
  });

  test('마지막 지출까지 채워 목록이 비어도 상태 줄이 결과를 남긴다', async () => {
    await addTransaction(db, expense({ date: '2026-10-02', reasonTagId: 1 }));
    await mount(<TaggingScreen />);

    await fireEvent.press(await screen.findByRole('checkbox', { name: /^식비/ }));
    await fireEvent.press(screen.getByRole('button', { name: '보통' }));
    await fireEvent.press(screen.getByRole('button', { name: '1건에 적용' }));

    expect(await screen.findByText('고를 지출이 없어요')).toBeOnTheScreen();
    expect(screen.getByText('1건에 적용했어요')).toBeOnTheScreen();
  });

  test('줄마다 체크박스 다음에 카테고리 앵커가 있다', async () => {
    await addTransaction(db, expense({ date: '2026-10-02', memo: '커피' }));
    await mount(<TaggingScreen />);

    const row = await screen.findByRole('checkbox', { name: /^커피/ });
    expect(within(row).getByTestId(ANCHOR, HIDDEN)).toBeTruthy();
  });

  test('고를 지출이 없으면 빈 상태다', async () => {
    await addTransaction(
      db,
      expense({ date: '2026-10-02', reasonTagId: 1, satisfaction: 'neutral' }),
    );
    await mount(<TaggingScreen />);

    expect(await screen.findByText('고를 지출이 없어요')).toBeOnTheScreen();
  });
});

const entry = (params: { transactionId?: number; fixedCostId?: number; month?: string } = {}) => (
  // StaticScreenProps의 route는 화면 이름과 키를 갖지만 시트는 params만 읽는다
  <EntrySheet route={{ key: 'entry', name: 'Entry', params } as never} />
);

describe('입력 시트', () => {
  const save = () => screen.getByRole('button', { name: '저장' });
  const chipIn = (label: string, name: string) =>
    within(screen.getByText(label).parent!.parent!).getByRole('button', { name });

  test('금액과 카테고리가 있어야 저장할 수 있고, 안 되는 이유를 live region에 쓴다', async () => {
    await mount(entry());

    expect(await screen.findByText('지출 기록')).toBeOnTheScreen();
    expect(save().props.accessibilityState).toMatchObject({ disabled: true });
    expect(screen.getByText('금액을 입력해 주세요')).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText('금액'), '12900');
    expect(screen.getByLabelText('금액').props.value).toBe('12,900');
    expect(screen.getByText('카테고리를 골라 주세요')).toBeOnTheScreen();

    await fireEvent.press(chipIn('카테고리', '식비'));
    expect(save().props.accessibilityState).toMatchObject({ disabled: false });
    // 저장할 수 있으면 어느 날짜로 저장하는지 쓴다. 키보드에 날짜 칩이 가려져도 보인다(DESIGN.md 4.3)
    expect(screen.getByText('오늘 날짜로 저장해요')).toBeOnTheScreen();

    // 이유 글자를 감싼 조상 중 live region을 찾는다. 평탄화되면 기기에서 사라진다(collapsable)
    await fireEvent.changeText(screen.getByLabelText('금액'), '');
    let node: { props: Record<string, unknown>; parent: unknown } | null =
      screen.getByText('금액을 입력해 주세요');
    while (node && node.props.accessibilityLiveRegion === undefined) {
      node = node.parent as typeof node;
    }
    expect(node?.props.accessibilityLiveRegion).toBe('polite');
    expect(node?.props.collapsable).toBe(false);
    // placeholder는 두지 않는다. 라벨이 칸의 뜻을 말한다(docs/DESIGN.md 4.3)
    expect(screen.getByLabelText('금액').props.placeholder).toBeUndefined();
  });

  test('저장이 실패하면 시트를 닫지 않고 이유를 알리며, 다시 누를 수 있고 닫으면 버릴지 묻는다', async () => {
    jest.mocked(addTransaction).mockRejectedValueOnce(new Error('SQLITE_FULL'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await mount(entry());
    await fireEvent.changeText(await screen.findByLabelText('금액'), '9500');
    await fireEvent.press(chipIn('카테고리', '식비'));
    await fireEvent.press(save());

    expect(await screen.findByText('저장하지 못했어요. 다시 눌러 주세요')).toBeOnTheScreen();
    expect(mockNavigation.goBack).not.toHaveBeenCalled();
    expect(save().props.accessibilityState).toMatchObject({ disabled: false });
    // 입력이 있는 채로 닫으면 버릴지 묻는다(usePreventRemove가 켜져 있다)
    expect(jest.mocked(usePreventRemove).mock.calls.at(-1)?.[0]).toBe(true);

    await fireEvent.press(save());
    expect(await db.select().from(transactions)).toHaveLength(1);
    expect(mockNavigation.goBack).toHaveBeenCalledTimes(1);
    jest.mocked(console.error).mockRestore();
  });

  test('금액 → 카테고리 → 저장, 세 번에 기록한다', async () => {
    await mount(entry());

    await fireEvent.changeText(await screen.findByLabelText('금액'), '9500');
    await fireEvent.press(chipIn('카테고리', '식비'));
    await fireEvent.press(save());

    const rows = await db.select().from(transactions);
    expect(rows).toMatchObject([
      { type: 'expense', amount: 9500, categoryId: 1, date: '2026-09-24', paymentMethod: null },
    ]);
    expect(mockNavigation.goBack).toHaveBeenCalled();
  });

  test('카테고리 칩에는 앵커가 없다', async () => {
    await mount(entry());

    expect(await screen.findByRole('button', { name: '식비' })).toBeOnTheScreen();
    expect(screen.queryAllByTestId(ANCHOR, HIDDEN)).toHaveLength(0);
  });

  test('메모는 접힘 밖에 있고, 추가 정보는 접혀 있다가 펼치면 보이며, 결제수단은 없다', async () => {
    await mount(entry());

    await screen.findByText('지출 기록');
    expect(screen.getByLabelText('메모 (선택)')).toBeOnTheScreen();
    expect(screen.queryByText('만족도')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: /추가 정보 더 보기/ }));
    expect(screen.getByText('만족도')).toBeOnTheScreen();
    expect(screen.queryByText('결제수단')).toBeNull();
  });

  test('수입으로 바꾸면 수입 카테고리만 남고 지출 전용 항목이 사라진다', async () => {
    await mount(entry());

    await fireEvent.press(await screen.findByRole('button', { name: /추가 정보 더 보기/ }));
    await fireEvent.press(screen.getByRole('button', { name: '수입' }));

    expect(screen.getByText('수입 기록')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '급여' })).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '배달' })).toBeNull();
    expect(screen.queryByText('만족도')).toBeNull();
  });

  test('선택 칩은 다시 누르면 선택이 풀린다', async () => {
    await mount(entry());

    await fireEvent.press(await screen.findByRole('button', { name: /추가 정보 더 보기/ }));
    const regret = () => screen.getByRole('button', { name: '후회' });
    await fireEvent.press(regret());
    expect(regret().props.accessibilityState).toMatchObject({ selected: true });
    await fireEvent.press(regret());
    expect(regret().props.accessibilityState).toMatchObject({ selected: false });
  });

  test('고정비를 켜면 연결할 항목 칩이 나오고, 줄 전체가 스위치다', async () => {
    await fixedItem();
    await mount(entry());

    await fireEvent.press(await screen.findByRole('button', { name: /추가 정보 더 보기/ }));
    expect(screen.queryByText('연결할 고정비 항목')).toBeNull();
    await fireEvent.press(screen.getByRole('switch', { name: '고정비' }));
    expect(screen.getByRole('switch', { name: '고정비' }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByText('연결할 고정비 항목')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '휴대폰 요금' })).toBeOnTheScreen();
  });

  test('할부를 켜면 금액이 총액이고, 저장하면 할부 항목과 오늘부터 모든 회차가 생긴다(PRD 4.4)', async () => {
    await mount(entry());

    await fireEvent.changeText(await screen.findByLabelText('금액'), '100000');
    await fireEvent.press(chipIn('카테고리', '쇼핑'));
    await fireEvent.press(screen.getByRole('button', { name: /추가 정보 더 보기/ }));
    await fireEvent.press(screen.getByRole('switch', { name: '할부' }));
    // 할부가 곧 고정비라 고정비 스위치는 가린다
    expect(screen.queryByRole('switch', { name: '고정비' })).toBeNull();
    expect(screen.getByText('할부 개월 수를 골라 주세요')).toBeOnTheScreen();
    expect(save().props.accessibilityState).toMatchObject({ disabled: true });

    await fireEvent.press(chipIn('개월 수', '3개월'));
    expect(
      screen.getByText('3개월 할부로 오늘부터 3회를 저장해요 · 매달 33,333원'),
    ).toBeOnTheScreen();
    await fireEvent.press(save());

    const [item] = await db.select().from(fixedCosts);
    expect(item).toMatchObject({
      name: '쇼핑 할부',
      amount: 33333,
      installmentMonths: 3,
      installmentTotal: 100000,
      installmentStart: '2026-09',
      dayOfMonth: 24,
    });
    expect(
      (await db.select().from(transactions)).sort((a, b) => a.date.localeCompare(b.date)),
    ).toMatchObject([
      { amount: 33334, date: '2026-09-24', isFixed: true, fixedCostId: item.id },
      { amount: 33333, date: '2026-10-24', isFixed: true, fixedCostId: item.id },
      { amount: 33333, date: '2026-11-24', isFixed: true, fixedCostId: item.id },
    ]);
  });

  test('직접 넣은 개월 수는 2~36개월이다', async () => {
    await mount(entry());

    await fireEvent.changeText(await screen.findByLabelText('금액'), '100000');
    await fireEvent.press(chipIn('카테고리', '쇼핑'));
    await fireEvent.press(screen.getByRole('button', { name: /추가 정보 더 보기/ }));
    await fireEvent.press(screen.getByRole('switch', { name: '할부' }));
    await fireEvent.press(chipIn('개월 수', '직접'));
    await fireEvent.changeText(screen.getByLabelText('할부 개월 수'), '48');
    expect(screen.getByText('할부는 2~36개월이에요')).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText('할부 개월 수'), '24');
    expect(
      screen.getByText('24개월 할부로 오늘부터 24회를 저장해요 · 매달 4,166원'),
    ).toBeOnTheScreen();
  });

  test('홈 고정비 줄에서 열면 항목으로 채워 연다(PRD 4.4)', async () => {
    await fixedItem();
    const [item] = await db.select().from(fixedCosts);
    await mount(entry({ fixedCostId: item.id }));

    expect(await screen.findByText('휴대폰 요금 기록')).toBeOnTheScreen();
    expect(screen.getByLabelText('금액').props.value).toBe('55,000');
    expect(chipIn('날짜', '9월 21일').props.accessibilityState).toMatchObject({ selected: true });
    // 추가 정보에 값이 있으면 접힌 줄이 항목 이름 대신 값을 보인다(DESIGN.md 4.3)
    expect(screen.getByLabelText('메모 (선택)').props.value).toBe('휴대폰 요금');
    expect(screen.getByText('고정비 연결')).toBeOnTheScreen();

    await fireEvent.press(save());
    expect(await db.select().from(transactions)).toMatchObject([
      { amount: 55000, categoryId: 7, date: '2026-09-21', isFixed: true, fixedCostId: item.id },
    ]);
  });

  test('월간 회고에서 열면 오늘이 아니라 회고 달의 결제일로 채운다(PRD 4.4, 4.6)', async () => {
    await fixedItem();
    const [item] = await db.select().from(fixedCosts);
    await mount(entry({ fixedCostId: item.id, month: '2026-08' }));

    expect(await screen.findByText('휴대폰 요금 기록')).toBeOnTheScreen();
    await fireEvent.press(save());
    expect(await db.select().from(transactions)).toMatchObject([
      { date: '2026-08-21', fixedCostId: item.id },
    ]);
  });

  test('수정 모드는 기존 값으로 열고 지울 수 있다', async () => {
    const id = await addTransaction(
      db,
      expense({ amount: 4500, categoryId: 2, memo: '편의점 커피' }),
    );
    await mount(entry({ transactionId: id }));

    expect(await screen.findByText('지출 수정')).toBeOnTheScreen();
    expect(screen.getByLabelText('금액').props.value).toBe('4,500');
    // 삭제는 추가 정보를 펼치지 않아도 있다
    expect(screen.getByRole('button', { name: '삭제' })).toBeOnTheScreen();
  });
});

describe('고정비 항목', () => {
  test('할부는 회차와 남은 금액을 보이고, 마지막 달이 지나면 끝난 할부로 내려간다', async () => {
    await installment('TV', '2026-08-10', 3);
    await installment('이어폰', '2026-05-02', 2);
    await mount(<FixedCostsScreen />);

    // 오늘(9/24)까지의 회차만 센다. 10월의 3회차는 아직 내지 않았다
    expect(await screen.findByText('할부 2/3회 · 남은 33,333원')).toBeOnTheScreen();
    expect(screen.getByText('끝난 할부')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '이어폰, 할부 2/2회 · 남은 0원' })).toBeOnTheScreen();
  });
});

describe('내역', () => {
  beforeEach(() => useHistoryFilter.getState().reset());
  afterEach(() => mockNavigation.setOptions.mockReset());

  /** 헤더 가운데(‹ 10월 ›)는 화면이 setOptions로 넘긴다. 내비게이터 대신 그 headerTitle을 화면 위에 그린다 */
  function WithHeader() {
    const [title, setTitle] = useState<() => ReactNode>();
    mockNavigation.setOptions.mockImplementation((options: { headerTitle?: () => ReactNode }) => {
      if (options.headerTitle) setTitle(() => options.headerTitle);
    });
    return (
      <>
        {title?.()}
        <HistoryScreen />
      </>
    );
  }

  test('이번 달이 비었으면 필터 결과가 아니라 달의 빈 상태와 지난 달 보기를 보인다', async () => {
    await addTransaction(db, expense({ memo: '점심 순대국', date: '2026-08-20' }));
    await mount(<HistoryScreen />);

    expect(await screen.findByText('9월에는 아직 기록이 없어요')).toBeOnTheScreen();
    expect(screen.queryByText('조건에 맞는 기록이 없어요')).toBeNull();
    expect(screen.getByRole('button', { name: '기록하기' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '지난 달 보기' }));
    expect(await screen.findByLabelText('8월 지출 9,500원')).toBeOnTheScreen();
    expect(screen.getByText('점심 순대국')).toBeOnTheScreen();
  });

  test('오늘 뒤의 거래는 흐린 글자에 "예정" 배지다(PRD 4.4)', async () => {
    await addTransaction(db, expense({ memo: '점심', date: '2026-09-24' }));
    await addTransaction(
      db,
      expense({ memo: '월세', amount: 500000, date: '2026-09-25', isFixed: true }),
    );
    await mount(<HistoryScreen />);

    expect(
      await screen.findByRole('button', { name: '월세, 식비, 지출 500,000원, 예정' }),
    ).toBeOnTheScreen();
    // 예정 줄의 제목은 아랫줄(muted)과 같은 색이고, 오늘 줄의 제목은 그보다 진하다
    const color = (text: string) =>
      StyleSheet.flatten(screen.getAllByText(text)[0].props.style).color;
    const mutedColor = color('식비');
    expect(color('월세')).toBe(mutedColor);
    expect(color('점심')).not.toBe(mutedColor);
    expect(screen.getByRole('button', { name: '점심, 식비, 지출 9,500원' })).toBeOnTheScreen();
  });

  test('헤더의 ‹ ›로 달을 옮기고, 첫 기록의 달과 이번 달에서 멈추고, 탭을 다시 누르면 이번 달로 돌아온다', async () => {
    await addTransaction(db, expense({ memo: '점심 순대국', date: '2026-09-10' }));
    await addTransaction(db, expense({ memo: '다이소 수납함', amount: 7000, date: '2026-08-03' }));
    await mount(<WithHeader />);

    expect(await screen.findByLabelText('9월 지출 9,500원')).toBeOnTheScreen();
    expect(await screen.findByRole('button', { name: '다음 달' })).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: '이전 달' }));
    expect(await screen.findByLabelText('8월 지출 7,000원')).toBeOnTheScreen();
    expect(screen.getByText('다이소 수납함')).toBeOnTheScreen();
    expect(screen.queryByText('점심 순대국')).toBeNull();
    // 달을 옮긴 것은 필터가 아니라 조건 요약과 초기화를 보이지 않는다
    expect(screen.queryByRole('button', { name: '초기화' })).toBeNull();
    // 첫 기록의 달이라 더 앞으로 가지 않는다
    expect(screen.getByRole('button', { name: '이전 달' })).toBeDisabled();

    const tabPress = [...mockNavigation.addListener.mock.calls]
      .reverse()
      .find(([event]) => event === 'tabPress');
    await act(async () => tabPress?.[1]());
    expect(await screen.findByLabelText('9월 지출 9,500원')).toBeOnTheScreen();
  });

  test('줄은 카테고리 앵커를 왼쪽에 두고(아이콘이 없으면 이모지), 결제수단은 카드가 아닐 때만 쓴다', async () => {
    await renameCategory(db, 2, '💰 개인 용돈');
    await setCategoryIcon(db, 2, null);
    try {
      await addTransaction(db, expense({ memo: '햄버거', categoryId: 2, paymentMethod: 'card' }));
      await addTransaction(db, expense({ memo: '붕어빵', amount: 3000, paymentMethod: 'cash' }));
      await addTransaction(db, expense({ memo: '개인 용돈', categoryId: 2, amount: 50000 }));
      await mount(<HistoryScreen />);

      const burger = await screen.findByRole('button', { name: '햄버거, 개인 용돈, 지출 9,500원' });
      expect(
        within(within(burger).getByTestId(ANCHOR, HIDDEN)).getByText('💰', HIDDEN),
      ).toBeTruthy();
      expect(within(burger).getByText('개인 용돈')).toBeOnTheScreen();
      expect(within(burger).queryByText(/카드/)).toBeNull();
      // 메모가 카테고리 이름과 같으면 아랫줄에 되풀이하지 않는다
      expect(screen.getByRole('button', { name: '개인 용돈, 지출 50,000원' })).toBeOnTheScreen();
      const bread = screen.getByRole('button', { name: '붕어빵, 식비 · 현금, 지출 3,000원' });
      expect(within(bread).getByText('식비 · 현금')).toBeOnTheScreen();
      // 아이콘이 있는 카테고리는 아이콘 앵커다
      const breadAnchor = within(bread).getByTestId(ANCHOR, HIDDEN);
      expect(within(breadAnchor).queryByText(/./, HIDDEN)).toBeNull();
      // 날짜 머리는 날짜와 합계를 양 끝에 두고 한 줄로 읽힌다
      expect(screen.getByRole('header', { name: '9월 24일 목요일 · 62,500원' })).toBeOnTheScreen();
    } finally {
      await renameCategory(db, 2, '카페·간식');
      await setCategoryIcon(db, 2, 'coffee');
    }
  });

  describe('차트 표의 큰 글자', () => {
    const jestWindow = Dimensions.get('window');
    afterEach(() => Dimensions.set({ window: jestWindow }));

    // 이름과 같은 줄에 % · 금액이 있으면 그 줄(눌리는 줄)이 % 글자를 품는다
    const nameLineHas = async (fontScale: number, percent: string) => {
      Dimensions.set({ window: { ...jestWindow, width: 393, fontScale } });
      await addTransaction(db, expense({ memo: '점심 순대국', categoryId: 1 }));
      await addTransaction(db, expense({ memo: '편의점 커피', categoryId: 2, amount: 4500 }));
      await mount(<HistoryScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: '차트' }));
      const name = await screen.findByText('식비');
      return within(name.parent!).queryByText(percent) !== null;
    };

    test('글자 100%면 이름과 %가 한 줄에 있다', async () => {
      expect(await nameLineHas(1, '68%')).toBe(true);
    });

    test('글자 200%면 이름이 %와 금액과 다른 줄에 있다(이름 칸이 4~36px만 남았다)', async () => {
      expect(await nameLineHas(2, '68%')).toBe(false);
    });
  });

  test('차트 보기는 도넛과 같은 값의 표이고, 줄을 누르면 그 카테고리의 목록으로 간다', async () => {
    await addTransaction(db, expense({ memo: '점심 순대국', categoryId: 1 }));
    await addTransaction(db, expense({ memo: '편의점 커피', categoryId: 2, amount: 4500 }));
    await mount(<HistoryScreen />);

    await fireEvent.press(await screen.findByRole('button', { name: '차트' }));
    expect(await screen.findByText('카테고리별 지출')).toBeOnTheScreen();
    expect(screen.queryByText('점심 순대국')).toBeNull();
    expect(
      screen.getByRole('button', { name: '카페·간식 32%, 4,500원, 내역 보기' }),
    ).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: '식비 68%, 9,500원, 내역 보기' }));
    expect(await screen.findByText('점심 순대국')).toBeOnTheScreen();
    expect(screen.queryByText('편의점 커피')).toBeNull();
    expect(screen.getByLabelText('9월 지출 9,500원')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '초기화' })).toBeOnTheScreen();

    // 차트 보기로 돌아오면 눌러 건 카테고리 조건을 풀고 모든 카테고리의 몫을 보인다
    await fireEvent.press(screen.getByRole('button', { name: '차트' }));
    expect(
      await screen.findByRole('button', { name: '카페·간식 32%, 4,500원, 내역 보기' }),
    ).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: '초기화' })).toBeNull();
  });

  describe('차트 색은 순위가 아니라 카테고리를 따른다', () => {
    // global.css의 라이트 chart-2(주황)·chart-3(파랑)과 그 외 조각의 흐린 회색 투명도
    const ORANGE = '#eb6834';
    const BLUE = '#257de0';
    const SURFACE = '#ffffff';
    const BORDER = '#e5e7eb';
    const HIDDEN = { includeHiddenElements: true };
    const idOf = async (type: 'expense' | 'income', name: string) =>
      (await db.select().from(categories)).find(c => c.type === type && c.name === name)!.id;
    // 차트는 스크린 리더에서 숨겨 두어 숨긴 요소까지 찾는다
    const ringOf = (testID: string) =>
      screen.getByTestId(testID, { includeHiddenElements: true }).props;
    /** react-native-svg가 받은 stroke는 ARGB 정수다. 비교하기 쉽게 #rrggbb로 바꾼다 */
    const stroke = (testID: string) =>
      `#${(ringOf(testID).stroke.payload & 0xffffff).toString(16).padStart(6, '0')}`;
    const chart = async () => {
      await mount(<HistoryScreen />);
      await fireEvent.press(await screen.findByRole('button', { name: '차트' }));
    };

    test.each([
      ['1위', [90000, 5000, 4000]],
      ['3위', [3000, 5000, 4000]],
    ])('식비는 %s여도 같은 색이다', async (_rank, amounts) => {
      const ids = [
        await idOf('expense', '식비'),
        await idOf('expense', '교통'),
        await idOf('expense', '쇼핑'),
      ];
      for (const [i, id] of ids.entries()) {
        await addTransaction(db, expense({ categoryId: id, amount: amounts[i] }));
      }
      await chart();
      expect(stroke(`swatch-category-${ids[0]}`)).toBe(ORANGE);
      expect(stroke(`slice-category-${ids[0]}`)).toBe(ORANGE);
      expect(stroke(`swatch-category-${ids[1]}`)).toBe(BLUE);
    });

    test('색이 없는 카테고리만 있는 달도 조각이 흐린 회색이고 사이에 틈이 있다', async () => {
      const leisure = await idOf('expense', '문화·여가');
      const medical = await idOf('expense', '의료·건강');
      await addTransaction(db, expense({ categoryId: leisure, amount: 8000 }));
      await addTransaction(db, expense({ categoryId: medical, amount: 2000 }));
      await chart();
      for (const id of [leisure, medical]) {
        expect(ringOf(`slice-category-${id}`).strokeOpacity).toBe(0.45);
        expect(ringOf(`swatch-category-${id}`).strokeOpacity).toBe(0.45);
        expect(stroke(`gap-category-${id}`)).toBe(SURFACE);
      }
      // 회색 견본에는 stroke-border 고리가 하나 더 있고, 색 견본에는 없다
      expect(screen.getByTestId(`swatch-category-${leisure}-border`, HIDDEN)).toBeTruthy();
      expect(stroke(`swatch-category-${leisure}-border`)).toBe(BORDER);
    });

    test('색 견본에는 테두리 고리가 없다', async () => {
      const food = await idOf('expense', '식비');
      await addTransaction(db, expense({ categoryId: food, amount: 8000 }));
      await chart();
      expect(screen.queryByTestId(`swatch-category-${food}-border`, HIDDEN)).toBeNull();
    });

    test('수입 도넛은 수입 카테고리의 정렬 순서대로 슬롯 1·2를 준다', async () => {
      const salary = await idOf('income', '급여');
      const side = await idOf('income', '부수입');
      await addTransaction(db, expense({ type: 'income', categoryId: side, amount: 90000 }));
      await addTransaction(db, expense({ type: 'income', categoryId: salary, amount: 10000 }));
      useHistoryFilter
        .getState()
        .apply({ period: 'month', type: 'income', categoryIds: [], reasonTagIds: [] });
      await chart();
      expect(stroke(`swatch-category-${salary}`)).toBe(ORANGE);
      expect(stroke(`swatch-category-${side}`)).toBe(BLUE);
    });

    const incomeChart = async () => {
      useHistoryFilter
        .getState()
        .apply({ period: 'month', type: 'income', categoryIds: [], reasonTagIds: [] });
      await chart();
    };

    test('숨긴 수입 카테고리도 순서에 세어 다른 색이 바뀌지 않는다', async () => {
      const salary = await idOf('income', '급여');
      const side = await idOf('income', '부수입');
      await addTransaction(db, expense({ type: 'income', categoryId: side, amount: 5000 }));
      await setCategoryHidden(db, salary, true);
      try {
        await incomeChart();
        expect(stroke(`swatch-category-${side}`)).toBe(BLUE);
      } finally {
        await setCategoryHidden(db, salary, false);
      }
    });

    test('여덟 번째 수입 카테고리부터는 회색이다', async () => {
      const known = new Set((await db.select().from(categories)).map(c => c.id));
      for (let i = 0; i < 5; i++) await addCategory(db, 'income', `수입 ${i}`);
      const income = (await db.select().from(categories))
        .filter(c => c.type === 'income')
        .sort((a, b) => a.sortOrder - b.sortOrder);
      try {
        expect(income).toHaveLength(8);
        await addTransaction(
          db,
          expense({ type: 'income', categoryId: income[6].id, amount: 9000 }),
        );
        await addTransaction(
          db,
          expense({ type: 'income', categoryId: income[7].id, amount: 1000 }),
        );
        await incomeChart();
        // 일곱 번째는 슬롯 7(갈색), 여덟 번째는 색이 없다
        expect(stroke(`swatch-category-${income[6].id}`)).toBe('#a0714f');
        expect(ringOf(`swatch-category-${income[7].id}`).strokeOpacity).toBe(0.45);
      } finally {
        await db.delete(transactions);
        await db.delete(categories).where(
          inArray(
            categories.id,
            income.map(c => c.id).filter(id => !known.has(id)),
          ),
        );
      }
    });
  });

  test('차트 보기에서도 끈적한 칸을 비우지 않아 스크롤 값이 끊기지 않고, 보기 칩은 다시 만들어지지 않는다', async () => {
    // ScrollView는 stickyHeaderIndices가 비면 스크롤 애니메이션 값을 떼어 낸다. 차트 보기([])에서 스크롤한 뒤 목록으로
    // 돌아오면 날짜 머리가 옛 스크롤 값으로 아래 줄 자리에 겹쳐 그려졌다(평가 2회차, 스크롤하면 풀린다).
    // 목록을 통째로 새로 그리면 풀리지만 보기 칩도 새로 생겨 TalkBack 포커스가 떨어진다(리뷰)
    await addTransaction(db, expense({ memo: '점심 순대국' }));
    await mount(<HistoryScreen />);
    const list = await screen.findByTestId('history-list');
    const chip = screen.getByRole('button', { name: '목록' });

    await fireEvent.press(screen.getByRole('button', { name: '차트' }));
    expect(await screen.findByText('카테고리별 지출')).toBeOnTheScreen();
    expect(screen.getByTestId('history-list').props.stickyHeaderIndices).not.toEqual([]);

    await fireEvent.press(screen.getByRole('button', { name: '목록' }));
    expect(await screen.findByText('점심 순대국')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '목록' })).toBe(chip);
    expect(screen.getByTestId('history-list')).toBe(list);
  });

  test('필터 결과가 비면 검색 초기화를 보인다', async () => {
    await addTransaction(db, expense({ memo: '점심 순대국' }));
    useHistoryFilter
      .getState()
      .apply({ period: 'month', type: 'income', categoryIds: [], reasonTagIds: [] });
    await mount(<HistoryScreen />);

    expect(await screen.findByText('조건에 맞는 기록이 없어요')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: '검색 초기화' }));
    expect(await screen.findByText('점심 순대국')).toBeOnTheScreen();
  });

  test('검색어는 지난 달 기록과 카테고리 이름에서도 찾고, 조건 줄에 검색어를 보인다', async () => {
    await addTransaction(db, expense({ memo: '점심 순대국', date: '2026-08-20' }));
    await addTransaction(db, expense({ memo: '편의점 커피', categoryId: 2, amount: 4500 }));
    await addTransaction(db, expense({ memo: '택시' }));
    useHistoryFilter
      .getState()
      .apply({ period: 'all', text: '순대', categoryIds: [], reasonTagIds: [] });
    await mount(<HistoryScreen />);

    expect(await screen.findByText('점심 순대국')).toBeOnTheScreen();
    expect(screen.queryByText('택시')).toBeNull();
    expect(screen.getByText('"순대"')).toBeOnTheScreen();

    await act(() =>
      useHistoryFilter
        .getState()
        .apply({ period: 'all', text: '카페', categoryIds: [], reasonTagIds: [] }),
    );
    expect(await screen.findByText('편의점 커피')).toBeOnTheScreen();
    expect(screen.queryByText('점심 순대국')).toBeNull();
  });
});

describe('카테고리', () => {
  test('입력에 남은 마지막 지출 카테고리는 끌 수 없다', async () => {
    await mutate(d =>
      d.update(categories).set({ hidden: true }).where(eq(categories.type, 'expense')),
    );
    await mutate(d =>
      d.update(categories).set({ hidden: false }).where(eq(categories.name, '식비')),
    );
    try {
      await mount(<CategoriesScreen />);
      const last = await screen.findByLabelText('식비 입력에 보이기, 하나는 남겨야 해요');
      expect(last.props.accessibilityState ?? { disabled: last.props.disabled }).toMatchObject({
        disabled: true,
      });
      expect(screen.getByLabelText('배달 입력에 보이기')).toBeOnTheScreen();
    } finally {
      // 되돌리는 쓰기가 화면을 다시 그리지 않게 먼저 내린다
      await act(() => screen.unmount());
      await mutate(d => d.update(categories).set({ hidden: false }));
    }
  });

  test('지출 카테고리 줄마다 앵커가 있다(숨긴 것도)', async () => {
    const rows = await db.select().from(categories).where(eq(categories.type, 'expense'));
    await mount(<CategoriesScreen />);

    expect(await screen.findByLabelText('식비 이름 바꾸기')).toBeOnTheScreen();
    expect(screen.getAllByTestId(ANCHOR, HIDDEN)).toHaveLength(rows.length);
  });

  test('이모지 앵커인 카테고리는 이름에서 이모지를 떼어 보이고, 이름 바꾸기 칸은 전체 이름이다', async () => {
    await emojiCategories();
    try {
      await mount(<CategoriesScreen />);

      expect(await screen.findByText('개인 용돈')).toBeOnTheScreen();
      expect(screen.queryByText('💰 개인 용돈')).toBeNull();
      // 이모지뿐인 이름은 떼지 않는다(앵커는 tag)
      expect(screen.getByText('🐶')).toBeOnTheScreen();

      await fireEvent.press(screen.getByRole('button', { name: '💰 개인 용돈 이름 바꾸기' }));
      expect(screen.getByLabelText('새 이름').props.value).toBe('💰 개인 용돈');
    } finally {
      await act(() => screen.unmount());
      await restoreEmojiCategories();
    }
  });
});

/** 카페·간식(2)을 아이콘 없는 "💰 개인 용돈"으로, 배달(3)을 이모지뿐인 "🐶"로 바꾼다 */
async function emojiCategories() {
  await renameCategory(db, 2, '💰 개인 용돈');
  await setCategoryIcon(db, 2, null);
  await renameCategory(db, 3, '🐶');
  await setCategoryIcon(db, 3, null);
}

async function restoreEmojiCategories() {
  await renameCategory(db, 2, '카페·간식');
  await setCategoryIcon(db, 2, 'coffee');
  await renameCategory(db, 3, '배달');
  await setCategoryIcon(db, 3, 'bike');
}

describe('예산', () => {
  // jest의 기본 창은 폭 750 · 글자 2배다
  const jestWindow = Dimensions.get('window');
  const setWindow = (width: number, fontScale: number) =>
    Dimensions.set({ window: { ...jestWindow, width, fontScale } });
  afterEach(() => Dimensions.set({ window: jestWindow }));

  // 393dp(에뮬레이터 · S24 계열)는 130%까지 한 줄에 7자리가 들어가고, 360dp는 100%만 들어간다(평가 2회차)
  test.each([
    [393, 1, false],
    [393, 1.15, false],
    [393, 1.3, false],
    [393, 2, true],
    [360, 1, false],
    [360, 1.15, true],
    [360, 1.3, true],
    [360, 2, true],
  ])('폭 %sdp · 글자 %s배면 금액 칸을 이름 아래로 내리는가: %s', (width, fontScale, stacked) => {
    expect(stackBudgetRow(width, fontScale)).toBe(stacked);
  });

  test('보이는 지출 카테고리의 금액 칸마다 앞에 앵커가 있다', async () => {
    const rows = await db.select().from(categories).where(eq(categories.type, 'expense'));
    await mount(<BudgetScreen />);

    expect(await screen.findByLabelText('식비')).toBeOnTheScreen();
    expect(screen.getAllByTestId(ANCHOR, HIDDEN)).toHaveLength(rows.filter(r => !r.hidden).length);
  });

  // 앵커가 줄 폭을 가져가 글자 200%에서 "300,000"의 앞자리가 잘렸다(평가 1회차)
  test('금액 칸이 좁아지면 이름 아래 줄로 내리고, 넉넉하면 한 줄이다', async () => {
    setWindow(393, 2);
    await mount(<BudgetScreen />);
    const [anchor] = await screen.findAllByTestId(ANCHOR, HIDDEN);
    expect(within(anchor.parent!).queryByText('원')).toBeNull();

    await act(() => setWindow(393, 1));
    const [inline] = screen.getAllByTestId(ANCHOR, HIDDEN);
    expect(within(inline.parent!).getByText('원')).toBeOnTheScreen();
  });

  test('이모지 앵커인 카테고리는 이름에서 이모지를 뗀다(이모지뿐인 이름은 그대로)', async () => {
    await emojiCategories();
    try {
      await mount(<BudgetScreen />);

      expect(await screen.findByText('개인 용돈')).toBeOnTheScreen();
      expect(screen.queryByText('💰 개인 용돈')).toBeNull();
      expect(screen.getByText('🐶')).toBeOnTheScreen();
    } finally {
      await act(() => screen.unmount());
      await restoreEmojiCategories();
    }
  });
});
