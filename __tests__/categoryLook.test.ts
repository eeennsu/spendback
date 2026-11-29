import { defaultLook } from '../src/domain/categoryLook';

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
