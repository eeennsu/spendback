import { Badge, Card, Chip, Icon, Label, Stack, Text, cn } from '@eeennsu/native';
import type { ElementChildren } from '@eeennsu/tokens';
import type { ReactElement, ReactNode } from 'react';
import { Pressable, Text as RNText, ScrollView, View } from 'react-native-css/components';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Prose } from './prose';

/**
 * 화면들이 같이 쓰는 조각(docs/DESIGN.md 3.3, 4.2). 섹션 하나가 카드 하나이고, 카드 안의 줄은 구분선 없이 여백으로
 * 나눈다(토스풍, DESIGN.md 1.7).
 */

type Children = ElementChildren;

/**
 * 스택 화면의 스크롤 바탕. 아래 끝은 제스처 막대나 3버튼 내비게이션 자리를 더 비워 마지막 버튼이 막대에 걸리지 않는다
 */
export function ScreenScroll({ children }: { children: Children }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView className='flex-1 bg-canvas' contentContainerClassName='gap-3 px-4 pb-8 pt-1'>
      {children as ReactNode}
      {/* contentContainerStyle을 주면 react-native-css가 className의 여백을 덮어써(에뮬레이터) 빈 뷰로 비운다 */}
      <View style={{ height: insets.bottom }} />
    </ScrollView>
  );
}

/** 섹션 카드. 제목 옆(aside)에 진행 상황 같은 한 줄을 둔다 */
export function Section({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string | ReactElement;
  children: Children;
}) {
  return (
    <Card className='gap-3'>
      <Stack direction='row' align='center' justify='between' className='gap-3'>
        <Text heading='2' size='lg'>
          {title}
        </Text>
        {typeof aside === 'string' ? (
          <Text size='sm' tone='muted' className='tabular-nums'>
            {aside}
          </Text>
        ) : (
          aside
        )}
      </Stack>
      {children}
    </Card>
  );
}

/**
 * 목록 한 줄. label을 주면 줄 전체가 버튼이 되고 스크린 리더는 label을 읽는다.
 * inset은 카드 안(좌우 24) 또는 화면 바로 위(좌우 16)의 눌림 배경 폭이다.
 * compact는 안쪽에 이미 48 높이의 누름 영역(이름 버튼, 스위치)이 있는 줄이라 위아래 여백을 4로 줄인다.
 * dense는 줄이 많은 목록(내역)이라 위아래 여백을 8로 줄인다. 두 줄이면 64로 누름 영역 48을 넘는다.
 * chevron은 다른 화면으로 가는 줄이다(설정, 회고 목록, 고정비). 시트를 여는 줄(내역, 최근 지출)에는 달지 않는다.
 * checked를 주면 줄 전체가 체크박스다(이유·만족도 고르기).
 * className은 줄 하나만 다르게 할 때 쓴다(카드 끝에 닿는 줄의 눌림 배경 등). 기본 여백과 충돌하면 이긴다
 */
export function Row({
  column = false,
  compact = false,
  dense = false,
  chevron = false,
  checked,
  label,
  onPress,
  inset = 'card',
  className: extra,
  children,
}: {
  column?: boolean;
  compact?: boolean;
  dense?: boolean;
  chevron?: boolean;
  checked?: boolean;
  label?: string;
  onPress?: () => void;
  inset?: 'card' | 'screen';
  className?: string;
  children: Children;
}) {
  // 눌림 배경을 카드 끝까지 늘려 글자가 눌림 사각형 가장자리에 붙지 않게 한다
  const className = cn(
    inset === 'card' ? '-mx-6 px-6' : '-mx-4 px-4',
    compact ? 'py-1' : dense ? 'py-2' : 'py-3',
    column ? 'gap-2' : 'flex-row items-center gap-3',
    extra,
  );
  if (label === undefined) return <View className={className}>{children as ReactNode}</View>;
  return (
    <Pressable
      accessibilityRole={checked === undefined ? 'button' : 'checkbox'}
      accessibilityState={checked === undefined ? undefined : { checked }}
      accessibilityLabel={label}
      onPress={onPress}
      // 고른 줄은 바탕을 깔아 체크 칸 말고도 훑어 찾을 수 있게 한다
      className={cn(className, checked && 'bg-surface', 'active:bg-surface-hover')}
    >
      {checked !== undefined && (
        <View
          className={cn(
            // md(12)는 24 칸에서 원이 되어 하나만 고르는 라디오처럼 보인다
            'size-6 items-center justify-center rounded-sm border-2',
            checked ? 'border-transparent bg-brand' : 'border-fg-muted',
          )}
        >
          {checked && <Icon name='check' size='sm' className='text-fg-on-brand' />}
        </View>
      )}
      {children as ReactNode}
      {chevron && <Icon name='chevron-right' tone='muted' />}
    </Pressable>
  );
}

/**
 * 돈 한 줄(내역, 홈 최근 지출, DESIGN.md 4.4). 윗줄은 제목과 금액이 같은 줄이고 아랫줄은 보조 정보(sm muted)와 배지 하나다.
 * 금액을 두 줄의 세로 가운데에 두면 제목과 다른 높이라 눈이 지그재그로 움직였다. 카테고리 이모지는 왼쪽 32 칸에 따로
 * 세운다. glyphs면 이모지가 없는 줄도 칸을 비워 글자 왼쪽 끝을 맞춘다. 수입은 brand 글자다.
 * dense(내역)는 위아래 여백 8, 이모지 lg(18)에 24 칸이다. 홈 카드 안은 기본(여백 12, 이모지 xl에 32 칸)이다.
 * strong은 금액을 semibold로 올린다. 머리 원 없이 글자만 있는 홈 최근 지출에서 금액이 줄의 앵커다
 */
export function MoneyRow({
  label,
  onPress,
  inset,
  glyphs,
  emoji,
  title,
  amount,
  income = false,
  meta,
  badge,
  dense = false,
  strong = false,
  muted = false,
  checked,
}: {
  label: string;
  onPress: () => void;
  checked?: boolean;
  strong?: boolean;
  /** 아직 오지 않은 거래(예정). 제목과 금액을 muted 글자로 흐린다. 투명도가 아니라 대비를 지키는 글자색이다 */
  muted?: boolean;
  inset?: 'card' | 'screen';
  glyphs: boolean;
  emoji: string | undefined;
  title: string;
  amount: string;
  income?: boolean;
  meta: string;
  badge?: string;
  dense?: boolean;
}) {
  return (
    <Row inset={inset} dense={dense} checked={checked} label={label} onPress={onPress}>
      {glyphs && (
        <View className={dense ? 'w-6 items-center' : 'w-8 items-center'}>
          {emoji !== undefined && <Text size={dense ? 'lg' : 'xl'}>{emoji}</Text>}
        </View>
      )}
      <Stack className='flex-1 gap-1'>
        <Stack direction='row' className='gap-3'>
          <RNText
            numberOfLines={1}
            className={cn('flex-1 font-sans text-md', muted ? 'text-fg-muted' : 'text-fg')}
          >
            {title}
          </RNText>
          <Text
            tone={muted ? 'muted' : undefined}
            className={cn(
              'tabular-nums',
              income && !muted && 'text-fg-brand',
              strong && 'font-semibold',
            )}
          >
            {amount}
          </Text>
        </Stack>
        {(meta !== '' || badge !== undefined) && (
          <Stack direction='row' align='center' className='gap-2'>
            {meta !== '' && (
              <Text size='sm' tone='muted'>
                {meta}
              </Text>
            )}
            {badge !== undefined && (
              <Badge variant='secondary' size='sm'>
                {badge}
              </Badge>
            )}
          </Stack>
        )}
      </Stack>
    </Row>
  );
}

/**
 * 칩이 많은 화면(입력 시트)이 줄을 덜 쓰게 가로만 좁힌 칩 규격. 높이는 누름 영역 48 때문에 그대로다(DESIGN.md 4.3)
 */
export const compactChips = { row: 'gap-x-2 gap-y-3', chip: 'px-3' };

/**
 * 한 가지를 고르는 칩 묶음. optional이면 고른 칩을 다시 눌러 선택을 지운다(필수 항목은 지우지 않는다).
 * compact면 compactChips 규격이다
 */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  optional = false,
  compact = false,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | undefined;
  onChange: (value: T | undefined) => void;
  optional?: boolean;
  compact?: boolean;
}) {
  return (
    <Stack className='gap-2'>
      <Label>{label}</Label>
      <Stack direction='row' wrap className={compact ? compactChips.row : 'gap-3'}>
        {options.map(option => (
          <Chip
            key={String(option.value)}
            label={option.label}
            selected={option.value === value}
            onPress={() => onChange(optional && option.value === value ? undefined : option.value)}
            className={compact ? compactChips.chip : undefined}
          />
        ))}
      </Stack>
    </Stack>
  );
}

/** 여럿을 고르는 칩 묶음(내역 필터) */
export function MultiChoices<T extends string | number>({
  label,
  options,
  values,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: string }>;
  values: T[];
  onChange: (values: T[]) => void;
}) {
  return (
    <Stack className='gap-2'>
      <Label>{label}</Label>
      <Stack direction='row' wrap className='gap-3'>
        {options.map(option => {
          const selected = values.includes(option.value);
          return (
            <Chip
              key={String(option.value)}
              label={option.label}
              selected={selected}
              onPress={() =>
                onChange(
                  selected ? values.filter(v => v !== option.value) : [...values, option.value],
                )
              }
            />
          );
        })}
      </Stack>
    </Stack>
  );
}

/** 스위치 줄. 글자를 눌러도 켜진다. 스위치는 모양만 맡고 스크린 리더는 줄 하나를 읽는다(DESIGN.md 3.7) */
export function SwitchRow({
  label,
  description,
  value,
  onChange,
  children,
}: {
  label: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  children: ReactElement;
}) {
  return (
    <Pressable
      accessibilityRole='switch'
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      className='-mx-6 flex-row items-center justify-between gap-3 px-6 py-3 active:bg-surface-hover'
    >
      <Stack className='flex-1 gap-1'>
        <Text>{label}</Text>
        {description !== undefined && (
          <Prose size='sm' tone='muted'>
            {description}
          </Prose>
        )}
      </Stack>
      {children}
    </Pressable>
  );
}

/** 빈 상태: 사실 한 줄 + 무엇이 생기는지 + 채우는 동작(DESIGN.md 3.6) */
export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactElement;
}) {
  return (
    <Card className='gap-3'>
      <Prose size='lg'>{title}</Prose>
      {body !== undefined && (
        <Prose size='sm' tone='muted'>
          {body}
        </Prose>
      )}
      {action}
    </Card>
  );
}
