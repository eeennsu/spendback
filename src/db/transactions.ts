import { and, asc, desc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from 'drizzle-orm';

import type { Db } from '.';
import { transactions } from './schema';

export type TransactionRow = typeof transactions.$inferSelect;
/** db나 그 트랜잭션. 다른 기록과 함께 한 트랜잭션으로 쓸 때 트랜잭션을 준다(카드 알림 저장) */
export type Writer = Db | Parameters<Parameters<Db['transaction']>[0]>[0];
export type TransactionInput = Omit<
  typeof transactions.$inferInsert,
  'id' | 'createdAt' | 'updatedAt'
>;

/** 지출만 받는 필드(PRD 4.1). 수입이면 비운다 */
function normalize(input: TransactionInput): TransactionInput {
  if (input.type === 'expense') {
    return { ...input, fixedCostId: input.isFixed ? (input.fixedCostId ?? null) : null };
  }
  return {
    ...input,
    reasonTagId: null,
    satisfaction: null,
    isFixed: false,
    fixedCostId: null,
  };
}

export async function addTransaction(db: Writer, input: TransactionInput) {
  const [row] = await db
    .insert(transactions)
    .values(normalize(input))
    .returning({ id: transactions.id });
  return row.id;
}

export function updateTransaction(db: Db, id: number, input: TransactionInput) {
  return db.update(transactions).set(normalize(input)).where(eq(transactions.id, id));
}

export function deleteTransaction(db: Writer, id: number) {
  return db.delete(transactions).where(eq(transactions.id, id));
}

export function getTransaction(db: Db, id: number) {
  return db.select().from(transactions).where(eq(transactions.id, id)).get();
}

/** 고정비 항목에 연결된 오늘까지의 거래 금액(할부 진행, PRD 4.4). 미리 만든 오늘 뒤의 회차는 아직 낸 돈이 아니다 */
export function linkedPayments(db: Db, fixedCostIds: number[], today: string) {
  return db
    .select({ fixedCostId: transactions.fixedCostId, amount: transactions.amount })
    .from(transactions)
    .where(and(inArray(transactions.fixedCostId, fixedCostIds), lte(transactions.date, today)));
}

/** 날짜 범위(양 끝 포함)의 거래. 최근 날짜 먼저, 같은 날은 나중에 쓴 것 먼저 */
export function transactionsBetween(db: Db, from: string, to: string) {
  return db
    .select()
    .from(transactions)
    .where(and(gte(transactions.date, from), lte(transactions.date, to)))
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id));
}

export type HistoryFilter = {
  from: string;
  to: string;
  type?: 'expense' | 'income';
  categoryIds?: number[];
  reasonTagIds?: number[];
  /** 검색어. 메모나 가맹점에 들었거나, 카테고리가 textCategoryIds 중 하나면 맞는다. 영문 대소문자는 가리지 않는다 */
  text?: string;
  /** 이름에 검색어가 든 카테고리. 이름은 화면이 들고 있어 화면이 고른다 */
  textCategoryIds?: number[];
};

/** 검색어 조건. 비면 거르지 않는다 */
function textMatch(text: string | undefined, categoryIds: number[] = []) {
  const query = text?.trim().toLowerCase();
  if (!query) return undefined;
  const contains = (column: typeof transactions.memo | typeof transactions.merchant) =>
    sql`instr(lower(coalesce(${column}, '')), ${query}) > 0`;
  return or(
    contains(transactions.memo),
    contains(transactions.merchant),
    categoryIds.length ? inArray(transactions.categoryId, categoryIds) : undefined,
  );
}

/** 내역 필터와 검색(PRD 4.5). 비운 조건은 거르지 않는다 */
export function filterTransactions(db: Db, filter: HistoryFilter) {
  return db
    .select()
    .from(transactions)
    .where(
      and(
        gte(transactions.date, filter.from),
        lte(transactions.date, filter.to),
        filter.type ? eq(transactions.type, filter.type) : undefined,
        filter.categoryIds?.length
          ? inArray(transactions.categoryId, filter.categoryIds)
          : undefined,
        filter.reasonTagIds?.length
          ? inArray(transactions.reasonTagId, filter.reasonTagIds)
          : undefined,
        textMatch(filter.text, filter.textCategoryIds),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id));
}

/** 홈의 최근 지출. 오늘 뒤의 날짜로 미리 적은 지출은 아직 쓰지 않아 뺀다(today를 주면) */
export function recentExpenses(db: Db, limit = 5, today?: string) {
  return db
    .select()
    .from(transactions)
    .where(and(eq(transactions.type, 'expense'), today ? lte(transactions.date, today) : undefined))
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id))
    .limit(limit);
}

/**
 * 이유나 만족도가 빈 변동비 지출(PRD 4.5 몰아 고르기). 회고가 둘을 변동비에서만 쓰므로 고정비는 뺀다. 최근 날짜 먼저
 */
export function untaggedExpenses(db: Db, from: string, today?: string) {
  return db
    .select()
    .from(transactions)
    .where(
      and(
        eq(transactions.type, 'expense'),
        eq(transactions.isFixed, false),
        gte(transactions.date, from),
        // 미리 적은 지출은 아직 쓰지 않아 이유·만족도를 묻지 않는다
        today ? lte(transactions.date, today) : undefined,
        or(isNull(transactions.reasonTagId), isNull(transactions.satisfaction)),
      ),
    )
    .orderBy(desc(transactions.date), desc(transactions.createdAt), desc(transactions.id));
}

/**
 * 여러 지출에 이유·만족도를 한 번에 붙인다(PRD 4.5). 비어 있는 칸만 채운다: 주지 않은 값과 이미 있는 값은 그대로 둔다
 */
export function tagExpenses(
  db: Db,
  ids: number[],
  tags: Partial<Pick<TransactionRow, 'reasonTagId' | 'satisfaction'>>,
) {
  return db.transaction(async tx => {
    if (tags.reasonTagId !== undefined)
      await tx
        .update(transactions)
        .set({ reasonTagId: tags.reasonTagId })
        .where(and(inArray(transactions.id, ids), isNull(transactions.reasonTagId)));
    if (tags.satisfaction !== undefined)
      await tx
        .update(transactions)
        .set({ satisfaction: tags.satisfaction })
        .where(and(inArray(transactions.id, ids), isNull(transactions.satisfaction)));
  });
}

/** 가장 이른 거래의 날짜. 회고의 비교 기준과 무지출일 계산에 쓴다(PRD 4.6). 기록이 없으면 undefined */
export async function firstRecordDate(db: Db) {
  const row = await db
    .select({ date: transactions.date })
    .from(transactions)
    .orderBy(asc(transactions.date))
    .limit(1)
    .get();
  return row?.date;
}

/** 가장 늦은 거래의 날짜. 미리 적은 오늘 뒤의 기록이 있으면 내역이 그 달까지 넘어간다. 기록이 없으면 undefined */
export async function lastRecordDate(db: Db) {
  const row = await db
    .select({ date: transactions.date })
    .from(transactions)
    .orderBy(desc(transactions.date))
    .limit(1)
    .get();
  return row?.date;
}

/** 회고 목록용. 지출의 날짜와 고정비 여부만 읽는다 */
export function expenseDays(db: Db) {
  return db
    .select({ date: transactions.date, isFixed: transactions.isFixed })
    .from(transactions)
    .where(eq(transactions.type, 'expense'))
    .orderBy(asc(transactions.date));
}

/**
 * 메모 제안(docs/DESIGN.md 4.3). 칸이 비면 최근 메모, 입력하면 그 글자를 포함하는 과거 메모 중 최근 것을 limit개까지.
 * 같은 메모는 한 번만 나온다
 */
export async function memoSuggestions(db: Db, text: string, type: 'expense' | 'income', limit = 3) {
  const query = text.trim();
  const rows = await db
    .select({ memo: transactions.memo, last: sql<number>`max(${transactions.createdAt})` })
    .from(transactions)
    .where(
      and(
        eq(transactions.type, type),
        isNotNull(transactions.memo),
        ne(transactions.memo, ''),
        query ? sql`instr(${transactions.memo}, ${query}) > 0` : undefined,
        // 입력한 그대로인 메모는 제안할 필요가 없다
        query ? ne(transactions.memo, query) : undefined,
      ),
    )
    .groupBy(transactions.memo)
    .orderBy(desc(sql`max(${transactions.createdAt})`))
    .limit(limit);
  return rows.flatMap(row => (row.memo ? [row.memo] : []));
}

/** 같은 메모에 마지막으로 고른 카테고리(PRD 4.1). 없으면 undefined */
export async function lastCategoryForMemo(db: Db, memo: string, type: 'expense' | 'income') {
  const row = await db
    .select({ categoryId: transactions.categoryId })
    .from(transactions)
    .where(and(eq(transactions.type, type), eq(transactions.memo, memo)))
    .orderBy(desc(transactions.createdAt), desc(transactions.id))
    .limit(1)
    .get();
  return row?.categoryId;
}
