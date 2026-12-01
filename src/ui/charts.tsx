import { Text, cn } from '@eeennsu/native';
import type { ReactNode } from 'react';
import { useId, useState } from 'react';
import { useCssElement } from 'react-native-css';
import { View } from 'react-native-css/components';
import Svg, { Circle, Defs, Line, Pattern, Rect, Text as SvgText } from 'react-native-svg';

import type { CategoryColor } from '../domain/categoryLook';
import { Prose } from './prose';

/**
 * 회고 차트(docs/DESIGN.md 4.4): 카테고리 도넛, 일별 막대, 회고 목록의 달별 막대. 조각 5~6개, 막대 12~31개라 그리기만 하면 되어
 * Skia·victory-native를 들이지 않고 DS 아이콘이 이미 쓰는 react-native-svg로 그린다(PRD 13장).
 * 색은 DS 클래스(stroke-brand, fill-fg-muted)를 react-native-css가 SVG prop으로 옮긴다. JS에 색 값을 두지 않는다
 */

const strokeMapping = {
  className: { target: false, nativeStyleMapping: { stroke: 'stroke' } },
} as const;
const fillMapping = { className: { target: false, nativeStyleMapping: { fill: 'fill' } } } as const;

function Ring(props: React.ComponentProps<typeof Circle> & { className: string }) {
  return useCssElement(Circle, props, strokeMapping);
}

function Divider(props: React.ComponentProps<typeof Line> & { className: string }) {
  return useCssElement(Line, props, strokeMapping);
}

function Bar(props: React.ComponentProps<typeof Rect> & { className: string }) {
  return useCssElement(Rect, props, fillMapping);
}

function Label(props: React.ComponentProps<typeof SvgText> & { className: string }) {
  return useCssElement(SvgText, props, fillMapping);
}

/** 테두리만 그린 막대. 진행 중인 달처럼 아직 정해지지 않은 값이다 */
function OutlineBar(props: React.ComponentProps<typeof Rect> & { className: string }) {
  return useCssElement(Rect, props, strokeMapping);
}

/**
 * 조각 색. 카테고리가 가진 슬롯 1~7(주황 · 파랑 · 노랑 · 분홍 · 보라 · 하늘 · 갈색, global.css의 chart-2~8)을 따르고,
 * 색이 없는 카테고리와 회고의 "그 외 N개"는 옅은 회색이다. Tailwind는 글자 그대로 있는 클래스만 만들어 표로 둔다
 */
export const COLOR_STROKE: Record<CategoryColor, string> = {
  1: 'stroke-chart-2',
  2: 'stroke-chart-3',
  3: 'stroke-chart-4',
  4: 'stroke-chart-5',
  5: 'stroke-chart-6',
  6: 'stroke-chart-7',
  7: 'stroke-chart-8',
};
/** 색 없는 조각의 회색. 색 조각보다 물러나 보이게 옅게 둔다 */
const REST_OPACITY = 0.45;

const sliceClass = (color: CategoryColor | null) =>
  color ? COLOR_STROKE[color] : 'stroke-fg-muted';
const sliceOpacity = (color: CategoryColor | null) => (color ? 1 : REST_OPACITY);

/**
 * "그 외 N개"의 빗금. 회색 조각 위에 45도 빗금을 덮어 카테고리 하나인 회색 조각과 묶음을 가른다. 선 색은 다른 SVG와 같이
 * 클래스(stroke-fg-muted)로 정한다. 패턴 id는 Svg마다 달라야 한 화면의 도넛과 견본이 서로 덮지 않는다
 */
function Hatch({ id, cell, angle = 45 }: { id: string; cell: number; angle?: number }) {
  return (
    <Defs>
      <Pattern
        id={id}
        width={cell}
        height={cell}
        patternUnits='userSpaceOnUse'
        patternTransform={`rotate(${angle})`}
      >
        <Divider
          className='stroke-fg-muted'
          x1={0}
          y1={0}
          x2={0}
          y2={cell}
          strokeWidth={cell / 3}
        />
      </Pattern>
    </Defs>
  );
}

/** useId의 ':'는 url(#…) 참조를 깨뜨릴 수 있어 걷어 낸다 */
const useHatchId = () => `hatch${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

/**
 * 조각 색 견본. 표의 줄 앞에 두어 조각과 줄을 잇는다(같은 %가 둘이어도 구분된다). 스크린 리더는 줄 글자를 읽는다.
 * rest는 여러 카테고리를 묶은 조각(회고의 "그 외")이라 색이 있어도 회색이다
 */
export function Swatch({
  color,
  rest = false,
  testID,
}: {
  color: CategoryColor | null;
  rest?: boolean;
  testID?: string;
}) {
  const shown = rest ? null : color;
  const hatch = useHatchId();
  return (
    <View accessibilityElementsHidden importantForAccessibility='no-hide-descendants'>
      <Svg width={12} height={12}>
        {rest && <Hatch id={hatch} cell={3} />}
        <Ring
          testID={testID}
          className={sliceClass(shown)}
          strokeOpacity={sliceOpacity(shown)}
          cx={6}
          cy={6}
          r={3}
          fill='none'
          strokeWidth={6}
        />
        {rest && (
          <Circle
            testID={testID && `${testID}-hatch`}
            cx={6}
            cy={6}
            r={3}
            fill='none'
            stroke={`url(#${hatch})`}
            strokeWidth={6}
          />
        )}
        {/* 옅은 회색 견본도 카드 바탕에서 보이게 테두리를 긋는다(5차 028) */}
        {!shown && (
          <Ring
            testID={testID && `${testID}-border`}
            className='stroke-border'
            cx={6}
            cy={6}
            r={5.5}
            fill='none'
            strokeWidth={1}
          />
        )}
      </Svg>
    </View>
  );
}

/**
 * key는 이름이 아니라 카테고리 id로 만든다. 이름은 겹칠 수 있다. rest는 여러 카테고리를 묶은 조각이다.
 * color는 카테고리의 슬롯이고 없으면 회색이다
 */
export type Slice = {
  key: string;
  label: string;
  amount: number;
  rest?: boolean;
  color: CategoryColor | null;
};

const LABEL_FONT = 14;
const LABEL_HEIGHT = 16;
/** 고리 바깥에서 글자까지의 틈(조각에 붙어 보이지 않게) */
const LABEL_GAP = 18;
const MIN_MARGIN = 28;
/** 글자 하나를 0.75em으로 넉넉히 잡은 폭. 테스트가 같은 값으로 겹침을 잰다 */
export const labelWidth = (text: string) => text.length * LABEL_FONT * 0.75;

/**
 * 표의 % 열 폭 클래스. 폭을 고정해 줄마다 오른쪽 끝을 맞추고, 글자 배율(fontScale)을 따라 키워 "100%"가 두 줄로 꺾이지 않게 한다.
 * sm 13px(global.css 밀도)에서 "100%"를 2.7em(35px)로 잡으면 w-12(48)는 1.37배, w-16(64)은 1.82배, w-20(80)은 2.28배까지 든다.
 * Tailwind가 만들도록 클래스는 글자 그대로 적는다. 글자 크기나 간격 키를 바꾸면 이 경계도 다시 잰다(global.css)
 */
export const percentWidth = (fontScale: number) =>
  fontScale >= 1.7 ? 'w-20' : fontScale >= 1.3 ? 'w-16' : 'w-12';

// 클래스는 Tailwind가 만들도록 글자 그대로 적는다. 폭은 DS 간격 키 × 4px(24 · 32 · 40 · 48 · 64 · 80 · 96)
const AMOUNT_WIDTHS = [
  ['min-w-24', 96],
  ['min-w-32', 128],
  ['min-w-40', 160],
  ['min-w-48', 192],
  ['min-w-64', 256],
  ['min-w-80', 320],
  ['min-w-96', 384],
] as const;
/** 금액 글자 md 15px(global.css 밀도). 숫자 0.6em · 쉼표 0.3em · "원" 1em로 넉넉히 잡는다 */
const AMOUNT_FONT = 15;
const amountEm = (text: string) =>
  [...text].reduce((n, c) => n + (c === '원' ? 1 : /[0-9]/.test(c) ? 0.6 : 0.3), 0);

/**
 * 표의 금액 칸 폭 클래스. 한 표의 모든 줄이 같은 클래스를 써야 % 열의 오른쪽 끝이 줄마다 같다. 금액이 최소 폭을 넘으면 칸이
 * 글자만큼 늘어 자릿수마다 폭이 달라지고 왼쪽 % 칸이 밀렸다(200%). 그 표의 가장 긴 금액이 글자 배율에서 드는 가장 작은
 * 최소 폭이다. 어림이 모자라도 글자가 잘리지 않게 `w`가 아니라 `min-w`다. md 크기나 간격 키를 바꾸면 다시 잰다(global.css)
 */
export const amountWidth = (amounts: string[], fontScale: number) =>
  amountBucket(amounts, fontScale)[0];

const amountBucket = (amounts: string[], fontScale: number) => {
  const px = Math.max(0, ...amounts.map(amountEm)) * AMOUNT_FONT * fontScale;
  return AMOUNT_WIDTHS.find(([, width]) => px <= width) ?? AMOUNT_WIDTHS[AMOUNT_WIDTHS.length - 1];
};

/** 줄이 이름 말고 쓰는 폭(dp): 화면 여백 14×2 + 카드 안쪽 20×2 + 카드 테두리 2 + 견본 12 + 간격 11×3 */
const CHART_ROW_FIXED = 115;
/** 글자 100%에서 "주거·통신" 같은 이름이 한 줄에 드는 폭(dp). md 15px × 4.5자 */
const CHART_NAME_WIDTH = 68;
const PERCENT_PX = { 'w-12': 48, 'w-16': 64, 'w-20': 80 } as const;

/**
 * 표의 줄을 두 단(윗단 견본 + 이름, 아랫단 오른쪽에 % · 금액)으로 쌓을지. 한 줄에 두면 이름 칸에 남는 폭이 이름이 한 줄에
 * 드는 폭(68 × 배율)보다 좁을 때다. 글자 배율만 보면 좁은 폰(360dp)이나 긴 금액에서 틀려 `stackBudgetRow`처럼 화면 폭과 그 표의
 * 금액 칸 폭을 같이 본다. 한 표가 모두 같은 모양이어야 해서 줄마다가 아니라 표마다 한 번 정한다. 값을 바꾸면 global.css 주석의 곳을 같이 본다
 */
export function stackChartRow(width: number, fontScale: number, amounts: string[]) {
  const columns = PERCENT_PX[percentWidth(fontScale)] + amountBucket(amounts, fontScale)[1];
  return width - CHART_ROW_FIXED - columns < CHART_NAME_WIDTH * fontScale;
}

/**
 * 표 줄의 안쪽(견본 · 이름 · % · 금액). 한 단이면 한 줄에 놓고, 두 단이면 윗단에 견본과 이름, 아랫단 오른쪽에 % · 금액을 둔다.
 * 두 단은 부모 Row에 `column`을 줘야 한다. % · 금액 칸의 클래스가 같아 아랫단의 오른쪽 끝도 줄마다 같다
 */
export function ShareLine({
  swatch,
  name,
  percent,
  amount,
  percentClass,
  amountClass,
  stacked,
}: {
  swatch: ReactNode;
  name: string;
  percent: string;
  amount: string;
  percentClass: string;
  amountClass: string;
  stacked: boolean;
}) {
  const title = <Prose className='flex-1'>{name}</Prose>;
  const numbers = (
    <>
      {/* 금액 자릿수가 달라도 % 열이 곧게 서게 폭을 고정하고, 큰 글자에서는 글자 배율을 따라 키운다 */}
      <Text size='sm' tone='muted' className={cn(percentClass, 'text-right tabular-nums')}>
        {percent}
      </Text>
      <Text className={cn(amountClass, 'text-right tabular-nums')}>{amount}</Text>
    </>
  );
  return stacked ? (
    <>
      <View className='flex-row items-center gap-3'>
        {swatch}
        {title}
      </View>
      <View className='flex-row justify-end gap-3'>{numbers}</View>
    </>
  ) : (
    <>
      {swatch}
      {title}
      {numbers}
    </>
  );
}

/**
 * % 글자 자리. 각도 순서로 놓으며, 앞서 놓은 글자 상자와 겹치면 반지름 방향으로 글자 높이만큼 바깥으로 민다. 상자는 유한하고
 * 밀수록 어떤 상자와도 멀어져 끝에는 겹치지 않는 자리가 있다. 작은 조각이 여러 개 이어져도 겹치지 않는다. y는 글자 가운데다
 */
function placeLabels(
  slices: Slice[],
  percents: string[],
  fractions: number[],
  starts: number[],
  center: number,
  radius: number,
) {
  const placed: Array<{ i: number; x: number; y: number; w: number }> = [];
  slices.forEach((slice, i) => {
    // 색 없는 카테고리 조각은 3%부터 %를 적는다. 색으로 표의 줄을 이을 수 없어서다. 3% 밑은 글자끼리 뭉쳐 표로 넘긴다(2026-11-29 사용자)
    const gray = !slice.rest && slice.color === null;
    if (!(fractions[i] >= 0.05 || (gray && fractions[i] >= 0.03))) return;
    const angle = -Math.PI / 2 + 2 * Math.PI * (starts[i] + fractions[i] / 2);
    const w = labelWidth(percents[i]);
    for (let k = 0; ; k++) {
      const x = center + (radius + k * LABEL_HEIGHT) * Math.cos(angle);
      const y = center + (radius + k * LABEL_HEIGHT) * Math.sin(angle);
      const clear = placed.every(
        o => Math.abs(o.x - x) >= (o.w + w) / 2 || Math.abs(o.y - y) >= LABEL_HEIGHT,
      );
      if (clear) {
        placed.push({ i, x, y, w });
        return;
      }
    }
  });
  return placed;
}

/**
 * 카테고리 도넛. 조각마다 바깥에 %를 적고, 같은 값의 표가 차트의 대체 텍스트다(DESIGN.md 4.4). 색은 카테고리를 따른다:
 * 순위를 따르면 같은 카테고리가 달마다 다른 색이 된다. 표의 견본이 조각과 이름을 잇는다
 */
export function Donut({ slices, percents }: { slices: Slice[]; percents: string[] }) {
  const hatch = useHatchId();
  const size = 200;
  const width = 26;
  const r = 62;
  const c = 2 * Math.PI * r;
  const total = slices.reduce((n, s) => n + s.amount, 0);
  const fractions = slices.map(s => (total > 0 ? s.amount / total : 0));
  // 조각마다 시작 위치(앞 조각들의 합)
  const starts = fractions.map((_, i) => fractions.slice(0, i).reduce((n, f) => n + f, 0));
  const labels = placeLabels(
    slices,
    percents,
    fractions,
    starts,
    size / 2,
    r + width / 2 + LABEL_GAP,
  );
  // % 글자가 Svg 밖으로 나가면 잘린다(48%의 %가 잘렸다). 글자 상자가 다 들어오게 고리 중심 기준 대칭으로 viewBox를 넓힌다
  const half = size / 2;
  const reachX = Math.max(
    half + MIN_MARGIN,
    ...labels.map(l => Math.abs(l.x - half) + l.w / 2 + 2),
  );
  const reachY = Math.max(half, ...labels.map(l => Math.abs(l.y - half) + LABEL_HEIGHT / 2 + 2));
  return (
    <View
      className='items-center'
      accessibilityElementsHidden
      importantForAccessibility='no-hide-descendants'
    >
      <Svg
        testID='donut'
        width={2 * reachX}
        height={2 * reachY}
        viewBox={`${half - reachX} ${half - reachY} ${2 * reachX} ${2 * reachY}`}
      >
        {/* 조각 고리가 -90도 돌아 있어 패턴도 같이 돈다. 견본과 같은 "/"가 되게 135도로 되돌린다 */}
        {slices.some(slice => slice.rest) && <Hatch id={hatch} cell={5} angle={135} />}
        {slices.map((slice, i) => {
          const fraction = fractions[i];
          const start = starts[i];
          const label = labels.find(l => l.i === i);
          return [
            <Ring
              key={`ring-${slice.key}`}
              testID={`slice-${slice.key}`}
              className={sliceClass(slice.rest ? null : slice.color)}
              strokeOpacity={sliceOpacity(slice.rest ? null : slice.color)}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill='none'
              strokeWidth={width}
              strokeDasharray={`${fraction * c} ${c}`}
              strokeDashoffset={-start * c}
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />,
            slice.rest && (
              <Circle
                key={`hatch-${slice.key}`}
                testID={`hatch-${slice.key}`}
                cx={size / 2}
                cy={size / 2}
                r={r}
                fill='none'
                stroke={`url(#${hatch})`}
                strokeWidth={width}
                strokeDasharray={`${fraction * c} ${c}`}
                strokeDashoffset={-start * c}
                transform={`rotate(-90 ${size / 2} ${size / 2})`}
              />
            ),
            // 색 없는 카테고리 조각은 작아도 %를 적는다. 색으로 표의 줄을 이을 수 없다
            label && (
              <Label
                key={`label-${slice.key}`}
                testID={`label-${slice.key}`}
                className='fill-fg-muted'
                x={label.x}
                y={label.y + 4}
                fontSize={14}
                textAnchor='middle'
              >
                {percents[i]}
              </Label>
            ),
          ];
        })}
        {/* 조각 사이에 카드 바탕색 틈을 둔다. 옅은 회색 조각끼리도 경계가 보인다(5차 028) */}
        {slices.length > 1 &&
          starts.map((start, i) => {
            const a = -Math.PI / 2 + 2 * Math.PI * start;
            return (
              <Divider
                key={`gap-${slices[i].key}`}
                testID={`gap-${slices[i].key}`}
                className='stroke-surface'
                x1={size / 2 + (r - width / 2 - 1) * Math.cos(a)}
                y1={size / 2 + (r - width / 2 - 1) * Math.sin(a)}
                x2={size / 2 + (r + width / 2 + 1) * Math.cos(a)}
                y2={size / 2 + (r + width / 2 + 1) * Math.sin(a)}
                strokeWidth={2}
              />
            );
          })}
      </Svg>
    </View>
  );
}

/** 일별 변동비 막대. 가장 많이 쓴 날만 brand다. 막대 아래에 summary("가장 많이 쓴 날은 …")를 글로 쓴다 */
export function DailyBars({
  days,
  summary,
}: {
  days: Array<{ date: string; amount: number }>;
  summary: string;
}) {
  const [width, setWidth] = useState(0);
  const height = 120;
  const labelHeight = 20;
  const max = Math.max(...days.map(d => d.amount), 1);
  const top = days.reduce((best, d) => (d.amount > best.amount ? d : best), days[0]);
  const step = width / Math.max(days.length, 1);
  const barWidth = Math.max(2, step * 0.6);
  return (
    <View className='w-full gap-2'>
      <View
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        className='w-full'
      >
        {width > 0 && (
          <Svg width={width} height={height + labelHeight}>
            {days.map((day, i) => {
              const barHeight = day.amount > 0 ? Math.max(2, (day.amount / max) * height) : 0;
              const x = i * step + (step - barWidth) / 2;
              const dayNumber = Number(day.date.slice(8));
              const showLabel = dayNumber === 1 || dayNumber % 5 === 0;
              return [
                <Bar
                  key={`bar-${day.date}`}
                  className={day === top && day.amount > 0 ? 'fill-brand' : 'fill-fg-muted'}
                  // 회색 막대도 카드 바탕과 3:1을 넘게 한다(라이트 약 3.1, 다크 약 4)
                  fillOpacity={day === top ? 1 : 0.7}
                  x={x}
                  y={height - barHeight}
                  width={barWidth}
                  height={barHeight}
                  rx={Math.min(3, barWidth / 2)}
                />,
                showLabel && (
                  <Label
                    key={`day-${day.date}`}
                    className='fill-fg-muted'
                    x={i * step + step / 2}
                    y={height + 14}
                    fontSize={12}
                    textAnchor='middle'
                  >
                    {String(dayNumber)}
                  </Label>
                ),
              ];
            })}
          </Svg>
        )}
      </View>
      <Prose size='sm' tone='muted' className='tabular-nums'>
        {summary}
      </Prose>
    </View>
  );
}

/**
 * 달별 변동비 막대(회고 목록, PRD 4.6 목록). 끝난 달 중 가장 많이 쓴 달만 brand이고, 진행 중인 달은 아직 정해지지
 * 않은 값이라 점선 테두리로 그린다. 막대 아래에 달 숫자, 그 아래 summary를 글로 쓴다(차트는 스크린 리더에서 숨긴다)
 */
export function MonthlyBars({
  months,
  ongoing,
  summary,
}: {
  months: Array<{ month: string; amount: number }>;
  /** 진행 중인 달(`YYYY-MM`) */
  ongoing: string;
  summary: string;
}) {
  const [width, setWidth] = useState(0);
  const height = 96;
  const labelHeight = 20;
  const max = Math.max(...months.map(m => m.amount), 1);
  const top = months
    .filter(m => m.month !== ongoing)
    .reduce<(typeof months)[number] | undefined>(
      (best, m) => (!best || m.amount > best.amount ? m : best),
      undefined,
    );
  const step = width / Math.max(months.length, 1);
  const barWidth = Math.max(2, step * 0.6);
  return (
    <View className='w-full gap-2'>
      <View
        accessibilityElementsHidden
        importantForAccessibility='no-hide-descendants'
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        className='w-full'
      >
        {width > 0 && (
          <Svg width={width} height={height + labelHeight}>
            {months.map((m, i) => {
              const barHeight = m.amount > 0 ? Math.max(2, (m.amount / max) * height) : 0;
              const x = i * step + (step - barWidth) / 2;
              const bar =
                m.month === ongoing ? (
                  <OutlineBar
                    key={`bar-${m.month}`}
                    className='stroke-fg-muted'
                    fill='none'
                    strokeWidth={1.5}
                    strokeDasharray='3 2'
                    x={x + 0.75}
                    y={height - Math.max(barHeight, 2) + 0.75}
                    width={Math.max(barWidth - 1.5, 1)}
                    height={Math.max(barHeight - 1.5, 1)}
                    rx={Math.min(3, barWidth / 2)}
                  />
                ) : (
                  <Bar
                    key={`bar-${m.month}`}
                    className={m === top && m.amount > 0 ? 'fill-brand' : 'fill-fg-muted'}
                    // 회색 막대도 카드 바탕과 3:1을 넘게 한다(일별 막대와 같다)
                    fillOpacity={m === top ? 1 : 0.7}
                    x={x}
                    y={height - barHeight}
                    width={barWidth}
                    height={barHeight}
                    rx={Math.min(3, barWidth / 2)}
                  />
                );
              return [
                bar,
                <Label
                  key={`month-${m.month}`}
                  className='fill-fg-muted'
                  x={i * step + step / 2}
                  y={height + 14}
                  fontSize={12}
                  textAnchor='middle'
                >
                  {String(Number(m.month.slice(5)))}
                </Label>,
              ];
            })}
          </Svg>
        )}
      </View>
      <Prose size='sm' tone='muted' className='tabular-nums'>
        {summary}
      </Prose>
    </View>
  );
}
