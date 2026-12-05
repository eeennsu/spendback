import {
  anchorLook,
  asColor,
  colorOwners,
  defaultLook,
  moveColor,
} from '../src/domain/categoryLook';

const seed = (type: 'expense' | 'income', name: string) =>
  defaultLook({ type, name, isDefault: true });

test('시드 14개의 기본 색과 아이콘', () => {
  expect(seed('expense', '식비')).toEqual({ color: 1, icon: 'utensils' });
  expect(seed('expense', '카페·간식')).toEqual({ color: 7, icon: 'coffee' });
  expect(seed('expense', '배달')).toEqual({ color: 3, icon: 'bike' });
  expect(seed('expense', '교통')).toEqual({ color: 2, icon: 'bus' });
  expect(seed('expense', '쇼핑')).toEqual({ color: 4, icon: 'shopping-bag' });
  expect(seed('expense', '생활')).toEqual({ color: 6, icon: 'shopping-basket' });
  expect(seed('expense', '주거·통신')).toEqual({ color: 5, icon: 'building' });
  expect(seed('expense', '문화·여가')).toEqual({ color: null, icon: 'ticket' });
  expect(seed('expense', '의료·건강')).toEqual({ color: null, icon: 'heart-pulse' });
  expect(seed('expense', '경조사·선물')).toEqual({ color: null, icon: 'gift' });
  expect(seed('expense', '기타')).toEqual({ color: null, icon: 'tag' });
  expect(seed('income', '급여')).toEqual({ color: null, icon: 'wallet' });
  expect(seed('income', '부수입')).toEqual({ color: null, icon: 'piggy-bank' });
  expect(seed('income', '기타')).toEqual({ color: null, icon: 'tag' });
});

test('기본이 아니거나 이름이 바뀐 카테고리는 비운다', () => {
  const none = { color: null, icon: null };
  expect(defaultLook({ type: 'expense', name: '식비', isDefault: false })).toEqual(none);
  expect(defaultLook({ type: 'expense', name: '식비 (3)', isDefault: true })).toEqual(none);
  expect(defaultLook({ type: 'expense', name: 'constructor', isDefault: true })).toEqual(none);
  expect(defaultLook({ type: 'income', name: '식비', isDefault: true })).toEqual(none);
});

test('수입 기타는 아이콘만 갖는다', () => {
  expect(defaultLook({ type: 'income', name: '기타', isDefault: true })).toEqual({
    color: null,
    icon: 'tag',
  });
});

test('색이 있는 기본 카테고리의 색은 서로 다르다', () => {
  const names = ['식비', '카페·간식', '배달', '교통', '쇼핑', '생활', '주거·통신'];
  const colors = names.map(name => seed('expense', name).color);
  expect(new Set(colors).size).toBe(7);
});

describe('moveColor', () => {
  const rows = [
    { id: 1, type: 'expense' as const, color: 1 as const },
    { id: 3, type: 'expense' as const, color: 3 as const },
    { id: 9, type: 'expense' as const, color: null },
    { id: 20, type: 'income' as const, color: null },
  ];

  test('쓰는 색을 가져오면 원래 주인을 먼저 비운다', () => {
    expect(moveColor(rows, 3, 1)).toEqual([
      { id: 1, color: null },
      { id: 3, color: 1 },
    ]);
  });

  test('자기 색을 다시 고르면 바꿀 것이 없다', () => {
    expect(moveColor(rows, 1, 1)).toEqual([]);
  });

  test('색을 비우면 한 줄이다', () => {
    expect(moveColor(rows, 1, null)).toEqual([{ id: 1, color: null }]);
  });

  test('빈 색은 한 줄이다', () => {
    expect(moveColor(rows, 9, 2)).toEqual([{ id: 9, color: 2 }]);
  });

  test('수입 카테고리에 색을 주면 던진다', () => {
    expect(() => moveColor(rows, 20, 2)).toThrow();
  });

  test('없는 id면 던진다', () => {
    expect(() => moveColor(rows, 99, 2)).toThrow('없는 카테고리');
  });
});

test('asColor는 1~7 밖의 값과 null을 없는 색으로 읽는다', () => {
  for (const n of [0, 8, 1.5, -1, null]) expect(asColor(n)).toBeNull();
  expect(asColor(1)).toBe(1);
  expect(asColor(7)).toBe(7);
});

test('colorOwners는 숨긴 주인도 싣고 색 없는 줄은 뺀다', () => {
  const owners = colorOwners([
    { id: 1, name: '식비', hidden: false, color: 1 },
    { id: 6, name: '생활', hidden: true, color: 6 },
    { id: 9, name: '기타', hidden: false, color: null },
  ]);
  expect([...owners.keys()]).toEqual([1, 6]);
  expect(owners.get(6)).toEqual({ id: 6, name: '생활', hidden: true });
});

describe('anchorLook', () => {
  test('아이콘이 있으면 아이콘', () => {
    expect(anchorLook({ name: '식비', color: 1, icon: 'utensils' })).toEqual({
      color: 1,
      glyph: { icon: 'utensils' },
    });
  });

  test('아이콘이 없으면 이름 앞 이모지', () => {
    expect(anchorLook({ name: '💰 개인 용돈', color: null, icon: null }).glyph).toEqual({
      emoji: '💰',
    });
  });

  test('이름이 이모지뿐이면 tag', () => {
    expect(anchorLook({ name: '💰', color: null, icon: null }).glyph).toEqual({ icon: 'tag' });
  });

  test('아이콘과 이모지가 둘 다 있으면 아이콘', () => {
    expect(anchorLook({ name: '💰 용돈', color: null, icon: 'wallet' }).glyph).toEqual({
      icon: 'wallet',
    });
  });

  test('목록에 없는 아이콘은 없는 것으로 본다', () => {
    const bad = 'rocket' as never;
    expect(anchorLook({ name: '💰 용돈', color: null, icon: bad }).glyph).toEqual({ emoji: '💰' });
    expect(anchorLook({ name: '용돈', color: null, icon: bad }).glyph).toEqual({ icon: 'tag' });
  });
});
