import { testDb } from '../jest/db';
import type { Db } from '../src/db';
import {
  type Backup,
  BackupError,
  backupSummary,
  exportBackup,
  importBackup,
  parseBackup,
} from '../src/db/backup';
import { allBudgets, setBudget } from '../src/db/budgets';
import {
  addCategory,
  addFixedCost,
  addInstallment,
  allCategories,
  allFixedCosts,
  categoryNameTaken,
  deleteFixedCost,
  isDuplicateName,
  setCategoryHidden,
} from '../src/db/lists';
import { saveRetrospective } from '../src/db/retrospectives';
import { cardInbox } from '../src/db/schema';
import { getSetting, setSetting } from '../src/db/settings';
import {
  type TransactionInput,
  addTransaction,
  deleteTransaction,
  filterTransactions,
  firstRecordDate,
  getTransaction,
  lastCategoryForMemo,
  linkedPayments,
  memoSuggestions,
  lastRecordDate,
  recentExpenses,
  tagExpenses,
  untaggedExpenses,
  updateTransaction,
} from '../src/db/transactions';

const expense = (overrides: Partial<TransactionInput> = {}): TransactionInput => ({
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

async function withMemos(db: Db) {
  // createdAt으로 최근 순을 가르므로 조금씩 늦게 쓴다
  const memos: Array<[string, number]> = [
    ['점심 순대국', 1],
    ['편의점 커피', 2],
    ['점심 김밥', 1],
    ['편의점 커피', 2],
    ['택시', 4],
  ];
  for (const [memo, categoryId] of memos) {
    await addTransaction(db, expense({ memo, categoryId }));
    await new Promise(resolve => setTimeout(resolve, 2));
  }
}

describe('거래', () => {
  test('수입은 지출 전용 필드를 비우고, 고정비가 아니면 항목 연결을 비운다', async () => {
    const db = testDb();
    const income = await addTransaction(
      db,
      expense({
        type: 'income',
        categoryId: 12,
        reasonTagId: 2,
        satisfaction: 'regret',
        isFixed: true,
      }),
    );
    expect(await getTransaction(db, income)).toMatchObject({
      reasonTagId: null,
      satisfaction: null,
      isFixed: false,
      fixedCostId: null,
    });
    await addFixedCost(db, {
      name: '휴대폰 요금',
      amount: 55000,
      categoryId: 7,
      dayOfMonth: 21,
      paymentMethod: 'card',
    });
    const id = await addTransaction(db, expense({ isFixed: false, fixedCostId: 1 }));
    expect((await getTransaction(db, id))?.fixedCostId).toBeNull();
  });

  test('고치고 지운다', async () => {
    const db = testDb();
    const id = await addTransaction(db, expense());
    await updateTransaction(db, id, expense({ amount: 12000, memo: '점심' }));
    expect(await getTransaction(db, id)).toMatchObject({ amount: 12000, memo: '점심' });
    await deleteTransaction(db, id);
    expect(await getTransaction(db, id)).toBeUndefined();
  });

  test('최근 지출과 첫 기록일', async () => {
    const db = testDb();
    expect(await firstRecordDate(db)).toBeUndefined();
    await addTransaction(db, expense({ date: '2026-09-20' }));
    await addTransaction(db, expense({ date: '2026-09-24', amount: 4500 }));
    await addTransaction(db, expense({ type: 'income', categoryId: 12, date: '2026-09-25' }));
    expect((await recentExpenses(db)).map(t => t.amount)).toEqual([4500, 9500]);
    expect(await firstRecordDate(db)).toBe('2026-09-20');
    // 오늘 뒤의 날짜로 미리 적은 지출은 최근 지출에 넣지 않는다
    await addTransaction(db, expense({ date: '2026-09-30', amount: 70000 }));
    expect((await recentExpenses(db, 5, '2026-09-25')).map(t => t.amount)).toEqual([4500, 9500]);
    expect(await lastRecordDate(db)).toBe('2026-09-30');
  });

  test('필터는 기간·구분·카테고리·태그로 거른다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ categoryId: 1, reasonTagId: 2 }));
    await addTransaction(db, expense({ categoryId: 3 }));
    await addTransaction(db, expense({ date: '2026-08-31' }));
    await addTransaction(db, expense({ type: 'income', categoryId: 12 }));
    const september = { from: '2026-09-01', to: '2026-09-30' };
    expect(await filterTransactions(db, september)).toHaveLength(3);
    expect(await filterTransactions(db, { ...september, type: 'expense' })).toHaveLength(2);
    expect(await filterTransactions(db, { ...september, categoryIds: [3] })).toHaveLength(1);
    expect(await filterTransactions(db, { ...september, reasonTagIds: [2] })).toHaveLength(1);
  });

  test('검색어는 메모·가맹점·카테고리 이름에서 찾고 영문 대소문자를 가리지 않는다', async () => {
    const db = testDb();
    await addTransaction(db, expense({ memo: '스타벅스 라떼' }));
    await addTransaction(db, expense({ merchant: 'STARBUCKS 역삼', memo: null }));
    await addTransaction(db, expense({ categoryId: 3, memo: '치킨' }));
    await addTransaction(db, expense({ memo: '김밥' }));
    const all = { from: '0000-01-01', to: '9999-12-31' };
    const memos = async (text: string, textCategoryIds?: number[]) =>
      (await filterTransactions(db, { ...all, text, textCategoryIds })).map(
        t => t.memo ?? t.merchant,
      );
    expect(await memos('스타벅스')).toEqual(['스타벅스 라떼']);
    expect(await memos('starbucks')).toEqual(['STARBUCKS 역삼']);
    expect(await memos('배달', [3])).toEqual(['치킨']);
    expect(await memos('  ')).toHaveLength(4);
  });

  test('메모 제안은 최근 메모 셋, 입력하면 그 글자를 포함하는 메모다', async () => {
    const db = testDb();
    await withMemos(db);
    expect(await memoSuggestions(db, '', 'expense')).toEqual(['택시', '편의점 커피', '점심 김밥']);
    expect(await memoSuggestions(db, '점심', 'expense')).toEqual(['점심 김밥', '점심 순대국']);
    // 입력한 그대로인 메모는 다시 제안하지 않는다
    expect(await memoSuggestions(db, '택시', 'expense')).toEqual([]);
    expect(await memoSuggestions(db, '', 'income')).toEqual([]);
  });

  test('이유·만족도가 빈 변동비 지출을 from부터 모으고, 몰아 붙이면 준 값만 채운다', async () => {
    const db = testDb();
    const coffee = await addTransaction(db, expense({ date: '2026-10-02' }));
    const lunch = await addTransaction(db, expense({ date: '2026-10-03', reasonTagId: 1 }));
    await addTransaction(
      db,
      expense({ date: '2026-10-03', reasonTagId: 1, satisfaction: 'neutral' }),
    );
    await addTransaction(db, expense({ date: '2026-09-30' }));
    await addTransaction(db, expense({ date: '2026-10-04', isFixed: true }));
    await addTransaction(db, expense({ type: 'income', categoryId: 12, date: '2026-10-04' }));
    expect((await untaggedExpenses(db, '2026-10-01')).map(t => t.id)).toEqual([lunch, coffee]);

    await tagExpenses(db, [coffee, lunch], { satisfaction: 'regret' });
    expect(await getTransaction(db, coffee)).toMatchObject({
      reasonTagId: null,
      satisfaction: 'regret',
    });
    expect(await getTransaction(db, lunch)).toMatchObject({
      reasonTagId: 1,
      satisfaction: 'regret',
    });
    expect((await untaggedExpenses(db, '2026-10-01')).map(t => t.id)).toEqual([coffee]);

    // 이미 있는 값은 덮지 않는다. lunch의 이유(1)는 그대로이고 coffee의 빈 이유만 채운다
    await tagExpenses(db, [coffee, lunch], { reasonTagId: 3 });
    expect((await getTransaction(db, coffee))?.reasonTagId).toBe(3);
    expect((await getTransaction(db, lunch))?.reasonTagId).toBe(1);
  });

  test('같은 메모에 마지막으로 고른 카테고리', async () => {
    const db = testDb();
    await withMemos(db);
    expect(await lastCategoryForMemo(db, '편의점 커피', 'expense')).toBe(2);
    expect(await lastCategoryForMemo(db, '없는 메모', 'expense')).toBeUndefined();
  });
});

describe('목록·예산·설정', () => {
  test('카테고리는 끝에 더하고 숨긴다', async () => {
    const db = testDb();
    await addCategory(db, 'expense', '반려동물');
    const added = (await allCategories(db)).find(c => c.name === '반려동물');
    expect(added).toMatchObject({
      type: 'expense',
      sortOrder: 11,
      hidden: false,
      isDefault: false,
    });
    await setCategoryHidden(db, added?.id ?? 0, true);
    expect((await allCategories(db)).find(c => c.name === '반려동물')?.hidden).toBe(true);
    expect(await categoryNameTaken(db, 'expense', '식비')).toBe(true);
    expect(await categoryNameTaken(db, 'income', '식비')).toBe(false);
  });

  test('예산은 그 달부터 적용하고 같은 달은 덮어쓴다', async () => {
    const db = testDb();
    await setBudget(db, '2026-09', 1200000, [{ categoryId: 1, amount: 300000 }]);
    await setBudget(db, '2026-10', 1000000, []);
    await setBudget(db, '2026-10', 1100000, []);
    expect((await allBudgets(db)).map(b => [b.effectiveFrom, b.total])).toEqual([
      ['2026-09', 1200000],
      ['2026-10', 1100000],
    ]);
  });

  test('할부는 고정비 항목과 모든 회차 거래를 함께 만든다. 나머지 원은 1회차에 붙는다(PRD 4.4)', async () => {
    const db = testDb();
    const id = await addInstallment(
      db,
      expense({
        amount: 100000,
        date: '2026-10-31',
        categoryId: 5,
        memo: 'TV',
        reasonTagId: 2,
        satisfaction: 'satisfied',
        merchant: '하이마트',
      }),
      { months: 3, name: 'TV' },
    );
    const [item] = await allFixedCosts(db);
    expect(item).toMatchObject({
      name: 'TV',
      amount: 33333,
      categoryId: 5,
      dayOfMonth: 31,
      installmentMonths: 3,
      installmentTotal: 100000,
      installmentStart: '2026-10',
    });
    expect(await getTransaction(db, id)).toMatchObject({
      amount: 33334,
      date: '2026-10-31',
      isFixed: true,
      fixedCostId: item.id,
      memo: 'TV',
      merchant: '하이마트',
    });
    // 2회차부터는 각 달의 결제일(없으면 말일)에 월 납부액. 태깅과 카드 원문은 1회차에만 있다
    const rounds = await filterTransactions(db, { from: '2026-11-01', to: '2026-12-31' });
    expect(
      rounds
        .map(
          ({ amount, date, isFixed, fixedCostId, memo, reasonTagId, satisfaction, merchant }) => ({
            amount,
            date,
            isFixed,
            fixedCostId,
            memo,
            reasonTagId,
            satisfaction,
            merchant,
          }),
        )
        .sort((a, b) => a.date.localeCompare(b.date)),
    ).toEqual(
      ['2026-11-30', '2026-12-31'].map(date => ({
        amount: 33333,
        date,
        isFixed: true,
        fixedCostId: item.id,
        memo: 'TV',
        reasonTagId: null,
        satisfaction: null,
        merchant: null,
      })),
    );
  });

  test('할부를 해지하면 오늘 뒤의 회차 거래를 지우고 지난 회차는 연결만 끊는다(PRD 4.4)', async () => {
    const db = testDb();
    await addInstallment(db, expense({ amount: 90000, date: '2026-10-10', categoryId: 5 }), {
      months: 3,
      name: 'TV',
    });
    const [item] = await allFixedCosts(db);
    await deleteFixedCost(db, item.id, '2026-11-10');
    const left = await filterTransactions(db, { from: '2026-10-01', to: '2026-12-31' });
    expect(left.map(tx => [tx.date, tx.isFixed, tx.fixedCostId]).sort()).toEqual([
      ['2026-10-10', true, null],
      ['2026-11-10', true, null],
    ]);
  });

  test('할부 진행은 오늘까지 날짜의 연결된 거래로 센다', async () => {
    const db = testDb();
    await addInstallment(db, expense({ amount: 90000, date: '2026-10-10', categoryId: 5 }), {
      months: 3,
      name: 'TV',
    });
    const [item] = await allFixedCosts(db);
    expect(await linkedPayments(db, [item.id], '2026-11-09')).toEqual([
      { fixedCostId: item.id, amount: 30000 },
    ]);
  });

  test('설정은 JSON으로 저장한다', async () => {
    const db = testDb();
    expect(await getSetting(db, 'model')).toBeUndefined();
    await setSetting(db, 'model', 'kanana-1.5-2.1b');
    await setSetting(db, 'model', 'qwen3.5-2b');
    expect(await getSetting(db, 'model')).toBe('qwen3.5-2b');
  });
});

describe('백업', () => {
  const withoutInstallment = ({
    installmentMonths: _m,
    installmentTotal: _t,
    installmentStart: _s,
    ...item
  }: Backup['fixedCosts'][number]) => item;

  async function filled() {
    const db = testDb();
    await addFixedCost(db, {
      name: '휴대폰 요금',
      amount: 55000,
      categoryId: 7,
      dayOfMonth: 21,
      paymentMethod: 'card',
    });
    await addTransaction(db, expense({ memo: '점심 순대국', reasonTagId: 2 }));
    await addTransaction(
      db,
      expense({ amount: 55000, categoryId: 7, isFixed: true, fixedCostId: 1, date: '2026-09-21' }),
    );
    // 카드 알림으로 저장한 거래(PRD 4.9)
    await addTransaction(
      db,
      expense({
        memo: '스타벅스',
        merchant: '스타벅스 역삼점',
        suggestedCategoryId: 2,
        suggestionSource: 'llm',
      }),
    );
    await addInstallment(db, expense({ amount: 1200000, date: '2026-09-10', categoryId: 5 }), {
      months: 12,
      name: '쇼핑 할부',
    });
    await setBudget(db, '2026-09', 1200000, [{ categoryId: 1, amount: 300000 }]);
    await saveRetrospective(db, {
      kind: 'monthly',
      periodStart: '2026-09-01',
      periodEnd: '2026-09-30',
      facts: { kind: 'monthly', period: '9월', groups: [] },
      output: {
        headline: '{total.variable}',
        insights: [
          { about: 'total', text: 'a' },
          { about: 'total', text: 'b' },
        ],
        suggestion: '다음 달에는 확인해 보세요.',
      },
      modelId: 'qwen3.5-2b',
      promptVersion: 'v4',
    });
    return db;
  }

  test('내보낸 파일을 다른 기기에 가져오면 기록과 고정비 연결이 같다', async () => {
    const source = await filled();
    const backup = parseBackup(JSON.stringify(await exportBackup(source)));
    // 12개월 할부는 회차 거래 12개다
    expect(backupSummary(backup)).toEqual({ transactions: 15, fixedCosts: 2, retrospectives: 1 });
    expect(backup.fixedCosts[1]).toMatchObject({
      installmentMonths: 12,
      installmentTotal: 1200000,
    });
    expect(backup.transactions[2]).toMatchObject({
      merchant: '스타벅스 역삼점',
      suggestionSource: 'llm',
    });

    const target = testDb();
    await addTransaction(target, expense({ memo: '사라질 기록' }));
    await importBackup(target, backup);
    const again = await exportBackup(target);
    expect({ ...again, exportedAt: '' }).toEqual({ ...backup, exportedAt: '' });
    expect((await allFixedCosts(target))[0].name).toBe('휴대폰 요금');
  });

  test('옛 백업에 겹친 카테고리 이름이 있으면 뒤에 id를 붙여 넣는다', async () => {
    const backup = await exportBackup(await filled());
    const copy = { ...backup.categories[0], id: 999, sortOrder: 999 };
    backup.categories.push(copy);
    const target = testDb();
    await importBackup(target, backup);
    const names = (await exportBackup(target)).categories.map(c => c.name);
    expect(names).toContain(`${copy.name} (999)`);
  });

  test('같은 이름의 카테고리는 DB가 막고 화면이 알릴 수 있는 오류다', async () => {
    const db = testDb();
    const error = await addCategory(db, 'expense', '식비').catch((e: unknown) => e);
    expect(isDuplicateName(error)).toBe(true);
  });

  test('옛 백업의 숨긴(해지한) 고정비 항목은 넣지 않고 연결된 거래는 고정비로 남긴다', async () => {
    const backup = await exportBackup(await filled());
    backup.fixedCosts[0] = { ...backup.fixedCosts[0], hidden: true };
    const target = testDb();
    await importBackup(target, backup);
    expect((await allFixedCosts(target)).map(f => f.name)).not.toContain('휴대폰 요금');
    const phone = (await exportBackup(target)).transactions.find(t => t.amount === 55000);
    expect(phone).toMatchObject({ isFixed: true, fixedCostId: null });
  });

  test('다른 파일, 다른 버전, 깨진 기록을 알린다', async () => {
    const backup = await exportBackup(await filled());
    expect(() => parseBackup('not json')).toThrow(new BackupError('JSON 파일이 아니에요'));
    expect(() => parseBackup('{"app":"other"}')).toThrow('Spend Back 백업 파일이 아니에요');
    expect(() => parseBackup(JSON.stringify({ ...backup, version: 4 }))).toThrow(
      '지원하지 않는 백업 버전이에요',
    );
    const broken = {
      ...backup,
      transactions: backup.transactions.map(tx => ({ ...tx, categoryId: 99 })),
    };
    expect(() => parseBackup(JSON.stringify(broken))).toThrow('백업의 기록이 올바르지 않아요');
    const suggested = {
      ...backup,
      transactions: backup.transactions.map(tx => ({ ...tx, suggestedCategoryId: 99 })),
    };
    expect(() => parseBackup(JSON.stringify(suggested))).toThrow('백업의 기록이 올바르지 않아요');
  });

  test('주간 회고를 뺀 2026-10-05 전 백업의 주간 회고는 읽고 버린다', async () => {
    const backup = await exportBackup(await filled());
    const monthly = backup.retrospectives[0];
    const weekly = {
      ...monthly,
      id: monthly.id + 1,
      kind: 'weekly',
      periodStart: '2026-09-21',
      periodEnd: '2026-09-27',
      facts: { ...monthly.facts, kind: 'weekly' },
    };
    const read = parseBackup(
      JSON.stringify({ ...backup, retrospectives: [...backup.retrospectives, weekly] }),
    );
    expect(read.retrospectives).toEqual(backup.retrospectives);
  });

  test('앱이 저장할 수 없는 0원 총예산은 받지 않는다', async () => {
    const backup = await exportBackup(await filled());
    expect(backup.budgets.length).toBeGreaterThan(0);
    const zero = { ...backup, budgets: backup.budgets.map(b => ({ ...b, total: 0 })) };
    expect(() => parseBackup(JSON.stringify(zero))).toThrow(BackupError);
  });

  test('버전 1 파일은 가맹점과 추천값이 없는 것으로 읽는다', async () => {
    const backup = await exportBackup(await filled());
    const v1 = {
      ...backup,
      version: 1,
      transactions: backup.transactions.map(
        ({ merchant: _m, suggestedCategoryId: _c, suggestionSource: _s, ...tx }) => tx,
      ),
      fixedCosts: backup.fixedCosts.map(withoutInstallment),
    };
    const read = parseBackup(JSON.stringify(v1));
    expect(read.version).toBe(3);
    expect(read.transactions[2]).toMatchObject({
      merchant: null,
      suggestedCategoryId: null,
      suggestionSource: null,
    });
  });

  test('버전 2 파일은 고정비에 할부가 없는 것으로 읽는다', async () => {
    const backup = await exportBackup(await filled());
    const v2 = { ...backup, version: 2, fixedCosts: backup.fixedCosts.map(withoutInstallment) };
    const read = parseBackup(JSON.stringify(v2));
    expect(read.version).toBe(3);
    expect(read.fixedCosts[1]).toMatchObject({
      installmentMonths: null,
      installmentTotal: null,
      installmentStart: null,
    });
  });

  test('옛 버전 파일도 거래·고정비가 목록이 아니거나 없으면 받지 않는다(전체 교체로 기록을 지우지 않게)', async () => {
    const backup = await exportBackup(await filled());
    for (const version of [1, 2]) {
      for (const broken of [{ transactions: 'oops' }, { fixedCosts: undefined }]) {
        expect(() => parseBackup(JSON.stringify({ ...backup, version, ...broken }))).toThrow(
          '백업의 기록이 올바르지 않아요',
        );
      }
    }
  });

  test('가져오면 카드 알림 대기열의 추천과 짝을 비워 새 기록으로 다시 정한다', async () => {
    const db = testDb();
    await db.insert(cardInbox).values({
      fingerprint: 'a',
      app: 'card',
      kind: 'cancel',
      title: '',
      text: '',
      postedAt: 0,
      suggestedCategoryId: 12,
      suggestionSource: 'llm',
      suggestedAt: 1,
      pairedTransactionId: 1,
    });
    await importBackup(db, await exportBackup(await filled()));
    expect(await db.select().from(cardInbox)).toEqual([
      expect.objectContaining({
        status: 'pending',
        suggestedCategoryId: null,
        suggestionSource: null,
        suggestedAt: null,
        pairedTransactionId: null,
      }),
    ]);
  });

  test('가져오다 실패하면 기존 기록이 그대로 남는다', async () => {
    const db = await filled();
    const before = await exportBackup(db);
    const backup = { ...before, transactions: [...before.transactions, before.transactions[0]] };
    // 같은 id가 둘이라 넣다가 실패한다
    await expect(importBackup(db, backup)).rejects.toThrow();
    expect({ ...(await exportBackup(db)), exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
  });
});
