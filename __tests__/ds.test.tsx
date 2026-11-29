import { Badge, Box, Card, Label, Textarea } from '@eeennsu/native';
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';

import { registerGlobalCss, setColorScheme } from '../jest/css';

/**
 * 디자인 시스템(@eeennsu/native) 연동 확인. className이 jest에서도 스타일로 풀려야 한다.
 * DS 컴포넌트가 react-native-css/components에서 import하기 때문이다(DS 구현 노트 F-11).
 * 기대값은 DS 0.4.0 base 값을 sRGB로 바꾼 것이다(DS 스펙 R26). 단 brand와 surface는 global.css의 시안 A 재선언 값이다.
 */
const BRAND = '#107460';
const FG_LIGHT = '#101828';
const SURFACE_DARK = '#1a1e1d';
const SURFACE_MUTED_LIGHT = '#e5e7eb';
const ON_BRAND = '#fff';

async function mount(ui: ReactElement, scheme: 'light' | 'dark' = 'light') {
  await registerGlobalCss();
  setColorScheme(scheme);
  await render(ui);
}

/** 렌더 트리 루트의 style. 컴포넌트 하나를 마운트했을 때만 쓴다. */
function rootStyle() {
  const tree = screen.toJSON();
  if (!tree || Array.isArray(tree)) throw new Error('루트가 하나가 아니다');
  return (tree.props as { style?: Record<string, unknown> }).style ?? {};
}

// 간격과 글자 크기는 global.css가 한 단 줄인 값이다(p-8 32 → 28, sm 14 → 13, md 16 → 15)
test('Box의 className이 스타일로 풀린다', async () => {
  await mount(<Box className='bg-brand p-8'>{null}</Box>);

  expect(rootStyle()).toMatchObject({ backgroundColor: BRAND, padding: 28 });
});

test('Badge는 표면과 글자에 variant 색을 나눠 준다', async () => {
  await mount(<Badge variant='primary'>고정비</Badge>);

  // 0.6.0부터 Badge는 rounded-xl(--radius-xl)이다
  expect(rootStyle()).toMatchObject({ backgroundColor: BRAND, borderRadius: 20 });
  expect(screen.getByText('고정비')).toHaveStyle({ color: ON_BRAND, fontSize: 13 });
});

test('Label과 Textarea가 accessibilityLabelledBy로 이어진다', async () => {
  await mount(
    <>
      <Label htmlFor='memo'>메모</Label>
      <Textarea id='memo' label='메모 입력' />
    </>,
  );

  const label = screen.getByText('메모');
  expect(label.props.nativeID).toBe('memo-label');
  expect(label).toHaveStyle({ color: FG_LIGHT, fontSize: 13, lineHeight: 18.57 });

  const textarea = screen.getByLabelText('메모');
  expect(textarea.props.accessibilityLabelledBy).toBe('memo-label');
  expect(textarea.props.multiline).toBe(true);
  expect(textarea.props.numberOfLines).toBe(5);
  // 입력 칸은 테두리 대신 surface-muted 채움이다(DS 알려진 동작 25)
  expect(textarea).toHaveStyle({ backgroundColor: SURFACE_MUTED_LIGHT, fontSize: 15 });
});

test('다크 모드는 OS 색 구성표를 따른다', async () => {
  await mount(<Card>{null}</Card>, 'dark');
  expect(rootStyle()).toMatchObject({ backgroundColor: SURFACE_DARK });

  await mount(<Box className='bg-brand'>{null}</Box>, 'dark');
  expect(rootStyle()).toMatchObject({ backgroundColor: BRAND });
});
