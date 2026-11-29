/** 지출 카테고리의 고정 색(슬롯 1~7)과 카테고리 아이콘. 색은 지출 카테고리 하나만 갖는다 */
export const CATEGORY_COLORS = [1, 2, 3, 4, 5, 6, 7] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

export const COLOR_NAMES: Record<CategoryColor, string> = {
  1: '주황',
  2: '파랑',
  3: '노랑',
  4: '분홍',
  5: '보라',
  6: '하늘',
  7: '갈색',
};

export const CATEGORY_ICONS = [
  'utensils',
  'coffee',
  'bike',
  'bus',
  'shopping-bag',
  'shopping-basket',
  'building',
  'ticket',
  'heart-pulse',
  'gift',
  'tag',
  'wallet',
  'piggy-bank',
  'car',
  'fuel',
  'plane',
  'book',
  'dumbbell',
  'paw-print',
  'baby',
  'shirt',
  'scissors',
  'gamepad',
  'wine',
  'smartphone',
  'shield',
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

type Look = { color: CategoryColor | null; icon: CategoryIcon | null };

/** 시드(0001_seed.sql) 이름 그대로인 기본 카테고리의 배정. 0009의 UPDATE와 같아야 한다 */
const DEFAULT_LOOKS: Record<'expense' | 'income', Record<string, Look>> = {
  expense: {
    '식비': { color: 1, icon: 'utensils' },
    '카페·간식': { color: 7, icon: 'coffee' },
    '배달': { color: 3, icon: 'bike' },
    '교통': { color: 2, icon: 'bus' },
    '쇼핑': { color: 4, icon: 'shopping-bag' },
    '생활': { color: 6, icon: 'shopping-basket' },
    '주거·통신': { color: 5, icon: 'building' },
    '문화·여가': { color: null, icon: 'ticket' },
    '의료·건강': { color: null, icon: 'heart-pulse' },
    '경조사·선물': { color: null, icon: 'gift' },
    '기타': { color: null, icon: 'tag' },
  },
  income: {
    급여: { color: null, icon: 'wallet' },
    부수입: { color: null, icon: 'piggy-bank' },
    기타: { color: null, icon: 'tag' },
  },
};

const NONE: Look = { color: null, icon: null };

/** 기본이고 이름이 시드 그대로인 카테고리만 배정이 있다. 이름을 바꾼 것·더한 것·옮겨 온 것은 비운다 */
export function defaultLook(c: {
  type: 'expense' | 'income';
  name: string;
  isDefault: boolean;
}): Look {
  if (!c.isDefault) return NONE;
  if (!Object.hasOwn(DEFAULT_LOOKS, c.type)) return NONE;
  const looks = DEFAULT_LOOKS[c.type];
  return Object.hasOwn(looks, c.name) ? looks[c.name] : NONE;
}
