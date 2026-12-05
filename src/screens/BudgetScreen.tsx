import { Button, Card, Input, Label, Stack, Text } from '@eeennsu/native';
import { useNavigation } from '@react-navigation/native';
import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { ScrollView, View } from 'react-native-css/components';

import { type BudgetRow, allBudgets, setBudget } from '../db/budgets';
import type { CategoryRow } from '../db/lists';
import { budgetForMonth } from '../domain/budget';
import { anchorLook } from '../domain/categoryLook';
import { amountText, editAmount, leadingEmoji } from '../domain/entry';
import { formatWon } from '../domain/format';
import { mutate, useQuery, useToday } from '../state/data';
import { useLists } from '../state/lists';
import { CategoryAnchor } from '../ui/categoryAnchor';
import { FormFrame } from '../ui/keyboard';
import { Prose } from '../ui/prose';

/**
 * 예산(PRD 4.3). 월 총예산과 선택형 카테고리 예산. 이번 달부터 적용하고 다음 달에도 이어 쓴다.
 * 지난 달의 예산은 고치지 않는다(지난 회고의 기준이 바뀌지 않게)
 */
export function BudgetScreen() {
  const today = useToday();
  const lists = useLists();
  const budgets = useQuery('budgets', allBudgets);
  if (!lists || !budgets) return null;
  const month = today.slice(0, 7);
  const current = budgetForMonth(budgets, month);
  // 숨긴 카테고리도 예산이 남아 있으면 칸을 보인다. 칸이 없으면 홈 게이지·합 경고·회고에 계속 쓰이는데 비울 길이 없다
  const budgeted = new Set(current?.categoryBudgets.map(c => c.categoryId));
  return (
    <BudgetForm
      month={month}
      current={current}
      categories={lists.categories.filter(
        c => c.type === 'expense' && (!c.hidden || budgeted.has(c.id)),
      )}
    />
  );
}

/** 한 줄 배치에서 금액 칸 말고 줄이 쓰는 폭(dp): 화면 여백 14×2 + 카드 안쪽 20×2 + 카드 테두리 2 + 앵커 28 + 이름 칸 96 + 간격 11×3 */
const ROW_FIXED = 227;
/** 글자 100%에서 7자리 금액 "1,000,000"의 폭(dp). 칸 글자 17에 고정폭 숫자 0.6em×7 + 쉼표 0.3em×2 */
const AMOUNT_WIDTH = 82;
/** 글자 100%에서 "원"(15)의 폭(dp). 한글 한 자는 1em 남짓이다 */
const UNIT_WIDTH = 16;
/** 금액 칸의 좌우 안쪽 여백 14×2와 테두리(dp) */
const FIELD_PADDING = 32;

/**
 * 카테고리 금액 칸을 이름 아래 줄로 내릴지. 한 줄에 앵커 · 이름 · 칸 · "원"을 두면 남는 칸 폭에 7자리 금액이 들어가야 한다.
 * 글자 크기 하나만 보면 좁은 폰(360dp)의 129%에서 잘린다(평가 2회차). 에뮬레이터(393dp) 130%에서 잰 칸 폭 148과 이 식의 145가 맞는다
 */
export function stackBudgetRow(width: number, fontScale: number) {
  const field = width - ROW_FIXED - UNIT_WIDTH * fontScale;
  return field < AMOUNT_WIDTH * fontScale + FIELD_PADDING;
}

function BudgetForm({
  month,
  current,
  categories,
}: {
  month: string;
  current: BudgetRow | undefined;
  categories: CategoryRow[];
}) {
  const navigation = useNavigation();
  const { width, fontScale } = useWindowDimensions();
  const stacked = stackBudgetRow(width, fontScale);
  const [total, setTotal] = useState(current ? String(current.total) : '');
  const [perCategory, setPerCategory] = useState<Record<number, string>>(() =>
    Object.fromEntries((current?.categoryBudgets ?? []).map(c => [c.categoryId, String(c.amount)])),
  );
  const categorySum = Object.values(perCategory).reduce((n, v) => n + Number(v || 0), 0);
  const invalid = total === '' || Number(total) <= 0;
  // 쓰는 동안 버튼을 끄고, 실패하면 이유를 상태 줄에 쓴다(입력 시트와 같다)
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    if (invalid || saving) return;
    const categoryBudgets = Object.entries(perCategory)
      .filter(([, value]) => Number(value) > 0)
      .map(([id, value]) => ({ categoryId: Number(id), amount: Number(value) }));
    setSaving(true);
    setFailed(false);
    try {
      await mutate(db => setBudget(db, month, Number(total), categoryBudgets));
    } catch (error) {
      console.error(error);
      setSaving(false);
      setFailed(true);
      return;
    }
    navigation.goBack();
  };

  return (
    <FormFrame>
      <ScrollView
        className='flex-1'
        contentContainerClassName='gap-3 px-4 pb-8 pt-1'
        keyboardShouldPersistTaps='handled'
      >
        <Card className='gap-6'>
          <Prose size='sm' tone='muted'>
            {`${Number(month.slice(5))}월부터 적용하고 다음 달에도 이어 써요. 지난 달의 예산은 바뀌지 않아요. 고정비는 예산에 넣지 않아요`}
          </Prose>
          <Stack className='gap-1'>
            <Label htmlFor='total'>월 예산</Label>
            <Stack direction='row' align='center' className='gap-2'>
              <Input
                id='total'
                label='월 예산'
                kind='number'
                size='lg'
                value={amountText(total)}
                onValueChange={text => setTotal(editAmount(total, text))}
                className='flex-1 pl-4 pr-4 text-xl tabular-nums'
              />
              <Text size='lg'>원</Text>
            </Stack>
          </Stack>
        </Card>
        <Card className='gap-4'>
          <Stack className='gap-1'>
            <Text heading='2' size='lg'>
              카테고리 예산
            </Text>
            <Prose size='sm' tone='muted'>
              정하고 싶은 카테고리만 적어요. 비우면 그 카테고리는 예산이 없어요
            </Prose>
          </Stack>
          {categories.map(category => {
            const value = perCategory[category.id] ?? '';
            const name = (
              <>
                <CategoryAnchor look={anchorLook(category)} />
                <Stack className={stacked ? 'flex-1' : 'w-24'}>
                  {/* 이모지 앵커면 이름에서 이모지를 뗀다(이모지뿐인 이름은 그대로, leadingEmoji) */}
                  <Label htmlFor={`category-${category.id}`}>
                    {leadingEmoji(category.name).rest}
                  </Label>
                  {category.hidden && (
                    <Text size='sm' tone='muted'>
                      숨김
                    </Text>
                  )}
                </Stack>
              </>
            );
            const field = (
              <>
                <Input
                  id={`category-${category.id}`}
                  label={`${category.name} 예산`}
                  kind='number'
                  size='lg'
                  value={amountText(value)}
                  onValueChange={text =>
                    setPerCategory(p => ({ ...p, [category.id]: editAmount(value, text) }))
                  }
                  className='flex-1 pl-4 pr-4 tabular-nums'
                />
                <Text>원</Text>
              </>
            );
            return stacked ? (
              <Stack key={category.id} className='gap-1'>
                <Stack direction='row' align='center' className='gap-3'>
                  {name}
                </Stack>
                <Stack direction='row' align='center' className='gap-3'>
                  {field}
                </Stack>
              </Stack>
            ) : (
              <Stack key={category.id} direction='row' align='center' className='gap-3'>
                {name}
                {field}
              </Stack>
            );
          })}
          {categorySum > Number(total || 0) && Number(total) > 0 && (
            <Prose size='sm' tone='muted' className='tabular-nums'>
              {`카테고리 예산의 합(${formatWon(categorySum)})이 월 예산보다 커요`}
            </Prose>
          )}
        </Card>
      </ScrollView>
      <View className='px-4 pb-4 pt-3'>
        <View accessibilityLiveRegion='polite' collapsable={false}>
          {(invalid || failed) && (
            <Text size='sm' tone={failed ? 'danger' : 'muted'} className='pb-2'>
              {failed ? '저장하지 못했어요. 다시 눌러 주세요' : '월 예산을 입력해 주세요'}
            </Text>
          )}
        </View>
        <Button
          label='저장'
          size='lg'
          disabled={invalid || saving}
          onPress={save}
          className='w-full'
        />
      </View>
    </FormFrame>
  );
}
