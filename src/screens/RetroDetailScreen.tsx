import { Button, Card, Stack, Text } from '@eeennsu/native';
import { type StaticScreenProps, useFocusEffect, useNavigation } from '@react-navigation/native';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, useWindowDimensions } from 'react-native';
import { Text as RNText, View } from 'react-native-css/components';

import { allBudgets } from '../db/budgets';
import { findRetrospective } from '../db/retrospectives';
import { getSetting } from '../db/settings';
import { firstRecordDate, transactionsBetween } from '../db/transactions';
import { asColor } from '../domain/categoryLook';
import { addDays } from '../domain/date';
import { changeDriver, computeFacts } from '../domain/facts';
import { fixedCostChecklist, paymentDate } from '../domain/fixedCost';
import { formatPercent, formatWon } from '../domain/format';
import {
  type PeriodKind,
  isOngoing,
  periodEnd,
  periodLabel,
  previousStart,
} from '../domain/periods';
import { hasModel } from '../native/files';
import type { Output } from '../retro/check';
import { followTarget } from '../retro/follow';
import { followSentence, pickFrames } from '../retro/frames';
import { type KeyedFacts, factValues, keyFacts } from '../retro/keys';
import { MODELS } from '../retro/models';
import { MIN_RECORDS } from '../retro/narrate';
import { render, renderParts } from '../retro/render';
import { isStale } from '../retro/stale';
import { useQuery, useToday } from '../state/data';
import { useLists } from '../state/lists';
import { type Generation, modelFor, useGeneration } from '../state/retro';
import {
  DailyBars,
  Donut,
  ShareLine,
  type Slice,
  Swatch,
  amountWidth,
  percentWidth,
  stackChartRow,
} from '../ui/charts';
import { HeaderAction } from '../ui/chrome';
import { Row, ScreenScroll, Section } from '../ui/layout';
import { Prose, wrapWords } from '../ui/prose';

type Params = { kind: PeriodKind; start: string };

/**
 * 회고 상세(PRD 4.6, docs/DESIGN.md 4.4). 총지출 → 회고 문장 → 카테고리 도넛과 표 → 일별 막대. 끝난 기간을 처음
 * 열면 회고를 만들어 저장하고, 저장본이 있으면 그것을 보인다. 코드가 채운 값은 brand 글자로 강조한다
 * ("숫자는 코드가 쓴다", PRD 2장)
 */
export function RetroDetailScreen({ route }: StaticScreenProps<Params>) {
  const { kind, start } = route.params;
  const navigation = useNavigation();
  const { width, fontScale } = useWindowDimensions();
  const today = useToday();
  const lists = useLists();
  const period = { kind, start, end: periodEnd(kind, start) };
  const data = useQuery(`retro:${kind}:${start}`, async db => ({
    transactions: await transactionsBetween(db, previousStart(kind, start), period.end),
    first: await firstRecordDate(db),
    budgets: await allBudgets(db),
    saved: await findRetrospective(db, kind, start),
    // 지난달 회고의 제안을 이번 달 회고가 따라간다(PRD 4.6)
    previous: await findRetrospective(db, kind, previousStart(kind, start)),
    modelId: await getSetting(db, 'model'),
  }));
  const generation = useGeneration(period);
  const [skipFixedCheck, setSkipFixedCheck] = useState(false);
  // 저장본이 있으면 다시 만들기를 눌렀을 때만 미기록 고정비를 확인한다(PRD 4.6)
  const [regenerateRequested, setRegenerateRequested] = useState(false);
  // 카드의 비교 줄을 뺄지 마지막으로 정한 값. 생성 중 첫 문장이 오기 전에 쓴다
  const [saidChangeBefore, setSaidChangeBefore] = useState(false);
  const autoStarted = useRef(false);

  const ongoing = isOngoing(period, today);
  const facts =
    data && lists
      ? computeFacts({
          period: { kind, start },
          transactions: data.transactions,
          firstRecordDate: data.first,
          budgets: data.budgets,
          categories: lists.categories,
          follow: followTarget(data.previous ?? undefined),
        })
      : undefined;
  const enough = facts !== undefined && facts.variableCount >= MIN_RECORDS;
  // 월간은 만들기 전에 그 달에 기록하지 않은 고정비를 알린다(PRD 4.4, 4.6)
  const month = start.slice(0, 7);
  const unrecorded =
    data && lists
      ? fixedCostChecklist(
          lists.fixedCosts,
          data.transactions.filter(tx => tx.date.startsWith(month)),
          month,
          addDays(period.end, 1),
        ).overdue
      : [];
  const needsFixedCheck =
    unrecorded.length > 0 && !skipFixedCheck && (!data?.saved || regenerateRequested);
  const canGenerate = !ongoing && enough && generation.state.status !== 'writing';

  const generate = () => {
    if (!facts || !lists) return;
    void generation.start({ facts, names: lists.names, modelId: data?.modelId });
  };

  /** 저장본을 다시 만든다. 그 달에 기록하지 않은 고정비가 있으면 먼저 알린다 */
  const regenerate = () => {
    if (unrecorded.length > 0 && !skipFixedCheck) setRegenerateRequested(true);
    else generate();
  };

  /** 미기록 알림의 "그대로 만들기". 저장본이 없으면 자동 시작이 만들고, 있으면 여기서 만든다 */
  const skipFixed = () => {
    setSkipFixedCheck(true);
    if (data?.saved) generate();
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      title: periodLabel(period, today),
      headerRight:
        data?.saved && canGenerate && !needsFixedCheck
          ? () => <HeaderAction label='다시 만들기' onPress={regenerate} />
          : undefined,
    });
  });

  // 끝난 기간의 회고 상세를 처음 열 때 만든다. 저장본이 있으면 다시 만들기는 사용자가 요청할 때만이다(PRD 4.6)
  useEffect(() => {
    if (autoStarted.current || !data || !lists || data.saved || !canGenerate || needsFixedCheck) {
      return;
    }
    autoStarted.current = true;
    generate();
  });

  // 모델이 없어 폴백했다가 모델 관리에서 받고 돌아오면 바로 만든다
  useFocusEffect(() => {
    const state = generation.state;
    if (
      state.status === 'fallback' &&
      state.reason === 'no-model' &&
      hasModel(modelFor(data?.modelId))
    ) {
      generate();
    }
  });

  if (!data || !lists || !facts) return <View className='flex-1 bg-canvas' />;

  const keyed = keyFacts(facts, lists.names);
  const categoryName = (id: number) => lists.names.categories.get(id) ?? '카테고리';
  const change = keyed.groups
    .find(g => g.id === 'total')
    ?.facts.find(f => f.key === 'total.change_phrase')?.value;
  const before = '지난달';
  // 변동비 증감의 원인(PRD 4.6). LLM이 고르지 않고 카드가 지금 기록으로 쓴다
  const driver = changeDriver(facts);
  const driverLine =
    driver &&
    render(
      driver.part === driver.total
        ? '{way} {total}{은/는} 모두 {name}{이에요/예요}'
        : '{way} {total} 중 {part}{이/가} {name}{이에요/예요}',
      {
        way: driver.total > 0 ? '늘어난' : '줄어든',
        total: formatWon(Math.abs(driver.total)),
        part: formatWon(Math.abs(driver.part)),
        name: categoryName(driver.categoryId),
      },
    );
  const colorOf = (id: number) => asColor(lists.categories.find(c => c.id === id)?.color ?? null);
  // 묶을 카테고리가 하나뿐이면 "그 외 1개"로 묶어도 줄 수가 같아, 자기 이름·색의 여섯 번째 조각으로 그린다
  // 회고 문장 입력의 상위 개수(retro/keys.ts TOP_CATEGORIES = 5)와는 따로 센다
  const topCount = facts.categories.length === 6 ? 6 : 5;
  const top = facts.categories.slice(0, topCount);
  const others = facts.categories.slice(topCount);
  const rest = others.reduce((n, c) => n + c.amount, 0);
  // 나머지 묶음은 기본 카테고리 "기타"와 이름이 겹치지 않게 개수로 부른다
  const slices: Slice[] = [
    ...top.map(c => ({
      key: `category-${c.categoryId}`,
      label: categoryName(c.categoryId),
      amount: c.amount,
      color: colorOf(c.categoryId),
    })),
    ...(rest > 0
      ? [{ key: 'rest', label: `그 외 ${others.length}개`, amount: rest, rest: true, color: null }]
      : []),
  ];
  const percents = slices.map(s =>
    facts.variable > 0 ? formatPercent(s.amount, facts.variable) : '0%',
  );
  // 표의 모든 줄이 같은 금액 칸 폭을 써야 % 열의 오른쪽 끝이 줄마다 같다(큰 글자에서 금액이 최소 폭을 넘는다)
  const amounts = slices.map(s => formatWon(s.amount));
  const amountClass = amountWidth(amounts, fontScale);
  // 큰 글자에서는 이름 칸이 모자라 표 전체를 두 단으로 쌓는다(줄마다 달리 쌓지 않는다)
  const stacked = stackChartRow(width, fontScale, amounts);
  const length = Number(period.end.slice(8));
  const days = Array.from({ length }, (_, i) => {
    const date = addDays(start, i);
    const amount = data.transactions
      .filter(tx => tx.date === date && tx.type === 'expense' && !tx.isFixed)
      .reduce((n, tx) => n + tx.amount, 0);
    return { date, amount };
  });
  const busiest = days.reduce((best, d) => (d.amount > best.amount ? d : best), days[0]);
  // 보일 회고. 방금 만든 회고가 DB 저장본보다 새롭다
  const shown = generation.state.status === 'saved' ? generation.state : (data.saved ?? undefined);
  // 저장본이 지금 기록과 다르면 알린다. 방금 만든 회고는 지금 기록으로 만들었다(PRD 4.6 생성 조건)
  const stale =
    generation.state.status !== 'saved' && !!data.saved && isStale(data.saved.facts, keyed);
  // 폴백이면 코드가 고른 틀 문장을 보인다. 저장본이 있으면 다시 만들기가 실패해도 저장본을 보인다(PRD 4.6)
  const state = generation.state;
  const picked = state.status === 'fallback' && !shown ? pickFrames(keyed) : undefined;
  // 회고 카드가 보이는 문장(틀). 생성 중에 아직 문장이 없으면 undefined다
  const texts = (output: Told | undefined) =>
    output ? [output.headline, ...output.insights.map(i => i.text)] : [];
  const told =
    state.status === 'writing'
      ? state.templates.length > 0
        ? state.templates
        : undefined
      : state.status === 'fallback'
        ? texts(picked ?? shown?.output)
        : needsFixedCheck
          ? []
          : texts(shown?.output);
  // 회고 문장이 변동비 증감을 말하면 카드의 비교 줄을 빼 같은 사실을 두 번 말하지 않는다(PRD 4.6). 생성 중 첫
  // 문장이 오기 전에는 직전 판단을 둬, 줄이 나왔다 다시 빠지며 카드가 두 번 튀지 않게 한다(6차 031)
  const decided = told?.some(text => /\{total\.change(?:_rate)?_phrase\}/.test(text));
  if (decided !== undefined && decided !== saidChangeBefore) setSaidChangeBefore(decided);
  const saidChange = decided ?? saidChangeBefore;

  return (
    <ScreenScroll>
      <Card className='gap-2'>
        <Text size='sm' tone='muted'>
          총지출
        </Text>
        <Text size='2xl' className='tabular-nums'>
          {formatWon(facts.total)}
        </Text>
        <Text size='sm' tone='muted' className='tabular-nums'>
          {`변동비 ${formatWon(facts.variable)} · 고정비 ${formatWon(facts.fixed)}`}
        </Text>
        {!saidChange && (
          <Prose className='tabular-nums'>
            {change === undefined
              ? `${before}과 비교할 기록이 없어요`
              : change === '같았어요'
                ? `변동비가 ${before}과 같았어요`
                : `변동비가 ${before}보다 ${change}`}
          </Prose>
        )}
        {/* 회고 문장이 증감을 말해 비교 줄을 뺐어도 원인은 회고 문장에 없어 늘 쓴다 */}
        {driverLine ? <Prose className='tabular-nums'>{driverLine}</Prose> : null}
        {/* 그 달에 시작한 할부(PRD 4.6). 고정비라 변동비 지표에서 빠지는 구매 결정을 카드가 남긴다 */}
        {lists.fixedCosts
          .filter(item => !item.hidden && item.installmentStart === month)
          .map(item => (
            <Prose key={item.id} className='tabular-nums'>
              {`새 할부: ${item.name} ${formatWon(item.installmentTotal ?? 0)}을 ${item.installmentMonths}개월로 나눠 내요`}
            </Prose>
          ))}
      </Card>

      <Narrative
        ongoing={ongoing}
        enough={enough}
        saved={shown}
        stale={stale}
        picked={picked && { facts: keyed, output: picked }}
        generation={generation.state}
        unrecorded={
          needsFixedCheck
            ? unrecorded.map(item => ({ ...item, date: paymentDate(item.dayOfMonth, month) }))
            : []
        }
        onGenerate={generate}
        onSkipFixed={skipFixed}
        onRecordFixed={id => navigation.navigate('Entry', { fixedCostId: id, month })}
        onCancel={generation.cancel}
        onModels={() => navigation.navigate('Models')}
      />

      {slices.length > 0 && (
        <Section title='카테고리'>
          <Donut slices={slices} percents={percents} />
          {/* 줄 사이 간격은 줄 자신의 여백만 쓴다(Section gap은 제목과 내용 사이) */}
          <View>
            {slices.map((slice, i) => (
              <Row key={slice.key} column={stacked}>
                {/* 이름은 낱말(가운뎃점·공백) 사이에서만 줄을 바꾼다(200%에서 "주거·통/신") */}
                <ShareLine
                  swatch={
                    <Swatch color={slice.color} rest={slice.rest} testID={`swatch-${slice.key}`} />
                  }
                  name={slice.label}
                  percent={percents[i]}
                  amount={amounts[i]}
                  percentClass={percentWidth(fontScale)}
                  amountClass={amountClass}
                  stacked={stacked}
                />
              </Row>
            ))}
          </View>
        </Section>
      )}

      <Section title='날마다 쓴 돈'>
        <DailyBars
          days={days}
          summary={
            busiest && busiest.amount > 0
              ? `가장 많이 쓴 날은 ${Number(busiest.date.slice(5, 7))}월 ${Number(busiest.date.slice(8))}일, ${formatWon(busiest.amount)}`
              : '변동비를 쓴 날이 없어요'
          }
        />
        <Prose size='sm' tone='muted'>
          고정비는 빼고 변동비만 날마다 더했어요
        </Prose>
      </Section>
    </ScreenScroll>
  );
}

/** 폴백 안내(PRD 4.6 표). 폴백은 코드가 고른 틀 문장을 보인다 */
const FALLBACK = {
  'no-model': '모델이 없어 앱이 고른 사실만 보여 줘요',
  'load-failed': '모델을 불러오지 못해 앱이 고른 사실만 보여 줘요',
  'check-failed': '회고를 엮지 못해 앱이 고른 사실만 보여 줘요',
  'save-failed': '회고를 저장하지 못해 앱이 고른 사실만 보여 줘요',
  'stalled': '모델이 응답하지 않아 앱이 고른 사실만 보여 줘요',
} as const;

/** 회고 카드의 문장. 폴백에는 제안이 없다 */
type Told = Pick<Output, 'headline' | 'insights'> & { suggestion?: string };

/** 저장한 회고를 쓴 모델. 레지스트리에서 빠진 모델이면 이름 없이 쓴다 */
function author(modelId: string) {
  const name = MODELS.find(m => m.id === modelId)?.name;
  return name
    ? render('{name}{이/가} 기기 안에서 엮은 회고예요', { name })
    : '기기 안에서 엮은 회고예요';
}

/**
 * 회고 문장 영역의 상태(DESIGN.md 4.4): 진행 중, 기록 부족, 고정비 미기록 알림, 생성 중, 폴백, 저장본, 취소.
 * 진행 중·기록 부족을 뺀 상태는 한 카드이고, 맨 위 상태 줄이 늘 있는 live region이다. 상태가 바뀌면 스크린 리더가 그
 * 줄을 읽는다("쓰는 중" → "…가 기기 안에서 엮은 회고예요"). 카드를 상태마다 새로 붙이면 그 안의 live region은 처음
 * 내용을 읽지 않는다(5차 검증 021)
 */
function Narrative({
  ongoing,
  enough,
  saved,
  stale,
  picked,
  generation,
  unrecorded,
  onGenerate,
  onSkipFixed,
  onRecordFixed,
  onCancel,
  onModels,
}: {
  ongoing: boolean;
  enough: boolean;
  saved: { facts: KeyedFacts; output: Output; modelId: string } | undefined;
  /** 저장본을 만든 뒤 그 달 기록이 바뀌었다. 다시 만들기는 헤더에 있다 */
  stale: boolean;
  /** 폴백에서 코드가 고른 틀 문장 */
  picked: { facts: KeyedFacts; output: Told } | undefined;
  generation: Generation;
  unrecorded: Array<{ id: number; name: string; amount: number; date: string }>;
  onGenerate: () => void;
  onSkipFixed: () => void;
  onRecordFixed: (id: number) => void;
  onCancel: () => void;
  onModels: () => void;
}) {
  if (ongoing) {
    return (
      <Notice
        title='이번 달이 끝나면 회고를 만들어요'
        body='진행 중인 기간은 지표와 차트만 보여 줘요'
      />
    );
  }
  if (!enough) {
    return (
      <Notice
        title='기록이 부족해요'
        body={`변동비 지출이 ${MIN_RECORDS}건 이상 있어야 회고를 만들어요`}
      />
    );
  }

  // 상태 줄: 생성 중과 저장본에서는 흐린 머리말, 나머지에서는 카드의 첫 문장이다
  let status: { text: string; lead: boolean };
  let body: ReactNode;
  if (generation.status === 'writing') {
    // 첫 토큰 전에는 모델을 올리고(몇 초) 기록을 읽는다(폰에서 수십 초). 멈춘 것처럼 보이지 않게 단계를 나눠 쓰고,
    // 상태 줄 옆에 스피너와 경과 시간을 둔다
    status = {
      text: generation.retrying
        ? '다시 쓰는 중'
        : generation.started
          ? '쓰는 중'
          : generation.loaded
            ? '기록을 읽는 중이에요'
            : '모델을 준비하는 중이에요',
      lead: false,
    };
    body = (
      <>
        {!generation.started && (
          <Prose size='sm' tone='muted'>
            1분쯤 걸릴 수 있어요. 다른 앱으로 가거나 이 화면을 나가면 멈춰요
          </Prose>
        )}
        {generation.sentences.map((sentence, i) => (
          <Prose key={sentence} size={i === 0 ? 'xl' : 'md'}>
            {sentence}
          </Prose>
        ))}
        <Button label='취소' variant='secondary' className='self-start' onPress={onCancel} />
      </>
    );
  } else if (generation.status === 'fallback') {
    // 상태 줄은 저장본의 "…가 기기 안에서 엮은 회고예요"처럼 문장 위의 흐린 머리말이다. 저장본이 있는 기간에서
    // 다시 만들기가 실패하면 저장본을 그대로 보인다. 덮어쓰기는 성공했을 때만이다(PRD 4.6). 그때 다시 만들기는
    // 헤더에 있어 카드에는 모델 관리만 둔다(6차 032)
    const modelProblem =
      generation.reason === 'no-model' ||
      generation.reason === 'load-failed' ||
      generation.reason === 'stalled';
    status = {
      text: saved ? '다시 만들지 못해 저장한 회고를 보여 줘요' : FALLBACK[generation.reason],
      lead: false,
    };
    const shownSentences = saved ?? picked;
    body = (
      <>
        {shownSentences && (
          <Sentences facts={shownSentences.facts} output={shownSentences.output} />
        )}
        {(!saved || modelProblem) && (
          // 동작은 문장 목록과 떨어뜨린다(6차 034)
          <Stack direction='row' wrap className='mt-3 gap-3'>
            {!saved && generation.reason !== 'no-model' && (
              <Button
                label={generation.reason === 'check-failed' ? '다시 만들기' : '다시 시도'}
                variant='secondary'
                onPress={onGenerate}
              />
            )}
            {modelProblem && (
              <Button label='모델 관리로 이동' variant='secondary' onPress={onModels} />
            )}
          </Stack>
        )}
      </>
    );
  } else if (unrecorded.length > 0) {
    status = { text: '기록하지 않은 고정비가 있어요', lead: true };
    body = (
      <>
        <Prose size='sm' tone='muted'>
          빠뜨리면 고정비 합계와 수입 대비 지출률이 틀려요. 기록하거나 그대로 만들 수 있어요
        </Prose>
        {/* 줄 사이 간격은 줄 자신의 여백만 쓴다 */}
        <View>
          {unrecorded.map(item => (
            <Row
              key={item.id}
              label={`${item.name} 기록, ${Number(item.date.slice(8))}일 결제 · 예상 ${formatWon(item.amount)}`}
              onPress={() => onRecordFixed(item.id)}
            >
              <Stack className='flex-1 gap-1'>
                <Text>{item.name}</Text>
                <Text size='sm' tone='muted' className='tabular-nums'>
                  {`${Number(item.date.slice(8))}일 결제 · 예상 ${formatWon(item.amount)}`}
                </Text>
              </Stack>
              <Text size='sm' className='text-fg-brand'>
                기록
              </Text>
            </Row>
          ))}
        </View>
        <Button
          label='그대로 만들기'
          variant='secondary'
          className='self-start'
          onPress={onSkipFixed}
        />
      </>
    );
  } else if (saved) {
    status = stale
      ? { text: '회고를 만든 뒤 기록이 바뀌었어요', lead: true }
      : { text: author(saved.modelId), lead: false };
    body = <Sentences facts={saved.facts} output={saved.output} />;
  } else {
    status = {
      text: generation.status === 'cancelled' ? '만들기를 취소했어요' : '아직 회고가 없어요',
      lead: true,
    };
    body = (
      <Button label='회고 만들기' variant='secondary' className='self-start' onPress={onGenerate} />
    );
  }

  const busy = generation.status === 'writing';
  return (
    <Card className='gap-3'>
      {/* 스피너와 경과 시간은 live region 밖에 둔다. 안에 두면 초마다 다시 읽는다 */}
      <View className='flex-row items-center gap-2'>
        {busy && (
          // 색을 주지 않으면 Android가 앱 테마의 강조색(brand)으로 그린다(DESIGN.md 3.5 앱 테마)
          <View testID='retro-busy' importantForAccessibility='no-hide-descendants'>
            <ActivityIndicator size='small' />
          </View>
        )}
        <View accessibilityLiveRegion='polite' collapsable={false} className='flex-1'>
          <Prose size={status.lead ? 'md' : 'sm'} tone={status.lead ? 'default' : 'muted'}>
            {status.text}
          </Prose>
        </View>
        {busy && <Elapsed />}
      </View>
      {body}
    </Card>
  );
}

/** 생성을 시작한 뒤 지난 시간. 기다림이 길어 멈춘 게 아님을 보인다. 스크린 리더에는 숨긴다 */
function Elapsed() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <View importantForAccessibility='no-hide-descendants'>
      <Text size='sm' tone='muted' className='tabular-nums'>
        {`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`}
      </Text>
    </View>
  );
}

/** 회고 문장(저장본, 폴백). 값은 facts 스냅샷으로 채우고 brand 글자로 강조한다 */
function Sentences({ facts, output }: { facts: KeyedFacts; output: Told }) {
  const follow = followSentence(facts);
  const fill = {
    values: factValues(facts),
    // 서술어 값("29,000원 늘었어요")은 숫자만 강조한다
    predicates: new Set(
      facts.groups.flatMap(g => g.facts.filter(f => f.kind === 'predicate').map(f => f.key)),
    ),
  };
  return (
    <Stack className='gap-4'>
      <Emphasized text={output.headline} fill={fill} className='text-xl' heading />
      <Stack className='gap-3'>
        {output.insights.map(insight => (
          <Emphasized key={insight.about} text={insight.text} fill={fill} className='text-md' />
        ))}
        {/* 지난달 제안이 어떻게 됐는지는 LLM이 고르지 않고 늘 이번 제안 위에 쓴다(PRD 4.6) */}
        {follow ? <Emphasized text={follow} fill={fill} className='text-md' /> : null}
      </Stack>
      {output.suggestion ? (
        <View className='rounded-lg bg-surface-muted px-4 py-3'>
          <Emphasized text={output.suggestion} fill={fill} className='text-md' />
        </View>
      ) : null}
    </Stack>
  );
}

/** DS Text는 문자열만 받아(DS 알려진 동작 6) 강조는 중첩 RN Text로 그린다 */
function Emphasized({
  text,
  fill,
  className,
  heading = false,
}: {
  text: string;
  fill: { values: Record<string, string>; predicates: ReadonlySet<string> };
  className: string;
  heading?: boolean;
}) {
  const parts = renderParts(text, fill.values, fill.predicates);
  // 낱말 단위로 줄을 바꾼다. 조각이 공백 없이 이어지면("배달" + "이") 그 사이도 묶는다(src/ui/prose.tsx)
  const joined = (i: number) => i > 0 && !/\s$/.test(parts[i - 1].text);
  return (
    <RNText
      accessibilityRole={heading ? 'header' : undefined}
      accessibilityLabel={parts.map(part => part.text).join('')}
      className={`font-sans text-fg ${className}`}
    >
      {parts.map((part, i) =>
        part.value ? (
          <RNText key={i} className='text-fg-brand tabular-nums'>
            {wrapWords(part.text, joined(i))}
          </RNText>
        ) : (
          wrapWords(part.text, joined(i))
        ),
      )}
    </RNText>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <Card className='gap-2'>
      <Prose>{title}</Prose>
      <Prose size='sm' tone='muted'>
        {body}
      </Prose>
    </Card>
  );
}
