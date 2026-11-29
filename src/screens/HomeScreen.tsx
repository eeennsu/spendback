import { Button, Card, Icon, Stack, Text, cn } from '@eeennsu/native';
import type { IconName, Tone } from '@eeennsu/tokens';
import { useNavigation, useScrollToTop } from '@react-navigation/native';
import { type ComponentRef, useLayoutEffect, useRef } from 'react';
import { Pressable, ScrollView, View } from 'react-native-css/components';

import { allBudgets } from '../db/budgets';
import { recentExpenses, transactionsBetween, untaggedExpenses } from '../db/transactions';
import { monthStatus } from '../domain/budget';
import type { AnchorLook } from '../domain/categoryLook';
import { daysInMonth } from '../domain/date';
import { TAGGING_FROM, leadingEmoji, relativeDate } from '../domain/entry';
import { fixedCostChecklist, installmentRound, paymentDate } from '../domain/fixedCost';
import { formatPercent, formatWon, formatWonFraction } from '../domain/format';
import { useQuery, useToday } from '../state/data';
import { useLists } from '../state/lists';
import { useHistoryFilter } from '../state/ui';
import { Meter } from '../ui/Meter';
import { ANCHOR_SHAPE, CategoryAnchor } from '../ui/categoryAnchor';
import { MoneyRow, Row, Section } from '../ui/layout';
import { Prose } from '../ui/prose';
import { CardInboxSection } from './CardInboxSection';

/**
 * 홈(docs/DESIGN.md 4.2). 위에서부터 행동이 필요한 것 → 참고할 것 순서다: 남은 예산과 소비 속도, 이번 달 지출 합계,
 * 기록하지 않은 고정비, 카드 알림, 이유·만족도 고르기, 카테고리 예산, 최근 지출. 오른쪽 아래 "기록"이 입력 시트를 연다
 */
export function HomeScreen() {
  const navigation = useNavigation();
  // 고른 탭을 다시 누르면 맨 위로 간다
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useScrollToTop(scroll);
  const today = useToday();
  const month = today.slice(0, 7);
  const lists = useLists();
  const data = useQuery(`home:${today}`, async db => ({
    budgets: await allBudgets(db),
    monthTransactions: await transactionsBetween(
      db,
      `${month}-01`,
      `${month}-${daysInMonth(month)}`,
    ),
    recent: await recentExpenses(db, 5, today),
    untagged: (await untaggedExpenses(db, TAGGING_FROM, today)).length,
  }));

  useLayoutEffect(() => {
    navigation.setOptions({
      title: `${Number(month.slice(5))}월`,
    });
  }, [navigation, month]);

  if (!data || !lists) return <View className='flex-1 bg-canvas' />;

  const status = monthStatus(data.budgets, data.monthTransactions, today);
  const checklist = fixedCostChecklist(lists.fixedCosts, data.monthTransactions, month, today);
  const categoryName = (id: number) => lists.names.categories.get(id) ?? '카테고리';

  return (
    <View className='flex-1 bg-canvas'>
      <ScrollView ref={scroll} className='flex-1' contentContainerClassName='gap-3 px-4 pb-24 pt-1'>
        {/* 숫자 두 개(남은 예산, 이번 달 지출)를 카드 하나에 둔다. 누름 영역은 위아래 칸 둘이다 */}
        <Card className='overflow-hidden p-0'>
          {status ? (
            <BudgetHero status={status} onPress={() => navigation.navigate('Budget')} />
          ) : (
            <View className='gap-3 p-6'>
              <Text size='sm' tone='muted'>
                예산
              </Text>
              <Text size='lg'>아직 예산이 없어요</Text>
              <Prose size='sm' tone='muted'>
                예산을 정하면 남은 금액과 쓰는 속도를 여기에 보여 줘요
              </Prose>
              <Button
                label='예산 정하기'
                variant='secondary'
                className='self-start'
                onPress={() => navigation.navigate('Budget')}
              />
            </View>
          )}
          {data.monthTransactions.length > 0 && (
            <MonthTotal
              rows={data.monthTransactions}
              today={today}
              onPress={() => {
                // 내역이 다른 달이나 조건을 보고 있으면 이 카드의 합계와 다르다
                useHistoryFilter.getState().reset();
                navigation.navigate('Tabs', { screen: 'History' });
              }}
            />
          )}
        </Card>

        {checklist.total > 0 && (
          <Section title='고정비' aside={`${checklist.total}개 중 ${checklist.recorded}개 기록`}>
            {checklist.overdue.length === 0 ? (
              <Prose size='sm' tone='muted'>
                {checklist.recorded === checklist.total
                  ? '이번 달 고정비를 모두 기록했어요'
                  : '결제일이 오면 여기에서 알려 줘요'}
              </Prose>
            ) : (
              <>
                <Prose size='sm' tone='muted'>
                  결제일이 오늘이거나 지났는데 아직 기록하지 않았어요
                </Prose>
                <View>
                  {checklist.overdue.map((item, index) => {
                    const day = `${Number(paymentDate(item.dayOfMonth, month).slice(8))}일 결제`;
                    // 할부는 금액이 정해져 있어 "예상" 대신 회차를 쓴다(PRD 4.4)
                    const round = installmentRound(item, month);
                    const detail =
                      round === undefined
                        ? `${day} · 예상 ${formatWon(item.amount)}`
                        : `${day} · ${formatWon(item.amount)} · 할부 ${round}/${item.installmentMonths}회차`;
                    return (
                      <Row
                        key={item.id}
                        label={`${item.name} 기록, ${detail}`}
                        onPress={() => navigation.navigate('Entry', { fixedCostId: item.id })}
                        // 마지막 줄은 카드 아래 여백까지 늘려 눌림 배경이 카드 모서리에 닿고, 글자 아래 여백이 카드 위 여백과 같다
                        className={
                          index === checklist.overdue.length - 1
                            ? '-mb-6 rounded-b-xl pb-6'
                            : undefined
                        }
                      >
                        <Bubble name='calendar' tone='warning' className='bg-warning-subtle' />
                        <Stack className='flex-1 gap-1'>
                          <Text>{item.name}</Text>
                          <Text size='sm' tone='muted' className='tabular-nums'>
                            {detail}
                          </Text>
                        </Stack>
                        <Text size='sm' className='text-fg-brand'>
                          기록
                        </Text>
                      </Row>
                    );
                  })}
                </View>
              </>
            )}
          </Section>
        )}

        <CardInboxSection today={today} />

        {data.untagged > 0 && (
          // 줄 하나라 카드 위아래 여백을 줄여 숫자 카드보다 가볍게 둔다. 여백은 줄이 갖고 카드를 꽉 채워
          // 눌림 배경이 카드 모서리까지 닿는다(overflow-hidden이 둥글게 자른다)
          <Card className='overflow-hidden py-0'>
            <Row
              chevron
              label={`이유·만족도 고르기, 이유나 만족도가 빈 지출 ${data.untagged}건`}
              onPress={() => navigation.navigate('Tagging')}
              className='py-6'
            >
              <Bubble name='pencil' tone='brand' className='bg-brand-subtle' />
              <Stack className='flex-1 gap-1'>
                {/*
                  건수가 이 줄의 앵커다. 오른쪽 끝은 떠 있는 기록 버튼 자리라 제목 바로 옆에 둔다.
                  폭이 모자라면(글자 200%) 건수가 다음 줄로 내려가 꺾쇠 자리를 넘지 않는다
                */}
                <Stack direction='row' align='center' wrap className='gap-x-2'>
                  <Text>이유·만족도 고르기</Text>
                  <Text size='lg' className='tabular-nums'>{`${data.untagged}건`}</Text>
                </Stack>
                <Prose size='sm' tone='muted'>
                  이유나 만족도가 빈 지출
                </Prose>
              </Stack>
            </Row>
          </Card>
        )}

        {status && status.categories.length > 0 && (
          <Section title='카테고리 예산'>
            <View className='-mb-3'>
              {status.categories.map(item => (
                <CategoryBudget
                  key={item.categoryId}
                  name={leadingEmoji(categoryName(item.categoryId)).rest}
                  look={lists.looks.get(item.categoryId)}
                  spent={item.spent}
                  budget={item.budget}
                />
              ))}
            </View>
          </Section>
        )}

        <Section title='최근 지출'>
          {data.recent.length === 0 ? (
            <Prose size='sm' tone='muted'>
              아직 기록이 없어요. 오른쪽 아래 기록 버튼으로 첫 지출을 남겨 보세요
            </Prose>
          ) : (
            <>
              <View>
                {data.recent.map(tx => {
                  const name = leadingEmoji(categoryName(tx.categoryId));
                  const title = tx.memo || name.rest;
                  // 메모가 없거나 카테고리 이름과 같으면 아랫줄에 카테고리를 다시 쓰지 않는다
                  const meta =
                    title === name.rest
                      ? relativeDate(tx.date, today)
                      : `${name.rest} · ${relativeDate(tx.date, today)}`;
                  return (
                    <MoneyRow
                      key={tx.id}
                      label={`${title}, ${meta}, ${formatWon(tx.amount)}`}
                      onPress={() => navigation.navigate('Entry', { transactionId: tx.id })}
                      look={lists.looks.get(tx.categoryId)}
                      title={title}
                      amount={formatWon(tx.amount)}
                      meta={meta}
                      strong
                    />
                  );
                })}
              </View>
              <Button
                label='내역 전체 보기'
                variant='secondary'
                className='mt-1'
                onPress={() => navigation.navigate('Tabs', { screen: 'History' })}
              />
            </>
          )}
        </Section>
      </ScrollView>
      {/*
        기록은 이 앱의 핵심 동작이라 엄지가 닿는 오른쪽 아래에 둔다(docs/DESIGN.md 3.2).
        떠 있는 버튼이라 투명도 눌림을 쓰면 아래 내용이 비친다. 표면색으로 바꾼다(3.5)
      */}
      <Button
        label='기록'
        icon='plus'
        size='lg'
        onPress={() => navigation.navigate('Entry', {})}
        className='absolute bottom-4 right-4 rounded-full shadow-md active:bg-brand-hover active:opacity-100'
      />
    </View>
  );
}

/**
 * 행동을 기다리는 줄(고정비, 이유·만족도)의 왼쪽 앵커. 카테고리 앵커와 같은 둥근 사각(ANCHOR_SHAPE)에 DS 아이콘이다.
 * 색은 뜻이 있을 때만 쓴다: 밀린 고정비는 warning, 고르기는 brand
 */
function Bubble({ name, tone, className }: { name: IconName; tone: Tone; className: string }) {
  return (
    <View testID='todo-anchor' className={cn(ANCHOR_SHAPE, className)}>
      <Icon name={name} tone={tone} />
    </View>
  );
}

/** 이 비율부터 예산에 가깝다고 보고 warning으로 칠한다. 넘으면 danger다 */
const NEAR_BUDGET = 0.9;

/**
 * 카테고리 예산 한 줄. 왼쪽에 카테고리 앵커, 사용률(%)이 큰 숫자이고, 이름 밑에 쓴 금액 / 예산 또는 초과액을 둔다.
 * 막대는 카테고리 색이 아니라 상태색이다(주황 · 분홍이 warning · danger와 헷갈린다, PRD 13장)
 */
function CategoryBudget({
  name,
  look,
  spent,
  budget,
}: {
  name: string;
  look: AnchorLook | undefined;
  spent: number;
  budget: number;
}) {
  const over = spent > budget;
  const near = !over && spent >= budget * NEAR_BUDGET;
  const tone = over ? 'danger' : near ? 'warning' : 'default';
  return (
    <Row column>
      <Stack direction='row' align='center' justify='between' className='gap-3'>
        {look && <CategoryAnchor look={look} />}
        <Stack className='flex-1 gap-1'>
          <Text>{name}</Text>
          {/* 큰 글자에서 두 줄이 되면 "원"이 금액과 떨어지지 않게 낱말 사이에서만 바꾼다(DESIGN.md 3.4) */}
          <Prose size='sm' tone={over ? 'danger' : 'muted'} className='tabular-nums'>
            {over ? `${formatWon(spent - budget)} 초과` : formatWonFraction(spent, budget)}
          </Prose>
        </Stack>
        {/* lg: 이번 달 지출 금액(xl)보다 한 단 가볍게 둔다 */}
        <Text size='lg' tone={tone} className='tabular-nums'>
          {formatPercent(spent, budget)}
        </Text>
      </Stack>
      <Meter
        label={`${name} 예산 사용률`}
        valueText={`${formatPercent(spent, budget)} 사용, ${formatWonFraction(spent, budget)}`}
        ratio={spent / budget}
        warning={near}
        size='sm'
      />
    </Row>
  );
}

type MonthRow = { type: 'expense' | 'income'; amount: number; isFixed: boolean; date: string };

/**
 * 이번 달 지출 합계(DESIGN.md 4.2). 내역 위의 합계와 같은 값이라 고정비를 넣는다. 위 예산의 사용액은 변동비만이라
 * 변동비와 고정비로 나눠 적어 두 숫자가 이어지게 한다. 숫자 카드의 아래 칸 전체가 이번 달 내역을 여는 버튼이다
 */
function MonthTotal({
  rows,
  today,
  onPress,
}: {
  rows: MonthRow[];
  today: string;
  onPress: () => void;
}) {
  // 오늘 뒤의 날짜로 미리 적은 지출은 아직 쓰지 않았다. 남은 예산과 같이 합계에서 빼고 "예정"으로 따로 쓴다
  const sum = (pick: (row: MonthRow) => boolean) =>
    rows.filter(pick).reduce((n, row) => n + row.amount, 0);
  const expense = sum(r => r.type === 'expense' && r.date <= today);
  const fixed = sum(r => r.type === 'expense' && r.isFixed && r.date <= today);
  const income = sum(r => r.type === 'income' && r.date <= today);
  const planned = sum(r => r.type === 'expense' && r.date > today);
  const detail = [
    ...(fixed > 0 ? [`변동비 ${formatWon(expense - fixed)}`, `고정비 ${formatWon(fixed)}`] : []),
    ...(income > 0 ? [`수입 ${formatWon(income)}`] : []),
    ...(planned > 0 ? [`예정 ${formatWon(planned)}`] : []),
  ];
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={`${[`이번 달 지출 ${formatWon(expense)}`, ...detail].join(', ')}. 내역 보기`}
      onPress={onPress}
      className='flex-row items-center gap-3 border-t border-border px-6 py-4 active:bg-surface-hover'
    >
      <Stack className='flex-1 gap-1'>
        <Text size='sm' tone='muted'>
          이번 달 지출
        </Text>
        <Text size='xl' className='tabular-nums'>
          {formatWon(expense)}
        </Text>
        {/*
          항목마다 따로 줄을 바꿔 "수입 3,200,000원"이 금액만 다음 줄로 떨어지지 않게 한다.
          구분 기호 " · "는 앞 항목 끝에 붙여 줄 끝에 남기고, 다음 줄은 항목 이름으로 시작한다
        */}
        {detail.length > 0 && (
          <Stack direction='row' wrap className='gap-x-1'>
            {detail.map((text, index) => (
              <Text key={text} size='sm' tone='muted' className='tabular-nums'>
                {index < detail.length - 1 ? `${text} ·` : text}
              </Text>
            ))}
          </Stack>
        )}
      </Stack>
      <Icon name='chevron-right' tone='muted' />
    </Pressable>
  );
}

type Status = NonNullable<ReturnType<typeof monthStatus>>;

/** 남은 예산과 소비 속도. 숫자 카드의 위 칸 전체가 예산 화면을 여는 버튼이다(DESIGN.md 4.2) */
function BudgetHero({ status, onPress }: { status: Status; onPress: () => void }) {
  const over = status.remaining < 0;
  const elapsed = formatPercent(status.dayOfMonth, status.monthDays);
  const used = `${formatWon(status.spent)} 사용 · ${formatPercent(status.spent, status.total)}`;
  const pace = over
    ? `남은 ${status.remainingDays}일 · 지금부터 쓰는 만큼 초과가 늘어요`
    : `남은 ${status.remainingDays}일 · 하루 ${formatWon(status.dailyAllowance ?? 0)}까지 쓸 수 있어요`;
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={`${over ? '예산' : '남은 예산'} ${over ? `${formatWon(-status.remaining)} 초과` : formatWon(status.remaining)}, ${pace}. 예산 고치기`}
      onPress={onPress}
      className='gap-3 p-6 active:bg-surface-hover'
    >
      {/* 아래 이번 달 지출 칸과 같이 꺾쇠로 다른 화면(예산)이 열린다는 것을 보인다 */}
      <Stack direction='row' align='center' justify='between' className='gap-3'>
        <Text size='sm' tone='muted'>
          {over ? '예산' : '남은 예산'}
        </Text>
        <Icon name='chevron-right' tone='muted' />
      </Stack>
      <Text size='3xl' tone={over ? 'danger' : 'default'} className='tabular-nums'>
        {over ? `${formatWon(-status.remaining)} 초과` : formatWon(status.remaining)}
      </Text>
      {/* 금액의 뜻을 말해 주는 핵심 한 줄이다. 날짜보다 빨리 쓰고 있으면 warning, 넘었으면 danger로 쓴다 */}
      <Prose
        tone={over ? 'danger' : status.fast ? 'warning' : 'default'}
        className='font-semibold tabular-nums'
      >
        {pace}
      </Prose>
      <Stack className='gap-1'>
        <MarkerLabel
          at={status.dayOfMonth / status.monthDays}
        >{`오늘 · ${elapsed} 지남`}</MarkerLabel>
        <Meter
          label='이번 달 예산 사용률'
          valueText={`${used}, 예산 ${formatWon(status.total)}, 이번 달 ${elapsed} 지남`}
          ratio={status.spent / status.total}
          marker={status.dayOfMonth / status.monthDays}
        />
      </Stack>
      <Stack direction='row' justify='between' wrap className='gap-x-3 gap-y-1'>
        <Text size='sm' tone='muted' className='tabular-nums'>
          {used}
        </Text>
        <Text size='sm' tone='muted' className='tabular-nums'>
          {`예산 ${formatWon(status.total)}`}
        </Text>
      </Stack>
    </Pressable>
  );
}

/**
 * 게이지 기준선(오늘) 바로 위의 라벨. 세로선의 뜻을 설명 줄 대신 선 옆에서 말한다.
 * 선이 왼쪽 절반이면 선에서 오른쪽으로, 오른쪽 절반이면 선에서 왼쪽으로 써서 카드 밖으로 넘치지 않게 한다
 */
function MarkerLabel({ at, children }: { at: number; children: string }) {
  const place =
    at < 0.5 ? ({ marginLeft: `${at * 100}%` } as const) : ({ width: `${at * 100}%` } as const);
  return (
    <View className={at < 0.5 ? 'items-start' : 'items-end'} style={place}>
      <Text size='sm' tone='muted' className='tabular-nums'>
        {children}
      </Text>
    </View>
  );
}
