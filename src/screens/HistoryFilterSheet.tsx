import { Button, Input, Label, Stack, Text } from '@eeennsu/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native-css/components';

import { toLocalDate } from '../domain/date';
import { useToday } from '../state/data';
import { useLists } from '../state/lists';
import { type HistoryFilterState, filterRange, useHistoryFilter } from '../state/ui';
import { Choices, MultiChoices } from '../ui/layout';
import { Prose } from '../ui/prose';
import { Sheet } from '../ui/sheet';

const md = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;

/**
 * 내역 검색 시트(PRD 4.5, docs/DESIGN.md 4.4). 내역 헤더의 돋보기로 연다. 검색어(메모 · 가맹점 · 카테고리 이름),
 * 기간(월별 · 전체 · 직접), 지출/수입, 카테고리, 이유 태그를 고르고 "검색"으로 내역에 건다. 어느 달을 볼지는 내역 위의
 * ‹ ›가 맡는다
 */
export function HistoryFilterSheet() {
  const navigation = useNavigation();
  const today = useToday();
  const lists = useLists();
  const { filter, apply } = useHistoryFilter();
  const [draft, setDraft] = useState<HistoryFilterState>(() => {
    const range = filterRange(filter, today);
    return { ...filter, from: filter.from ?? range.from, to: filter.to ?? range.to };
  });
  const [picking, setPicking] = useState<'from' | 'to'>();
  // 돋보기로 열었으니 바로 검색어를 친다. 시트가 올라온 뒤에 키보드를 띄운다(입력 시트의 금액 칸과 같다)
  const searchRef = useRef<{ focus(): void; blur(): void }>(null);
  useEffect(() => {
    const timer = setTimeout(() => searchRef.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, []);
  if (!lists) return null;

  const set = (patch: Partial<HistoryFilterState>) => setDraft(d => ({ ...d, ...patch }));
  // 숨김은 지난 기록을 보존하므로(PRD 4.2) 숨긴 것도 고를 수 있게 보이는 것 뒤에 둔다. 걸려 있던 조건도 풀 수 있다
  const hiddenLast = <T extends { hidden: boolean }>(rows: T[]) => [
    ...rows.filter(r => !r.hidden),
    ...rows.filter(r => r.hidden),
  ];
  const hiddenMark = (row: { hidden: boolean }, label: string) =>
    row.hidden ? `${label} · 숨김` : label;
  const categories = hiddenLast(
    lists.categories.filter(c => draft.type === undefined || c.type === draft.type),
  ).map(c => ({
    value: c.id,
    label: hiddenMark(
      c,
      c.type === 'income' && draft.type === undefined ? `${c.name}(수입)` : c.name,
    ),
  }));
  const tags = hiddenLast(lists.reasonTags).map(t => ({
    value: t.id,
    label: hiddenMark(t, t.name),
  }));
  const from = draft.from ?? today;
  const to = draft.to ?? today;

  const submit = () => {
    const text = draft.text?.trim() || undefined;
    const next = { ...draft, text };
    apply(next.period === 'custom' ? next : { ...next, from: undefined, to: undefined });
    navigation.goBack();
  };

  const footer = (
    <View className='px-6 pb-3 pt-2'>
      <Button label='검색' icon='search' size='lg' className='w-full' onPress={submit} />
    </View>
  );

  return (
    <Sheet title='검색' onClose={() => navigation.goBack()} footer={footer}>
      <ScrollView
        className='shrink grow-0'
        contentContainerClassName='gap-4 px-6 pb-3 pt-1'
        keyboardShouldPersistTaps='handled'
      >
        <Stack className='gap-1'>
          <Label htmlFor='search'>검색어</Label>
          <Input
            ref={searchRef}
            id='search'
            label='검색어'
            value={draft.text ?? ''}
            onValueChange={text =>
              // 검색어를 처음 넣으면 한 달이 아니라 모든 기록에서 찾는다. 기간은 아래에서 다시 고를 수 있다
              set(
                !draft.text && text && draft.period === 'month'
                  ? { text, period: 'all' }
                  : { text },
              )
            }
            placeholder='메모, 가게, 카테고리'
            className='pl-4 pr-4'
          />
        </Stack>
        <Choices
          label='기간'
          options={[
            { value: 'month', label: '월별' },
            { value: 'all', label: '전체' },
            { value: 'custom', label: '직접' },
          ]}
          value={draft.period}
          onChange={period => period && set({ period })}
        />
        {draft.period === 'month' && (
          <Prose size='sm' tone='muted' className='-mt-3'>
            내역 위의 화살표로 달을 옮겨요
          </Prose>
        )}
        {draft.period === 'custom' && (
          <Stack className='gap-2'>
            <Label>범위</Label>
            <Stack direction='row' wrap align='center' className='gap-3'>
              {/* 날짜 대화상자를 여는 버튼이다. 칩(선택됨)으로 두면 스크린 리더가 "선택됨"으로 읽었다(5차 027) */}
              <Button
                label={md(from)}
                icon='calendar'
                variant='secondary'
                size='sm'
                onPress={() => setPicking('from')}
              />
              <Text tone='muted'>~</Text>
              <Button
                label={md(to)}
                icon='calendar'
                variant='secondary'
                size='sm'
                onPress={() => setPicking('to')}
              />
            </Stack>
          </Stack>
        )}
        {picking && (
          <DateTimePicker
            value={new Date(`${picking === 'from' ? from : to}T12:00:00`)}
            mode='date'
            onValueChange={(_, date) => {
              setPicking(undefined);
              const picked = toLocalDate(date);
              // 시작이 끝보다 늦으면 둘을 맞춘다
              if (picking === 'from') set({ from: picked, to: picked > to ? picked : to });
              else set({ to: picked, from: picked < from ? picked : from });
            }}
            onDismiss={() => setPicking(undefined)}
          />
        )}
        <Choices
          label='구분'
          options={[
            { value: 'expense', label: '지출' },
            { value: 'income', label: '수입' },
          ]}
          value={draft.type}
          onChange={type =>
            set({
              type,
              categoryIds: [],
              reasonTagIds: type === 'income' ? [] : draft.reasonTagIds,
            })
          }
          optional
        />
        <MultiChoices
          label='카테고리'
          options={categories}
          values={draft.categoryIds}
          onChange={categoryIds => set({ categoryIds })}
        />
        {draft.type !== 'income' && (
          <MultiChoices
            label='이유 태그'
            options={tags}
            values={draft.reasonTagIds}
            onChange={reasonTagIds => set({ reasonTagIds })}
          />
        )}
      </ScrollView>
    </Sheet>
  );
}
