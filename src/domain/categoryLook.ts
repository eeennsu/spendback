import { leadingEmoji } from './entry';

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

// DB의 color는 number | null이다. 1~7 밖의 값은 없는 색으로 본다
export const asColor = (n: number | null) => CATEGORY_COLORS.find(c => c === n) ?? null;

type ColorRow = { id: number; type: 'expense' | 'income'; color: number | null };

/**
 * 카테고리에 색을 준다. 색은 하나만 가질 수 있어 원래 주인을 먼저 비우고 새 주인에 넣는다(고유 인덱스에 안 걸리는 순서).
 * 이미 그 색이면 빈 배열이다. 수입 카테고리는 색을 갖지 않아 던진다
 */
export function moveColor(
  rows: ColorRow[],
  id: number,
  color: CategoryColor | null,
): { id: number; color: CategoryColor | null }[] {
  const target = rows.find(r => r.id === id);
  if (!target) throw new Error(`없는 카테고리: ${id}`);
  if (color !== null && target.type === 'income')
    throw new Error('수입 카테고리는 색을 갖지 않는다');
  if (target.color === color) return [];
  const prev = color === null ? undefined : rows.find(r => r.color === color && r.id !== id);
  return [...(prev ? [{ id: prev.id, color: null }] : []), { id, color }];
}

/** 색 → 주인. 숨긴 카테고리도 색을 갖는다 */
export function colorOwners(
  rows: { id: number; name: string; hidden: boolean; color: number | null }[],
): Map<CategoryColor, { id: number; name: string; hidden: boolean }> {
  const owners = new Map<CategoryColor, { id: number; name: string; hidden: boolean }>();
  for (const { id, name, hidden, color } of rows) {
    const slot = asColor(color);
    if (slot) owners.set(slot, { id, name, hidden });
  }
  return owners;
}

export type AnchorLook = {
  color: CategoryColor | null;
  glyph: { icon: CategoryIcon } | { emoji: string };
};

/** 아이콘 → 이름 앞 이모지 → tag 순으로 앵커를 고른다. 이름은 그대로 보인다. 목록에 없는 아이콘 문자열은 없는 것으로 본다 */
export function anchorLook(c: {
  name: string;
  color: number | null;
  icon: string | null;
}): AnchorLook {
  const icon = CATEGORY_ICONS.find(i => i === c.icon);
  const color = asColor(c.color);
  if (icon) return { color, glyph: { icon } };
  const { emoji } = leadingEmoji(c.name);
  return { color, glyph: emoji ? { emoji } : { icon: 'tag' } };
}
