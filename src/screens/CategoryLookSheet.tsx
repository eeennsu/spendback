import { Button, Icon, Label, Stack, Text, cn } from '@eeennsu/native';
import { type StaticScreenProps, useNavigation } from '@react-navigation/native';
import { type ReactElement, type ReactNode, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { Pressable, ScrollView, View } from 'react-native-css/components';

import type { Db } from '../db';
import { setCategoryColor, setCategoryIcon } from '../db/lists';
import {
  type AnchorLook,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  COLOR_NAMES,
  type CategoryColor,
  type CategoryIcon,
  colorOwners,
} from '../domain/categoryLook';
import { leadingEmoji } from '../domain/entry';
import { render } from '../retro/render';
import { mutate } from '../state/data';
import { useLists } from '../state/lists';
import { ANCHOR_SHAPE, CategoryAnchor } from '../ui/categoryAnchor';
import { CATEGORY_ICON_COMPONENTS, ICON_NAMES } from '../ui/categoryIcons';
import { Prose, wrapWords } from '../ui/prose';
import { Sheet } from '../ui/sheet';

const HINT = '다른 카테고리가 쓰는 색을 고르면 그 색을 옮겨 오고, 그 카테고리는 색이 비어요';
const INCOME_HINT = '수입 카테고리는 색을 고르지 않아요. 차트에서는 순서대로 색이 붙어요';
const FAILED = '저장하지 못했어요. 다시 눌러 주세요';

/** 시트 좌우 여백(px-6, global.css 밀도로 20씩) */
const SHEET_PADDING = 40;
/** 고리(테두리 2 + 안쪽 여백 4, 양쪽)와 여유 4 */
const RING_EXTRA = 16;
/** "없음"(sm 13 두 글자)의 글자 폭 어림 */
const NONE_TEXT_WIDTH = 26;

/**
 * 아이콘 격자 열 수. 7열이 기본이고, 글자 배율이 커서 "없음" 칸(글자 + 고리)이 칸 폭을 넘으면 줄인다(4열까지).
 * 7열 칸은 393dp에서 약 50이라 200%에서 "없음"이 "없"까지만 보였다(평가 1회차). 393dp는 130%까지 7열, 200%는 5열이다
 */
export function iconColumns(width: number, fontScale: number) {
  const fit = Math.floor((width - SHEET_PADDING) / (NONE_TEXT_WIDTH * fontScale + RING_EXTRA));
  return Math.max(4, Math.min(7, fit));
}

/**
 * 카테고리 색 · 아이콘 고르기 시트(PRD 4.2, docs/DESIGN.md 4.4). 카테고리 설정의 줄(앵커 + 이름)로 연다.
 * 색 4x2 격자 → 결과 줄 → 아이콘 7열 격자(큰 글자에서는 줄어든다)이고, 고르면 바로 저장한다("완료"는 닫기만 한다).
 * 화면 값은 DB에서 다시 읽은 것이라 저장이 실패하면 고르기 전 값이 그대로 남는다
 */
export function CategoryLookSheet({ route }: StaticScreenProps<{ id: number }>) {
  const navigation = useNavigation();
  const lists = useLists();
  const { width, fontScale } = useWindowDimensions();
  // 결과 문장들. 큰 글자에서 가운뎃점이 줄 끝에 남지 않게 문장마다 한 줄로 따로 그린다
  const [moved, setMoved] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  // 저장 중에 다른 칸을 누르면 받지 않는다. 색 옮기기 트랜잭션 둘이 겹치지 않게 한다
  const busy = useRef(false);
  const category = lists?.categories.find(c => c.id === route.params.id);
  const look = lists?.looks.get(route.params.id);
  if (!lists || !category || !look) return null;

  const expense = category.type === 'expense';
  const icon = CATEGORY_ICONS.find(i => i === category.icon) ?? null;
  const owners = colorOwners(lists.categories.filter(c => c.type === 'expense'));

  const save = async (write: (db: Db) => Promise<unknown>) => {
    if (busy.current) return false;
    busy.current = true;
    try {
      await mutate(write);
      setFailed(false);
      return true;
    } catch (error) {
      console.error(error);
      setFailed(true);
      return false;
    } finally {
      busy.current = false;
    }
  };

  const pickColor = (color: CategoryColor | null) => {
    if (color === look.color) return;
    const owner = color === null ? undefined : owners.get(color);
    const message =
      owner && color !== null
        ? [
            render('{o}의 {c}{을/를} 옮겨 왔어요', { o: owner.name, c: COLOR_NAMES[color] }),
            render('{o}{은/는} 이제 색이 없어요', { o: owner.name }),
          ]
        : [];
    void save(db => setCategoryColor(db, category.id, color)).then(ok => ok && setMoved(message));
  };

  /** 색 칸의 글(색 이름, 주인)과 스크린 리더 이름("주황, 식비가 쓰는 중"). 숨긴 카테고리도 색을 갖는다 */
  const colorText = (color: CategoryColor | null) => {
    if (color === null) return { name: '색 없음', label: '색 없음' };
    const name = COLOR_NAMES[color];
    const owner = owners.get(color);
    if (!owner) return { name, owner: '비어 있음', label: `${name}, 비어 있음` };
    return {
      name,
      owner: owner.hidden ? `${owner.name} · 숨김` : owner.name,
      label: render('{c}, {h}{o}{이/가} 쓰는 중', {
        c: name,
        h: owner.hidden ? '숨긴 ' : '',
        o: owner.name,
      }),
    };
  };

  const pickIcon = (next: CategoryIcon | null) => {
    if (next === icon) return;
    // 아이콘을 비우면 줄 앞 앵커가 이름 앞 이모지나 태그로 바뀐다. "없음" 칸은 글자뿐이라 결과를 여기서 말한다
    // 조사는 "가"로 고정한다. 태그는 받침이 없고, 이모지는 render가 글자로 보지 않아 앞 낱말의 받침을 읽는다("💰이")
    const message =
      next === null
        ? ['아이콘을 비웠어요', `줄 앞에는 ${leadingEmoji(category.name).emoji ?? '태그'}가 보여요`]
        : [];
    void save(db => setCategoryIcon(db, category.id, next)).then(ok => ok && setMoved(message));
  };

  // 수입은 색을 고르지 않는다는 안내가 결과 줄의 기본 문장이다(따로 두면 빈 결과 줄이 빈 띠로 남았다)
  const status = failed ? [FAILED] : moved.length > 0 ? moved : [expense ? HINT : INCOME_HINT];
  const footer = (
    <View className='px-6 pb-3 pt-2'>
      <Button label='완료' size='lg' className='w-full' onPress={() => navigation.goBack()} />
    </View>
  );

  return (
    <Sheet title={category.name} onClose={() => navigation.goBack()} footer={footer}>
      <ScrollView className='shrink grow-0' contentContainerClassName='gap-3 px-6 pb-3 pt-1'>
        {expense && (
          <Stack className='gap-2'>
            <Label>색</Label>
            <Grid
              columns={4}
              items={[...CATEGORY_COLORS, null]}
              cell={color => (
                <ColorCell
                  look={{ color, glyph: look.glyph }}
                  {...colorText(color)}
                  checked={color === look.color}
                  onPress={() => pickColor(color)}
                />
              )}
            />
          </Stack>
        )}
        {/*
          결과 줄. live region은 늘 있는 View에서 글자만 바꿔야 스크린 리더가 읽는다(DESIGN.md 3.7). 최소 높이를 잡아
          문장 길이가 바뀌어도 아래 아이콘 칸이 손 밑에서 움직이지 않는다
        */}
        <View
          testID='look-status'
          accessibilityLiveRegion='polite'
          collapsable={false}
          className='min-h-12'
        >
          {status.map(line => (
            <Prose
              key={line}
              size='sm'
              tone={failed ? 'danger' : moved.length > 0 ? 'default' : 'muted'}
            >
              {line}
            </Prose>
          ))}
        </View>
        <Stack className='gap-2'>
          <Label>아이콘</Label>
          <Grid
            columns={iconColumns(width, fontScale)}
            rowTestID='icon-row'
            items={[...CATEGORY_ICONS, null]}
            cell={item => (
              <IconCell
                icon={item}
                look={{ color: look.color, glyph: item ? { icon: item } : look.glyph }}
                checked={item === icon}
                onPress={() => pickIcon(item)}
              />
            )}
          />
        </Stack>
      </ScrollView>
    </Sheet>
  );
}

/** 한 줄에 columns칸씩 놓는다. 마지막 줄의 빈자리도 칸을 차지해 칸 폭이 줄마다 같다(RN에는 격자 배치가 없다) */
function Grid<T>({
  columns,
  items,
  cell,
  rowTestID,
}: {
  columns: number;
  items: T[];
  cell: (item: T) => ReactElement;
  rowTestID?: string;
}) {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return (
    <Stack className='gap-1'>
      {rows.map((row, r) => (
        <View key={r} testID={rowTestID} className='flex-row'>
          {row.map((item, i) => (
            <View key={i} className='flex-1'>
              {cell(item)}
            </View>
          ))}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`empty-${i}`} className='flex-1' />
          ))}
        </View>
      ))}
    </Stack>
  );
}

/** 고른 칸의 고리. 고르지 않은 칸도 같은 두께의 투명 테두리라 고를 때 그림이 움직이지 않는다 */
function Ring({ on, children }: { on: boolean; children: ReactElement }) {
  return (
    <View className={cn('rounded-lg border-2 p-1', on ? 'border-fg-brand' : 'border-transparent')}>
      {children}
    </View>
  );
}

/** 하나를 고르는 칸. 누름 영역은 48 이상이고 고른 칸은 스크린 리더에 "선택됨"으로 알린다 */
function Choice({
  label,
  checked,
  onPress,
  className,
  children,
}: {
  label: string;
  checked: boolean;
  onPress: () => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole='radio'
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      onPress={onPress}
      className={cn(
        'min-h-12 items-center justify-center rounded-lg active:bg-surface-hover',
        className,
      )}
    >
      {children}
    </Pressable>
  );
}

/** 색 칸. 그 카테고리의 지금 아이콘을 그 색 앵커로 그려 고르기 전에 결과 모양이 보인다. 아래에 색 이름과 주인 */
function ColorCell({
  look,
  name,
  owner,
  label,
  checked,
  onPress,
}: {
  look: AnchorLook;
  name: string;
  owner?: string;
  label: string;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Choice label={label} checked={checked} onPress={onPress} className='justify-start gap-1 py-1'>
      <Ring on={checked}>
        <CategoryAnchor look={look} />
      </Ring>
      <Text size='sm' className={cn('text-center', checked && 'font-semibold')}>
        {name}
      </Text>
      {owner !== undefined && (
        <Text size='sm' tone='muted' className='text-center'>
          {/* 좁은 칸이라 큰 글자에서 "의료·건/강"처럼 잘렸다. 낱말은 묶고 가운뎃점 뒤에서만 줄을 바꾼다(에뮬레이터 200%) */}
          {wrapWords(owner)}
        </Text>
      )}
    </Choice>
  );
}

/** 아이콘 칸. 고른 칸만 지금 색 앵커로 채우고 고리를 둘러 색만이 아니라 모양으로도 가른다. 나머지는 muted 선 아이콘 */
function IconCell({
  icon,
  look,
  checked,
  onPress,
}: {
  icon: CategoryIcon | null;
  look: AnchorLook;
  checked: boolean;
  onPress: () => void;
}) {
  return (
    <Choice label={icon ? ICON_NAMES[icon] : '아이콘 없음'} checked={checked} onPress={onPress}>
      <Ring on={checked}>
        {icon === null ? (
          // 큰 글자에서 글자 높이가 28을 넘어 위아래가 잘리지 않게 최소 높이로 둔다
          <View className='min-h-8 min-w-8 items-center justify-center'>
            <Text size='sm' tone={checked ? 'default' : 'muted'}>
              없음
            </Text>
          </View>
        ) : checked ? (
          <CategoryAnchor look={look} />
        ) : (
          <View className={ANCHOR_SHAPE}>
            <Icon svg={CATEGORY_ICON_COMPONENTS[icon]} tone='muted' />
          </View>
        )}
      </Ring>
    </Choice>
  );
}
