import { Button, Card, Chip, Icon, Input, Label, Stack, Text } from '@eeennsu/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, Switch } from 'react-native-css/components';

import {
  addCategory,
  addReasonTag,
  categoryNameTaken,
  isDuplicateName,
  renameCategory,
  renameReasonTag,
  setCategoryHidden,
  setReasonTagHidden,
} from '../db/lists';
import type { AnchorLook } from '../domain/categoryLook';
import { leadingEmoji } from '../domain/entry';
import { mutate, read } from '../state/data';
import { useLists } from '../state/lists';
import { CategoryAnchor } from '../ui/categoryAnchor';
import { IconButton } from '../ui/chrome';
import { FormFrame } from '../ui/keyboard';
import { Row } from '../ui/layout';
import { Prose } from '../ui/prose';

type Item = { id: number; name: string; hidden: boolean };

/**
 * 카테고리와 이유 태그 편집(PRD 4.2). 이름을 바꾸고, 더하고, 숨긴다. 지우지 않고 숨겨서 과거 거래와 집계가 남는다.
 * 같은 화면을 이유 태그(ReasonTags)에도 쓴다
 */
export function CategoriesScreen() {
  const route = useRoute();
  const navigation = useNavigation();
  const lists = useLists();
  const tags = route.name === 'ReasonTags';
  const [type, setType] = useState<'expense' | 'income'>('expense');
  if (!lists) return null;

  const items: Item[] = tags ? lists.reasonTags : lists.categories.filter(c => c.type === type);
  const names = new Set(items.map(i => i.name));
  // 카테고리는 입력에 하나는 남긴다. 다 끄면 새 기록을 저장할 수 없다(이유 태그는 고르지 않아도 된다)
  const visible = items.filter(i => !i.hidden).length;

  return (
    <FormFrame>
      <ScrollView
        className='flex-1'
        contentContainerClassName='gap-3 px-4 pb-8 pt-1'
        keyboardShouldPersistTaps='handled'
      >
        {!tags && (
          <Stack direction='row' className='gap-3'>
            <Chip label='지출' selected={type === 'expense'} onPress={() => setType('expense')} />
            <Chip label='수입' selected={type === 'income'} onPress={() => setType('income')} />
          </Stack>
        )}
        {/* 무엇을 할 수 있는지 목록보다 먼저 말한다 */}
        <Prose size='sm' tone='muted'>
          {tags
            ? '연필을 누르면 이름을 바꿔요. 스위치를 끈 항목은 입력에서 빠지고, 지난 기록과 회고에는 그대로 남아요'
            : `줄을 누르면 ${type === 'expense' ? '색과 아이콘을' : '아이콘을'} 골라요. 연필은 이름을 바꾸고, 스위치를 끈 항목은 입력에서 빠져요. 지난 기록과 회고에는 그대로 남아요`}
        </Prose>
        <Card className='gap-1'>
          {items.map(item => (
            <EditableRow
              key={item.id}
              item={item}
              // 이유 태그는 앵커가 없다(색 · 아이콘을 갖지 않는다)
              look={tags ? undefined : lists.looks.get(item.id)}
              pick={
                tags
                  ? undefined
                  : {
                      // 수입 카테고리는 색을 갖지 않는다. 숨긴 카테고리도 고를 수 있고, 버튼 이름이 줄 글을 덮으므로 숨김을 붙인다
                      label: `${item.name} ${type === 'expense' ? '색과 아이콘' : '아이콘'} 고르기${item.hidden ? ', 숨김' : ''}`,
                      onPress: () => navigation.navigate('CategoryLook', { id: item.id }),
                    }
              }
              locked={!tags && !item.hidden && visible === 1}
              taken={name => name !== item.name && names.has(name)}
              onRename={name =>
                mutate(db =>
                  tags ? renameReasonTag(db, item.id, name) : renameCategory(db, item.id, name),
                )
              }
              onToggle={() =>
                mutate(db =>
                  tags
                    ? setReasonTagHidden(db, item.id, !item.hidden)
                    : setCategoryHidden(db, item.id, !item.hidden),
                )
              }
            />
          ))}
        </Card>
        <AddRow
          label={
            tags ? '새 이유 태그' : type === 'expense' ? '새 지출 카테고리' : '새 수입 카테고리'
          }
          onAdd={async name => {
            if (
              names.has(name) ||
              (!tags && (await read(db => categoryNameTaken(db, type, name))))
            ) {
              return '같은 이름이 있어요';
            }
            try {
              await mutate(db => (tags ? addReasonTag(db, name) : addCategory(db, type, name)));
            } catch (error) {
              // 화면의 확인과 쓰기 사이에 같은 이름이 들어왔다. DB 인덱스가 막는다
              if (isDuplicateName(error)) return '같은 이름이 있어요';
              throw error;
            }
            return '';
          }}
        />
      </ScrollView>
    </FormFrame>
  );
}

function EditableRow({
  item,
  look,
  pick,
  locked,
  taken,
  onRename,
  onToggle,
}: {
  item: Item;
  look: AnchorLook | undefined;
  /** 앵커 + 이름 영역을 누르면 색 · 아이콘 고르기 시트를 연다(이유 태그는 없다) */
  pick: { label: string; onPress: () => void } | undefined;
  /** 입력에 남은 마지막 카테고리라 끌 수 없다 */
  locked: boolean;
  taken: (name: string) => boolean;
  onRename: (name: string) => Promise<unknown>;
  onToggle: () => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [failed, setFailed] = useState('');
  const input = useRef<{ focus(): void; blur(): void }>(null);
  // 연필을 누른 손이 떨어진 뒤에 포커스해야 키보드가 뜬다(바로 하면 칸만 포커스되고 키보드가 안 떴다, 에뮬레이터)
  useEffect(() => {
    if (!editing) return;
    const timer = setTimeout(() => input.current?.focus(), 250);
    return () => clearTimeout(timer);
  }, [editing]);
  const trimmed = name.trim();
  const error = !trimmed ? '이름을 입력해 주세요' : taken(trimmed) ? '같은 이름이 있어요' : '';
  const shown = error || failed;

  if (editing) {
    return (
      <Stack className='gap-2 py-2'>
        <Label htmlFor={`rename-${item.id}`}>새 이름</Label>
        <Input
          ref={input}
          id={`rename-${item.id}`}
          label={`${item.name} 새 이름`}
          value={name}
          onValueChange={text => {
            setName(text);
            setFailed('');
          }}
          size='lg'
          className='pl-4 pr-4'
        />
        {shown !== '' && (
          <Text size='sm' tone='danger'>
            {shown}
          </Text>
        )}
        <Stack direction='row' className='gap-3'>
          <Button
            label='저장'
            size='sm'
            disabled={error !== ''}
            onPress={() =>
              void onRename(trimmed).then(
                () => {
                  setFailed('');
                  setEditing(false);
                },
                e => {
                  console.error(e);
                  setFailed(
                    isDuplicateName(e) ? '같은 이름이 있어요' : '바꾸지 못했어요. 다시 눌러 주세요',
                  );
                },
              )
            }
          />
          <Button
            label='취소'
            size='sm'
            variant='ghost'
            onPress={() => {
              setName(item.name);
              setEditing(false);
            }}
          />
        </Stack>
      </Stack>
    );
  }
  // 이모지 앵커면 보이는 이름에서 이모지를 뗀다(이모지뿐인 이름은 그대로). 이름 바꾸기 칸과 스크린 리더 이름은 전체 이름이다
  const display = look && 'emoji' in look.glyph ? leadingEmoji(item.name).rest : item.name;
  const title = (
    <Text tone={item.hidden ? 'muted' : 'default'} className='flex-1'>
      {item.hidden ? `${display} · 숨김` : display}
    </Text>
  );
  // 동작이 셋(고르기, 이름 바꾸기, 입력에 보이기)이라 줄 전체를 하나로 만들지 않고 컨트롤마다 이름을 준다(DESIGN.md 3.7)
  return (
    <Row compact>
      {pick && look ? (
        <Pressable
          accessibilityRole='button'
          accessibilityLabel={pick.label}
          onPress={pick.onPress}
          // 눌림 배경이 앵커에 붙지 않게 왼쪽으로 8 넓힌다
          className='-ml-2 min-h-12 flex-1 flex-row items-center gap-3 rounded-lg pl-2 pr-2 active:bg-surface-hover'
        >
          <CategoryAnchor look={look} />
          {title}
          {/* 시트를 연다는 표지(push 줄의 chevron-right와 가른다) */}
          <Icon name='chevron-down' tone='muted' />
        </Pressable>
      ) : (
        title
      )}
      <IconButton
        icon='pencil'
        label={`${item.name} 이름 바꾸기`}
        onPress={() => setEditing(true)}
      />
      <Switch
        value={!item.hidden}
        disabled={locked}
        onValueChange={() => void onToggle().catch(e => console.error(e))}
        accessibilityLabel={
          locked ? `${item.name} 입력에 보이기, 하나는 남겨야 해요` : `${item.name} 입력에 보이기`
        }
      />
    </Row>
  );
}

function AddRow({ label, onAdd }: { label: string; onAdd: (name: string) => Promise<string> }) {
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  // 두 번 눌러 같은 이름이 둘 생기지 않게 더하는 동안 버튼을 끈다
  const [adding, setAdding] = useState(false);
  return (
    <Card className='gap-2'>
      <Label htmlFor='new-name'>{label}</Label>
      <Stack direction='row' align='center' className='gap-3'>
        <Input
          id='new-name'
          label={label}
          value={name}
          onValueChange={setName}
          size='lg'
          className='flex-1 pl-4 pr-4'
        />
        <Button
          label='추가'
          disabled={!name.trim() || adding}
          onPress={async () => {
            setAdding(true);
            try {
              const result = await onAdd(name.trim());
              setError(result);
              if (!result) setName('');
            } catch (e) {
              console.error(e);
              setError('추가하지 못했어요. 다시 눌러 주세요');
            } finally {
              setAdding(false);
            }
          }}
        />
      </Stack>
      {error !== '' && (
        <Text size='sm' tone='danger'>
          {error}
        </Text>
      )}
    </Card>
  );
}
