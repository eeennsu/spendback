import { and, asc, eq, gt, isNotNull, max } from 'drizzle-orm';

import type { Db } from '.';
import { type CategoryColor, type CategoryIcon, moveColor } from '../domain/categoryLook';
import { addMonths } from '../domain/date';
import { paymentDate, splitInstallment } from '../domain/fixedCost';
import { categories, fixedCosts, reasonTags, transactions } from './schema';
import { type TransactionInput, type Writer, addTransaction } from './transactions';

/**
 * 사용자가 편집하는 목록: 카테고리, 이유 태그, 고정비 항목(PRD 4.2, 4.4).
 * 카테고리와 이유 태그는 지우지 않고 숨긴다. 과거 거래와 집계, 회고의 이름이 그대로 남는다. 고정비 항목은 해지하면
 * 지운다(연결된 거래는 고정비로 남는다)
 */

export type CategoryRow = typeof categories.$inferSelect;
export type ReasonTagRow = typeof reasonTags.$inferSelect;
export type FixedCostRow = typeof fixedCosts.$inferSelect;

/** 숨긴 것까지 모두. 이름 지도와 편집 화면이 쓴다 */
export function allCategories(db: Writer) {
  return db.select().from(categories).orderBy(asc(categories.type), asc(categories.sortOrder));
}

export function allReasonTags(db: Db) {
  return db.select().from(reasonTags).orderBy(asc(reasonTags.sortOrder));
}

export function allFixedCosts(db: Db) {
  return db.select().from(fixedCosts).orderBy(asc(fixedCosts.sortOrder));
}

export async function addCategory(db: Db, type: CategoryRow['type'], name: string) {
  const row = await db
    .select({ last: max(categories.sortOrder) })
    .from(categories)
    .where(eq(categories.type, type))
    .get();
  await db.insert(categories).values({ type, name, sortOrder: (row?.last ?? -1) + 1 });
}

export function renameCategory(db: Db, id: number, name: string) {
  return db.update(categories).set({ name }).where(eq(categories.id, id));
}

export function setCategoryHidden(db: Db, id: number, hidden: boolean) {
  return db.update(categories).set({ hidden }).where(eq(categories.id, id));
}

/** 색을 옮긴다. 읽기와 쓰기를 한 트랜잭션에 묶고, moveColor가 던지면(수입 등) 아무것도 쓰지 않는다 */
export function setCategoryColor(db: Db, id: number, color: CategoryColor | null) {
  return db.transaction(async tx => {
    for (const change of moveColor(await allCategories(tx), id, color)) {
      await tx.update(categories).set({ color: change.color }).where(eq(categories.id, change.id));
    }
  });
}

export function setCategoryIcon(db: Db, id: number, icon: CategoryIcon | null) {
  return db.update(categories).set({ icon }).where(eq(categories.id, id));
}

export async function addReasonTag(db: Db, name: string) {
  const row = await db
    .select({ last: max(reasonTags.sortOrder) })
    .from(reasonTags)
    .get();
  await db.insert(reasonTags).values({ name, sortOrder: (row?.last ?? -1) + 1 });
}

export function renameReasonTag(db: Db, id: number, name: string) {
  return db.update(reasonTags).set({ name }).where(eq(reasonTags.id, id));
}

export function setReasonTagHidden(db: Db, id: number, hidden: boolean) {
  return db.update(reasonTags).set({ hidden }).where(eq(reasonTags.id, id));
}

export type FixedCostInput = Pick<
  FixedCostRow,
  'name' | 'amount' | 'categoryId' | 'dayOfMonth' | 'paymentMethod'
>;

async function nextFixedCostOrder(db: Writer) {
  const row = await db
    .select({ last: max(fixedCosts.sortOrder) })
    .from(fixedCosts)
    .get();
  return (row?.last ?? -1) + 1;
}

export async function addFixedCost(db: Db, input: FixedCostInput) {
  await db.insert(fixedCosts).values({ ...input, sortOrder: await nextFixedCostOrder(db) });
}

export type InstallmentPlan = { months: number; name: string };

/**
 * 할부를 시작한다(PRD 4.4). 산 날의 지출(input, 금액은 총액)로 할부 항목과 2회차부터의 거래를 만들고, 그 항목에 연결한
 * 1회차 거래 입력을 돌려준다. 산 날이 1회차라 결제일은 산 날의 일이다. 1회차는 부르는 쪽이 같은 트랜잭션 안에서 넣는다
 */
export async function startInstallment(
  db: Writer,
  input: TransactionInput,
  plan: InstallmentPlan,
): Promise<TransactionInput> {
  const { monthly, first } = splitInstallment(input.amount, plan.months);
  const [item] = await db
    .insert(fixedCosts)
    .values({
      name: plan.name,
      amount: monthly,
      categoryId: input.categoryId,
      dayOfMonth: Number(input.date.slice(8)),
      paymentMethod: input.paymentMethod ?? null,
      installmentMonths: plan.months,
      installmentTotal: input.amount,
      installmentStart: input.date.slice(0, 7),
      sortOrder: await nextFixedCostOrder(db),
    })
    .returning({ id: fixedCosts.id });
  const start = input.date.slice(0, 7);
  const day = Number(input.date.slice(8));
  // 태깅은 그 회차 날짜가 되어 묻고, 카드 원문은 산 결제의 것이라 1회차에만 둔다(취소 짝짓기)
  for (let round = 2; round <= plan.months; round++) {
    await addTransaction(db, {
      ...input,
      amount: monthly,
      date: paymentDate(day, addMonths(start, round - 1)),
      isFixed: true,
      fixedCostId: item.id,
      reasonTagId: null,
      satisfaction: null,
      merchant: null,
      suggestedCategoryId: null,
      suggestionSource: null,
    });
  }
  return { ...input, amount: first, isFixed: true, fixedCostId: item.id };
}

/** 할부 항목과 1회차 거래를 함께 만든다. 거래 id를 돌려준다 */
export function addInstallment(db: Db, input: TransactionInput, plan: InstallmentPlan) {
  return db.transaction(async tx => addTransaction(tx, await startInstallment(tx, input, plan)));
}

export function updateFixedCost(db: Db, id: number, input: FixedCostInput) {
  return db.update(fixedCosts).set(input).where(eq(fixedCosts.id, id));
}

/**
 * 항목을 지우고 연결된 거래의 연결만 끊는다. 거래는 고정비로 남아 지난 기록과 집계가 그대로다.
 * 할부는 오늘 뒤의 회차 거래를 함께 지운다(PRD 4.4). 아직 내지 않을 돈이다
 */
async function removeFixedCost(tx: Writer, id: number, today: string) {
  const item = await tx
    .select({ start: fixedCosts.installmentStart })
    .from(fixedCosts)
    .where(eq(fixedCosts.id, id))
    .get();
  if (item?.start) {
    await tx
      .delete(transactions)
      .where(and(eq(transactions.fixedCostId, id), gt(transactions.date, today)));
  }
  await tx.update(transactions).set({ fixedCostId: null }).where(eq(transactions.fixedCostId, id));
  await tx.delete(fixedCosts).where(eq(fixedCosts.id, id));
}

/** 해지는 영구 삭제다(PRD 4.4, 2026-11-28 결정). 되돌리려면 항목을 다시 만든다 */
export function deleteFixedCost(db: Db, id: number, today: string) {
  return db.transaction(tx => removeFixedCost(tx, id, today));
}

/** 산 결제가 취소된 할부는 남은 회차가 없어 지운다. 매달 내는 고정비는 한 번 취소돼도 남긴다 */
export async function removeInstallment(db: Writer, id: number, today: string) {
  const item = await db
    .select({ id: fixedCosts.id })
    .from(fixedCosts)
    .where(and(eq(fixedCosts.id, id), isNotNull(fixedCosts.installmentStart)))
    .get();
  if (item) await removeFixedCost(db, id, today);
}

/** DB의 이름 고유 인덱스(0008)에 걸린 쓰기 오류인가. 화면은 "같은 이름이 있어요"로 알린다 */
export function isDuplicateName(error: unknown): boolean {
  // drizzle은 드라이버 오류를 "Failed query"로 감싸고 원래 오류를 cause에 둔다
  for (let e = error, depth = 0; e != null && depth < 5; depth++) {
    if (/UNIQUE constraint failed/i.test(String((e as { message?: string }).message ?? e)))
      return true;
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}

/** 이름이 같은 항목이 이미 있는가. 같은 종류(지출·수입) 안에서만 본다 */
export async function categoryNameTaken(db: Db, type: CategoryRow['type'], name: string) {
  const row = await db
    .select({ id: categories.id })
    .from(categories)
    .where(and(eq(categories.type, type), eq(categories.name, name)))
    .get();
  return row !== undefined;
}
