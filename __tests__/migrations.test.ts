import { DatabaseSync } from 'node:sqlite';

import migrations from '../src/db/migrations/migrations';
import { defaultLook } from '../src/domain/categoryLook';

/**
 * drizzle-kit이 만든 SQL과 손으로 쓴 기본값(0001_seed.sql)이 순서대로 적용되는지 Node 내장 SQLite로 확인한다.
 * 앱은 같은 SQL을 op-sqlite로 적용한다(src/db/index.ts). `--> statement-breakpoint`는 SQL 주석이라 파일째 실행된다.
 */
function migrated() {
  const db = new DatabaseSync(':memory:');
  for (const sql of Object.values(migrations.migrations)) db.exec(sql);
  return db;
}

const names = (db: DatabaseSync, query: string) =>
  db
    .prepare(query)
    .all()
    .map(row => row.name);

test('기본 카테고리와 이유 태그가 PRD 4.2와 같다', () => {
  const db = migrated();
  expect(
    names(db, "SELECT name FROM categories WHERE type = 'expense' ORDER BY sort_order"),
  ).toEqual([
    '식비',
    '카페·간식',
    '배달',
    '교통',
    '쇼핑',
    '생활',
    '주거·통신',
    '문화·여가',
    '의료·건강',
    '경조사·선물',
    '기타',
  ]);
  expect(
    names(db, "SELECT name FROM categories WHERE type = 'income' ORDER BY sort_order"),
  ).toEqual(['급여', '부수입', '기타']);
  expect(names(db, 'SELECT name FROM reason_tags ORDER BY sort_order')).toEqual([
    '필요',
    '충동',
    '보상·스트레스',
    '약속·사교',
    '습관',
    '선물',
  ]);
});

test('고정비 항목에는 고정비 거래만 연결된다(PRD 7장)', () => {
  const db = migrated();
  db.exec(`INSERT INTO fixed_costs (name, amount, category_id, day_of_month, sort_order, created_at, updated_at)
    VALUES ('월세', 500000, 7, 25, 0, 0, 0)`);
  const insert = (isFixed: number) =>
    db.exec(`INSERT INTO transactions (type, amount, date, category_id, is_fixed, fixed_cost_id, created_at, updated_at)
      VALUES ('expense', 500000, '2026-09-25', 7, ${isFixed}, 1, 0, 0)`);
  expect(() => insert(0)).toThrow(/CHECK constraint failed/);
  expect(() => insert(1)).not.toThrow();
});

test('카드 알림: 거래에 가맹점과 추천값을 남기고, 대기열은 같은 알림을 두 번 받지 않는다(PRD 4.9)', () => {
  const db = migrated();
  db.exec(`INSERT INTO transactions (type, amount, date, category_id, merchant, suggested_category_id,
      suggestion_source, created_at, updated_at)
    VALUES ('expense', 4500, '2026-10-03', 2, '스타벅스 역삼점', 2, 'llm', 0, 0)`);
  const insert = () =>
    db.exec(`INSERT INTO card_inbox (fingerprint, app, kind, title, text, posted_at, created_at)
      VALUES ('a', 'com.android.shell', 'approval', '테스트카드', '승인 …', 0, 0)`);
  insert();
  expect(db.prepare('SELECT status FROM card_inbox').get()).toEqual({ status: 'pending' });
  expect(insert).toThrow(/UNIQUE constraint failed/);
});

test('0005는 주간 회고만 지운다(PRD 13장 2026-10-05)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  const at = all.findIndex(sql => sql.includes("WHERE `kind` = 'weekly'"));
  for (const sql of all.slice(0, at)) db.exec(sql);
  const insert = db.prepare(
    "INSERT INTO retrospectives (kind, period_start, period_end, facts, output, model_id, prompt_version, created_at) VALUES (?, '2026-09-01', '2026-09-30', '{}', '{}', 'qwen3.5-2b', 'v5', 0)",
  );
  insert.run('weekly');
  insert.run('monthly');
  db.exec(all[at]);
  expect(names(db, 'SELECT kind AS name FROM retrospectives')).toEqual(['monthly']);
});

test('해지해 숨긴 고정비 항목은 지우고 연결된 거래는 고정비로 남긴다(0007)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 7)) db.exec(sql);
  db.exec(`INSERT INTO fixed_costs (name, amount, category_id, day_of_month, sort_order, hidden, created_at, updated_at)
    VALUES ('헬스장', 50000, 9, 1, 0, 1, 0, 0), ('월세', 500000, 7, 25, 1, 0, 0, 0)`);
  db.exec(`INSERT INTO transactions (type, amount, date, category_id, is_fixed, fixed_cost_id, created_at, updated_at)
    VALUES ('expense', 50000, '2026-09-01', 9, 1, 1, 0, 0), ('expense', 500000, '2026-09-25', 7, 1, 2, 0, 0)`);
  db.exec(all[7]);
  expect(names(db, 'SELECT name FROM fixed_costs')).toEqual(['월세']);
  expect(db.prepare('SELECT is_fixed, fixed_cost_id FROM transactions ORDER BY id').all()).toEqual([
    { is_fixed: 1, fixed_cost_id: null },
    { is_fixed: 1, fixed_cost_id: 2 },
  ]);
});

test('겹친 카테고리 · 이유 태그 이름은 뒤에 id를 붙여 가른 뒤 같은 이름을 막는다(0008)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 8)) db.exec(sql);
  db.exec(
    `INSERT INTO categories (id, type, name, sort_order) VALUES (100, 'expense', '식비', 99)`,
  );
  db.exec(`INSERT INTO categories (id, type, name, sort_order) VALUES (101, 'income', '식비', 99)`);
  db.exec(`INSERT INTO reason_tags (id, name, sort_order) VALUES (100, '충동', 99)`);
  db.exec(all[8]);
  expect(names(db, "SELECT name FROM categories WHERE name LIKE '식비%' ORDER BY id")).toEqual([
    '식비',
    '식비 (100)',
    '식비',
  ]);
  expect(names(db, "SELECT name FROM reason_tags WHERE name LIKE '충동%' ORDER BY id")).toEqual([
    '충동',
    '충동 (100)',
  ]);
  expect(() =>
    db.exec(`INSERT INTO categories (type, name, sort_order) VALUES ('expense', '식비', 100)`),
  ).toThrow(/UNIQUE constraint failed/);
});

test('기본 카테고리의 색과 아이콘은 defaultLook과 같다(0009)', () => {
  const db = migrated();
  const rows = db.prepare('SELECT type, name, is_default, color, icon FROM categories').all();
  expect(rows).toHaveLength(14);
  // 시드 이름 오타는 SQL과 defaultLook이 같이 틀려도 위 비교로는 안 잡히므로 개수도 본다
  expect(rows.filter(r => r.color !== null)).toHaveLength(7);
  expect(rows.filter(r => r.icon !== null)).toHaveLength(14);
  for (const row of rows) {
    const { color, icon } = defaultLook({
      type: row.type as 'expense' | 'income',
      name: row.name as string,
      isDefault: row.is_default === 1,
    });
    expect({ color: row.color, icon: row.icon }).toEqual({ color, icon });
  }
});

test('이름을 바꾼 것 · 옮겨 온 것은 비우고 숨긴 카테고리도 색을 갖는다(0009)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 9)) db.exec(sql);
  db.exec("UPDATE categories SET name = '밥' WHERE name = '식비'");
  db.exec("INSERT INTO categories (type, name, sort_order) VALUES ('expense', '💰 개인 용돈', 99)");
  db.exec("UPDATE categories SET hidden = 1 WHERE name = '생활'");
  db.exec(all[9]);
  const look = (name: string) =>
    db.prepare('SELECT color, icon FROM categories WHERE name = ?').get(name);
  expect(look('밥')).toEqual({ color: null, icon: null });
  expect(look('💰 개인 용돈')).toEqual({ color: null, icon: null });
  expect(look('생활')).toEqual({ color: 6, icon: 'shopping-basket' });
});

test('같은 색을 두 카테고리에 넣을 수 없다(0009)', () => {
  const db = migrated();
  expect(() => db.exec("UPDATE categories SET color = 1 WHERE name = '배달'")).toThrow(
    /UNIQUE constraint failed/,
  );
});

test('0008이 이름을 바꾼 겹친 기본 카테고리는 비우고 먼저 만든 것만 채운다(0009)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 8)) db.exec(sql);
  db.exec(
    "INSERT INTO categories (id, type, name, sort_order, is_default) VALUES (100, 'expense', '식비', 99, 1)",
  );
  db.exec(all[8]);
  db.exec(all[9]);
  const look = (name: string) =>
    db.prepare('SELECT color, icon FROM categories WHERE name = ?').get(name);
  expect(look('식비')).toEqual({ color: 1, icon: 'utensils' });
  expect(look('식비 (100)')).toEqual({ color: null, icon: null });
});

test('최근 3개월 지출 상위 7개 지출 카테고리가 색을 다시 나눠 갖는다(0010)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 10)) db.exec(sql);
  const add = (name: string, hidden = 0) =>
    Number(
      db
        .prepare(
          "INSERT INTO categories (type, name, sort_order, hidden) VALUES ('expense', ?, 50, ?)",
        )
        .run(name, hidden).lastInsertRowid,
    );
  const idOf = (name: string) =>
    Number((db.prepare('SELECT id FROM categories WHERE name = ?').get(name) as { id: number }).id);
  const spend = (
    categoryId: number,
    amount: number,
    when = "date('now', 'localtime')",
    type = 'expense',
  ) =>
    db.exec(
      `INSERT INTO transactions (type, amount, date, category_id, created_at, updated_at) VALUES ('${type}', ${amount}, ${when}, ${categoryId}, 0, 0)`,
    );
  // 편한가계부에서 옮겨 온 카테고리 8개(하나는 숨김), 순위는 금액 순
  const moved = ['데이트', '친구', '개인 용돈', '회사 식비', '구독', '선물', '병원', '미용'];
  moved.forEach((name, i) => spend(add(name, name === '선물' ? 1 : 0), 1000 - i * 100));
  // 시드 식비(색 1)는 3위 금액이라 상위 7개에 들어 색을 그대로 둔다
  spend(idOf('식비'), 850);
  // 3개월보다 오래된 지출과 수입 거래는 순위에 들지 않는다
  spend(idOf('교통'), 99999, "date('now', 'localtime', '-4 months')");
  spend(idOf('급여'), 99999, "date('now', 'localtime')", 'income');
  db.exec(all[10]);
  const color = (name: string) =>
    (
      db.prepare('SELECT color FROM categories WHERE name = ?').get(name) as {
        color: number | null;
      }
    ).color;
  expect(color('식비')).toBe(1);
  // 색이 없던 것은 남는 색 2~7을 순위대로 받는다. 숨긴 카테고리도 받는다
  expect(['데이트', '친구', '개인 용돈', '회사 식비', '구독', '선물'].map(color)).toEqual([
    2, 3, 4, 5, 6, 7,
  ]);
  expect(color('병원')).toBeNull();
  expect(color('미용')).toBeNull();
  expect(color('교통')).toBeNull();
  expect(color('카페·간식')).toBeNull();
  expect(color('급여')).toBeNull();
  const temp = db.prepare("SELECT name FROM sqlite_temp_master WHERE type = 'table'").all();
  expect(temp).toEqual([]);
});

test('최근 3개월에 지출이 없으면 0009의 색을 그대로 둔다(0010)', () => {
  const db = new DatabaseSync(':memory:');
  const all = Object.values(migrations.migrations);
  for (const sql of all.slice(0, 10)) db.exec(sql);
  const before = db.prepare('SELECT id, color FROM categories ORDER BY id').all();
  db.exec(all[10]);
  expect(db.prepare('SELECT id, color FROM categories ORDER BY id').all()).toEqual(before);
});
