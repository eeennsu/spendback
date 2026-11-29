import { Card, Chip, Stack, Text } from '@eeennsu/native';
import { useNavigation } from '@react-navigation/native';
import { Alert } from 'react-native';

import { suggestionAccuracy } from '../cards/inbox';
import { allBudgets } from '../db/budgets';
import { getSetting, setSetting, type Settings } from '../db/settings';
import { insertSample } from '../dev/sample';
import { budgetForMonth } from '../domain/budget';
import { formatWon } from '../domain/format';
import { hasModel } from '../native/files';
import { useListenerEnabled } from '../state/cards';
import { mutate, useQuery, useToday } from '../state/data';
import { useLists } from '../state/lists';
import { modelFor } from '../state/retro';
import { applyTheme } from '../state/theme';
import { Row, ScreenScroll } from '../ui/layout';
import { Prose } from '../ui/prose';

/**
 * 설정(docs/DESIGN.md 4.4). 하단 탭의 네 번째다. 묶은 목록이고 줄은 하위 화면으로 간다.
 * 파괴적 동작(가져오기 전체 교체)은 백업 화면 안, 맨 아래에 있다
 */
export function SettingsScreen() {
  const navigation = useNavigation();
  const today = useToday();
  const lists = useLists();
  const listenerEnabled = useListenerEnabled();
  const data = useQuery('settings', async db => ({
    budgets: await allBudgets(db),
    modelId: await getSetting(db, 'model'),
    theme: await getSetting(db, 'theme'),
    accuracy: await suggestionAccuracy(db),
  }));
  if (!lists || !data) return null;

  const budget = budgetForMonth(data.budgets, today.slice(0, 7));
  const model = modelFor(data.modelId);
  const items = lists.fixedCosts.filter(f => !f.hidden).length;
  const theme = data.theme ?? 'system';

  return (
    <ScreenScroll>
      <Group title='기록'>
        <Link label='카테고리' onPress={() => navigation.navigate('Categories')} />
        <Link label='이유 태그' onPress={() => navigation.navigate('ReasonTags')} />
        <Link
          label='카드 알림으로 기록'
          detail={cardsDetail(listenerEnabled, data.accuracy)}
          onPress={() => navigation.navigate('Cards')}
        />
      </Group>
      {/* 묶음 제목과 줄 이름이 같아지지 않게("예산" 안의 "예산") 예산과 고정비를 한 묶음으로 둔다 */}
      <Group title='예산과 고정비'>
        <Link
          label='예산'
          detail={
            budget
              ? `월 ${formatWon(budget.total)} · ${Number(budget.effectiveFrom.slice(5))}월부터`
              : '아직 정하지 않았어요'
          }
          onPress={() => navigation.navigate('Budget')}
        />
        <Link
          label='고정비 항목'
          detail={items > 0 ? `${items}개` : '아직 없어요'}
          onPress={() => navigation.navigate('FixedCosts')}
        />
      </Group>
      {/* 모델은 회고와 카드 알림 추천이 함께 쓴다(7차 044) */}
      <Group title='기기 안 모델'>
        <Link
          label='모델 관리'
          detail={hasModel(model) ? `사용 중 · ${model.name}` : '모델 없음'}
          onPress={() => navigation.navigate('Models')}
        />
      </Group>
      <Group title='화면 테마'>
        <Stack direction='row' wrap className='gap-3 py-2'>
          {THEMES.map(({ value, label }) => (
            <Chip
              key={value}
              label={label}
              selected={theme === value}
              onPress={() => {
                applyTheme(value);
                void mutate(db => setSetting(db, 'theme', value));
              }}
            />
          ))}
        </Stack>
      </Group>
      <Group title='데이터'>
        <Link
          label='백업'
          detail='내보내기 · 가져오기'
          onPress={() => navigation.navigate('Backup')}
        />
      </Group>
      {__DEV__ && (
        <Group title='개발'>
          <Link
            label='샘플 데이터 넣기'
            detail='개발 빌드에만 있어요. 지난 두 달의 기록을 더해요'
            onPress={() =>
              Alert.alert('샘플 데이터를 넣을까요?', '지금 기록에 더해져요.', [
                { text: '취소', style: 'cancel' },
                { text: '넣기', onPress: () => void mutate(db => insertSample(db, today)) },
              ])
            }
          />
        </Group>
      )}
    </ScreenScroll>
  );
}

const THEMES: { value: Settings['theme']; label: string }[] = [
  { value: 'system', label: '시스템 설정' },
  { value: 'light', label: '라이트' },
  { value: 'dark', label: '다크' },
];

function Group({
  title,
  children,
}: {
  title: string;
  children: React.ReactElement | React.ReactElement[];
}) {
  return (
    <Card className='gap-1 py-3'>
      <Text heading='2' size='sm' tone='muted'>
        {title}
      </Text>
      {children}
    </Card>
  );
}

/** 하위 화면으로 가는 줄. 꺾쇠로 이동을 알린다 */
function Link({ label, detail, onPress }: { label: string; detail?: string; onPress: () => void }) {
  return (
    <Row label={detail ? `${label}, ${detail}` : label} onPress={onPress} chevron>
      <Stack className='flex-1 gap-1'>
        <Text>{label}</Text>
        {detail !== undefined && (
          <Prose size='sm' tone='muted' className='tabular-nums'>
            {detail}
          </Prose>
        )}
      </Stack>
    </Row>
  );
}

/** 켜짐 여부와 추천을 고치지 않고 저장한 비율(PRD 4.9) */
function cardsDetail(enabled: boolean, accuracy: Awaited<ReturnType<typeof suggestionAccuracy>>) {
  if (!enabled) return '꺼져 있어요';
  const total = accuracy.exact.total + accuracy.llm.total;
  const accepted = accuracy.exact.accepted + accuracy.llm.accepted;
  return total ? `켜짐 · 추천 그대로 저장 ${total}건 중 ${accepted}건` : '켜짐';
}
