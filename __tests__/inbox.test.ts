import { testDb } from '../jest/db';
import {
  confirmCancel,
  dismissInbox,
  expirePending,
  inboxView,
  saveFromInbox,
  suggestPending,
  suggestionAccuracy,
  syncInbox,
} from '../src/cards/inbox';
import { DEV_APP } from '../src/cards/parse';
import type { Db } from '../src/db';
import { addFixedCost, allFixedCosts } from '../src/db/lists';
import { cardInbox } from '../src/db/schema';
import {
  type TransactionInput,
  addTransaction,
  getTransaction,
  transactionsBetween,
} from '../src/db/transactions';
import { fakeGenerate } from '../src/retro/fake';
import { NarratorError } from '../src/retro/narrate';

const CATEGORIES = [
  { id: 1, name: '식비' },
  { id: 2, name: '카페·간식' },
  { id: 3, name: '배달' },
];
const NOW = new Date(2026, 9, 3, 15, 0).getTime();

/** adb로 흉내 낸 개발용 형식(src/cards/parse.ts) */
const raw = (text: string, postedAt = NOW) => ({
  app: DEV_APP,
  title: '테스트카드',
  text,
  postedAt,
});

const expense = (overrides: Partial<TransactionInput> = {}): TransactionInput => ({
  type: 'expense',
  amount: 4500,
  date: '2026-09-28',
  categoryId: 2,
  reasonTagId: null,
  satisfaction: null,
  memo: null,
  paymentMethod: 'card',
  isFixed: false,
  fixedCostId: null,
  ...overrides,
});

const rows = (db: Db) => db.select().from(cardInbox);

describe('syncInbox', () => {
  test('읽은 알림을 대기열에 넣고, 같은 알림은 한 번만 받는다', async () => {
    const db = testDb();
    const notification = raw('승인 4,500원 10/03 14:22 스타벅스 역삼점');
    expect(await syncInbox(db, [notification, notification], NOW)).toBe(1);
    expect(await syncInbox(db, [notification], NOW)).toBe(0);
    expect(await rows(db)).toEqual([
      expect.objectContaining({
        kind: 'approval',
        amount: 4500,
        merchant: '스타벅스 역삼점',
        date: '2026-10-03',
        status: 'pending',
      }),
    ]);
  });

  test('읽지 못한 알림도 원문과 함께 넣는다', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 거절 · 한도를 확인하세요')], NOW);
    expect(await rows(db)).toEqual([
      expect.objectContaining({
        kind: 'unreadable',
        amount: null,
        text: '승인 거절 · 한도를 확인하세요',
      }),
    ]);
  });

  test('결제가 아닌 알림(광고 등)은 넣지 않는다', async () => {
    const db = testDb();
    expect(await syncInbox(db, [raw('이번 달 결제 예정 금액을 확인하세요')], NOW)).toBe(0);
    expect(await rows(db)).toEqual([]);
  });

  test('취소가 대기 중인 승인과 짝이 맞으면 둘 다 처리한다', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 4,500원 10/03 14:22 스타벅스 역삼점')], NOW);
    await syncInbox(db, [raw('취소 4,500원 10/03 14:30 스타벅스 역삼점')], NOW);
    expect((await rows(db)).map(r => r.status)).toEqual(['done', 'done']);
  });

  test('취소가 저장한 거래와 짝이 맞으면 그 거래를 남겨 두고 확인을 기다린다', async () => {
    const db = testDb();
    const id = await addTransaction(db, expense({ merchant: '스타벅스 역삼점' }));
    await syncInbox(db, [raw('취소 4,500원 10/03 14:30 스타벅스 역삼점')], NOW);
    expect(await rows(db)).toEqual([
      expect.objectContaining({ kind: 'cancel', status: 'pending', pairedTransactionId: id }),
    ]);
  });

  test('같은 결제 둘을 각각 취소하면 서로 다른 거래와 짝짓는다', async () => {
    const db = testDb();
    const first = await addTransaction(db, expense({ merchant: '스타벅스 역삼점' }));
    const second = await addTransaction(db, expense({ merchant: '스타벅스 역삼점' }));
    await syncInbox(
      db,
      [
        raw('취소 4,500원 10/03 14:30 스타벅스 역삼점'),
        raw('취소 4,500원 10/03 14:31 스타벅스 역삼점'),
      ],
      NOW,
    );
    expect((await rows(db)).map(r => r.pairedTransactionId).sort()).toEqual([first, second].sort());
  });

  test('처리한 지 90일이 지난 항목은 지우고, 대기 중인 항목은 남긴다', async () => {
    const db = testDb();
    const old = new Date(2026, 6, 1).getTime();
    const recent = new Date(2026, 9, 1).getTime();
    await syncInbox(db, [raw('승인 4,500원 07/01 14:22 스타벅스', old)], old);
    await syncInbox(db, [raw('승인 3,000원 10/01 15:00 CU', recent)], recent);
    const [first] = await rows(db);
    await dismissInbox(db, first.id);
    await syncInbox(db, [], NOW);
    expect((await rows(db)).map(r => r.merchant)).toEqual(['CU']);
  });

  test('거래와 짝지은 취소는 일주일이 지나도 남고, 짝이 없는 취소는 넘긴다', async () => {
    const db = testDb();
    const old = NOW - 8 * 86_400_000;
    await addTransaction(db, expense({ merchant: '스타벅스 역삼점', date: '2026-09-24' }));
    await syncInbox(
      db,
      [
        raw('취소 4,500원 09/25 14:30 스타벅스 역삼점', old),
        raw('취소 9,000원 09/25 15:00 교보문고', old),
      ],
      old,
    );
    await expirePending(db, NOW);
    expect((await rows(db)).map(r => [r.merchant, r.status])).toEqual([
      ['스타벅스 역삼점', 'pending'],
      ['교보문고', 'dismissed'],
    ]);
  });

  test('받은 지 일주일이 지난 대기 중인 알림은 넘긴 것으로 바꾸고 같은 알림을 다시 받지 않는다', async () => {
    const db = testDb();
    const eightDaysAgo = NOW - 8 * 86_400_000;
    const sixDaysAgo = NOW - 6 * 86_400_000;
    const stale = raw('승인 4,500원 09/25 14:22 스타벅스', eightDaysAgo);
    await syncInbox(db, [stale, raw('승인 3,000원 09/27 15:00 CU', sixDaysAgo)], sixDaysAgo);
    expect(await expirePending(db, NOW)).toBe(true);
    expect((await rows(db)).map(r => [r.merchant, r.status])).toEqual([
      ['스타벅스', 'dismissed'],
      ['CU', 'pending'],
    ]);
    expect(await syncInbox(db, [stale], NOW)).toBe(0);
    expect(await expirePending(db, NOW)).toBe(false);
  });
});

describe('inboxView', () => {
  test('전에 적은 가맹점은 가장 최근 거래의 카테고리를 추천한다', async () => {
    const db = testDb();
    await addTransaction(
      db,
      expense({ merchant: 'GS25 역삼점', categoryId: 1, date: '2026-09-01' }),
    );
    await addTransaction(
      db,
      expense({ merchant: 'GS25 역삼점', categoryId: 2, date: '2026-09-20' }),
    );
    await syncInbox(db, [raw('승인 3,000원 10/03 09:00 gs25 역삼점')], NOW);
    const [item] = await inboxView(db, CATEGORIES);
    expect(item.suggestion).toEqual({ categoryId: 2, source: 'exact' });
  });

  test('같은 날 같은 금액의 지출이 있으면 이미 기록했을 수 있다고 알린다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ amount: 3000, date: '2026-10-03', memo: '편의점' }));
    await syncInbox(
      db,
      [raw('승인 3,000원 10/03 09:00 CU 역삼점'), raw('승인 3,500원 10/03 10:00 CU 역삼점')],
      NOW,
    );
    const view = await inboxView(db, CATEGORIES);
    expect(view.map(i => [i.amount, i.maybeDuplicate])).toEqual([
      [3500, false],
      [3000, true],
    ]);
  });

  test('가맹점이 다른 카드 결제는 같은 날 같은 금액이어도 겹친 기록으로 보지 않는다', async () => {
    const db = testDb();
    await addTransaction(
      db,
      expense({ amount: 3000, date: '2026-10-03', merchant: 'GS25 역삼점' }),
    );
    await syncInbox(db, [raw('승인 3,000원 10/03 09:00 CU 역삼점')], NOW);
    expect((await inboxView(db, CATEGORIES))[0].maybeDuplicate).toBe(false);
  });

  test('취소는 짝지은 거래를 함께 보인다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ merchant: '스타벅스 역삼점', memo: '스타벅스' }));
    await syncInbox(db, [raw('취소 4,500원 10/03 14:30 스타벅스 역삼점')], NOW);
    const [item] = await inboxView(db, CATEGORIES);
    expect(item.paired).toMatchObject({ date: '2026-09-28', amount: 4500, memo: '스타벅스' });
  });
});

describe('결제대행사', () => {
  test('결제대행사 승인은 추천하지 않고 LLM에 묻지도 않는다. 시트가 이유를 쓸 수 있게 표시한다', async () => {
    const db = testDb();
    await addTransaction(
      db,
      expense({ merchant: '비바리퍼블리카', memo: '비바리퍼블리카', categoryId: 1 }),
    );
    await syncInbox(db, [raw('승인 8,400원 10/03 13:45 비바리퍼블리카')], NOW);
    const [item] = await inboxView(db, CATEGORIES);
    expect(item).toMatchObject({ gateway: true, needsSuggestion: false });
    expect(item.suggestion).toBeUndefined();
  });

  test('결제대행사 결제를 메모로 고쳐 저장하면 그 메모가 다음 추천의 자료가 된다', async () => {
    const db = testDb();
    await addTransaction(
      db,
      expense({ merchant: '비바리퍼블리카', memo: '교보문고', categoryId: 8 }),
    );
    await syncInbox(db, [raw('승인 15,000원 10/03 18:00 교보문고')], NOW);
    const [item] = await inboxView(db, [...CATEGORIES, { id: 8, name: '문화·여가' }]);
    expect(item.suggestion).toEqual({ categoryId: 8, source: 'exact' });
  });
});

describe('suggestPending', () => {
  test('처음 보는 가맹점만 LLM에 묻고 결과를 남긴다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ merchant: 'BBQ치킨', categoryId: 3 }));
    await syncInbox(
      db,
      [raw('승인 20,000원 10/03 19:00 교촌치킨 역삼점'), raw('승인 18,000원 10/02 19:00 BBQ치킨')],
      NOW,
    );
    const fake = fakeGenerate(['배달']);
    await suggestPending(db, CATEGORIES, fake.generate, new AbortController().signal, NOW);
    expect(fake.calls).toHaveLength(1);
    const view = await inboxView(db, CATEGORIES);
    expect(view.map(i => [i.merchant, i.suggestion])).toEqual([
      ['교촌치킨 역삼점', { categoryId: 3, source: 'llm' }],
      ['BBQ치킨', { categoryId: 3, source: 'exact' }],
    ]);
  });

  test('처음 보는 가맹점은 LLM 추천을 기다리고, 물은 뒤에는 기다리지 않는다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ merchant: 'BBQ치킨', categoryId: 3 }));
    await syncInbox(
      db,
      [raw('승인 20,000원 10/03 19:00 교촌치킨'), raw('승인 18,000원 10/02 19:00 BBQ치킨')],
      NOW,
    );
    const before = await inboxView(db, CATEGORIES);
    expect(before.map(i => i.needsSuggestion)).toEqual([true, false]);
    await suggestPending(
      db,
      CATEGORIES,
      fakeGenerate(['아무말']).generate,
      new AbortController().signal,
      NOW,
    );
    expect((await inboxView(db, CATEGORIES)).map(i => i.needsSuggestion)).toEqual([false, false]);
  });

  test('한 번 물은 항목은 다시 묻지 않는다', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 20,000원 10/03 19:00 교촌치킨')], NOW);
    const fake = fakeGenerate(['아무말']);
    await suggestPending(db, CATEGORIES, fake.generate, new AbortController().signal, NOW);
    await suggestPending(db, CATEGORIES, fake.generate, new AbortController().signal, NOW);
    expect(fake.calls).toHaveLength(1);
    expect((await inboxView(db, CATEGORIES))[0].suggestion).toBeUndefined();
  });

  test('모델이 없으면 멈추고, 모델을 받은 뒤 다시 묻는다', async () => {
    const db = testDb();
    await syncInbox(
      db,
      [raw('승인 20,000원 10/03 19:00 교촌치킨'), raw('승인 9,000원 10/03 12:00 김밥집')],
      NOW,
    );
    const none = fakeGenerate([new NarratorError('no-model')]);
    await suggestPending(db, CATEGORIES, none.generate, new AbortController().signal, NOW);
    expect(none.calls).toHaveLength(1);
    const fake = fakeGenerate(['배달', '식비']);
    await suggestPending(db, CATEGORIES, fake.generate, new AbortController().signal, NOW);
    expect(fake.calls).toHaveLength(2);
  });
});

describe('저장과 처리', () => {
  test('항목을 저장하면 거래에 가맹점과 추천값이 남고 항목은 처리된다', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 20,000원 10/03 19:00 교촌치킨')], NOW);
    const [item] = await rows(db);
    const id = await saveFromInbox(
      db,
      item.id,
      expense({ amount: 20000, date: '2026-10-03', categoryId: 1, memo: '치킨' }),
      { categoryId: 3, source: 'llm' },
    );
    expect(await getTransaction(db, id)).toMatchObject({
      merchant: '교촌치킨',
      suggestedCategoryId: 3,
      suggestionSource: 'llm',
      categoryId: 1,
    });
    expect((await rows(db))[0].status).toBe('done');
    expect(await inboxView(db, CATEGORIES)).toEqual([]);
  });

  test('할부로 저장하면 알림의 전액이 할부 항목이 되고 거래는 1회차다(PRD 4.4)', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 300,000원 10/03 19:00 하이마트')], NOW);
    const [item] = await rows(db);
    const id = await saveFromInbox(
      db,
      item.id,
      expense({ amount: 300000, date: '2026-10-03', categoryId: 5, memo: '하이마트' }),
      undefined,
      { months: 3, name: '하이마트' },
    );
    expect(await getTransaction(db, id)).toMatchObject({
      amount: 100000,
      isFixed: true,
      merchant: '하이마트',
    });
    expect(await allFixedCosts(db)).toMatchObject([
      { name: '하이마트', amount: 100000, installmentMonths: 3, installmentTotal: 300000 },
    ]);
    expect((await rows(db))[0].status).toBe('done');
  });

  test('취소를 확인하면 짝지은 거래를 지운다', async () => {
    const db = testDb();
    const id = await addTransaction(db, expense({ merchant: '스타벅스 역삼점' }));
    await syncInbox(db, [raw('취소 4,500원 10/03 14:30 스타벅스 역삼점')], NOW);
    const [item] = await rows(db);
    await confirmCancel(db, item.id, '2026-10-03');
    expect(await getTransaction(db, id)).toBeUndefined();
    expect((await rows(db))[0].status).toBe('done');
  });

  test('할부로 저장한 결제는 전액 취소와 짝짓고, 확인하면 할부 항목도 지운다', async () => {
    const db = testDb();
    await syncInbox(db, [raw('승인 300,000원 10/03 19:00 하이마트')], NOW);
    const [approval] = await rows(db);
    const id = await saveFromInbox(
      db,
      approval.id,
      expense({ amount: 300000, date: '2026-10-03', categoryId: 5 }),
      undefined,
      { months: 3, name: '하이마트' },
    );
    await syncInbox(db, [raw('취소 300,000원 10/03 19:10 하이마트')], NOW);
    const cancel = (await rows(db)).find(r => r.kind === 'cancel')!;
    expect(cancel.pairedTransactionId).toBe(id);
    await confirmCancel(db, cancel.id, '2026-10-03');
    expect(await getTransaction(db, id)).toBeUndefined();
    expect(await allFixedCosts(db)).toEqual([]);
    // 아직 오지 않은 2·3회차도 함께 지운다(PRD 4.4)
    expect(await transactionsBetween(db, '2026-10-01', '2026-12-31')).toEqual([]);
  });

  test('매달 내는 고정비는 한 번 취소돼도 숨기지 않는다', async () => {
    const db = testDb();
    await addFixedCost(db, {
      name: '넷플릭스',
      amount: 4500,
      categoryId: 2,
      dayOfMonth: 28,
      paymentMethod: null,
    });
    const [netflix] = await allFixedCosts(db);
    await addTransaction(
      db,
      expense({ merchant: '넷플릭스', isFixed: true, fixedCostId: netflix.id }),
    );
    await syncInbox(db, [raw('취소 4,500원 10/03 14:30 넷플릭스')], NOW);
    await confirmCancel(db, (await rows(db))[0].id, '2026-10-03');
    expect(await allFixedCosts(db)).toMatchObject([{ name: '넷플릭스', hidden: false }]);
  });

  test('추천 정확도는 추천을 고치지 않고 저장한 비율이다', async () => {
    const db = testDb();
    await addTransaction(
      db,
      expense({ merchant: 'a', categoryId: 3, suggestedCategoryId: 3, suggestionSource: 'llm' }),
    );
    await addTransaction(
      db,
      expense({ merchant: 'b', categoryId: 1, suggestedCategoryId: 3, suggestionSource: 'llm' }),
    );
    await addTransaction(
      db,
      expense({ merchant: 'c', categoryId: 2, suggestedCategoryId: 2, suggestionSource: 'exact' }),
    );
    await addTransaction(db, expense({ merchant: 'd', categoryId: 2 }));
    expect(await suggestionAccuracy(db)).toEqual({
      exact: { accepted: 1, total: 1 },
      llm: { accepted: 1, total: 2 },
    });
  });
});
