import { Icon, Text, cn } from '@eeennsu/native';
import type { IconName } from '@eeennsu/tokens';
import type { BottomTabBarProps, BottomTabHeaderProps } from '@react-navigation/bottom-tabs';
import type { NativeStackHeaderProps } from '@react-navigation/native-stack';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native-css/components';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * 헤더와 탭 바(docs/DESIGN.md 4.1). React Navigation 기본 헤더는 색을 JS 값으로 받아, DS의 CSS 색을 쓰려면 앱이
 * 색을 한 벌 더 들고 있어야 한다(DESIGN.md 2장). 그래서 같은 자리를 DS 클래스로 그린다. 화면 전환과 시트는 네이티브다
 */

/**
 * 아이콘만 있는 버튼(헤더 톱니, 카테고리 이름 바꾸기). DS에 아이콘만 있는 Button이 없어(DS 알려진 동작 9) Pressable과
 * Icon으로 만들고 누름 영역 48을 준다
 */
export function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole='button'
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      // 흐려 보이는 것은 DS Button의 비활성(opacity-50)과 같다
      className={cn(
        'h-12 w-12 items-center justify-center rounded-full active:bg-surface-hover',
        disabled && 'opacity-50',
      )}
    >
      <Icon name={icon} />
    </Pressable>
  );
}

/** 헤더 오른쪽 글자 버튼("필터", "다시 만들기") */
export function HeaderAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole='button'
      onPress={onPress}
      className='min-h-12 min-w-12 items-center justify-center rounded-md px-3 active:bg-surface-hover'
    >
      <Text className='text-fg-brand'>{label}</Text>
    </Pressable>
  );
}

// 자신은 터치를 받지 않고 자식만 받는다. Tailwind에 box-none 클래스가 없다
const PASS_THROUGH = { pointerEvents: 'box-none' } as const;

/**
 * center는 제목·오른쪽 버튼과 상관없이 화면 가운데에 둔다(내역의 ‹ 10월 ›). 스크린 리더는 제목 · 가운데 · 오른쪽 순서로 읽는다
 */
function Bar({
  back,
  title,
  center,
  right,
}: {
  back?: () => void;
  title: string;
  center?: ReactNode;
  right?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className='bg-canvas' style={{ paddingTop: insets.top }}>
      {/* 높이는 64가 기본이고, 큰 글자에서 제목이 두 줄이 되면 늘어난다 */}
      <View className={cn('min-h-16 flex-row items-center gap-1 pr-2', back ? 'pl-1' : 'pl-4')}>
        {back && (
          <Pressable
            accessibilityRole='button'
            accessibilityLabel='뒤로'
            onPress={back}
            className='h-12 w-12 items-center justify-center rounded-full active:bg-surface-hover'
          >
            <Icon name='arrow-left' />
          </Pressable>
        )}
        <View className='flex-1'>
          <Text heading='1' size='lg'>
            {title}
          </Text>
        </View>
        {center !== undefined && (
          // 줄 전체를 덮지만 가운데 내용 밖의 터치는 제목과 오른쪽 버튼으로 흘려보낸다
          <View className='absolute inset-0 items-center justify-center' style={PASS_THROUGH}>
            {center}
          </View>
        )}
        {right}
      </View>
    </View>
  );
}

export function StackHeader({ navigation, options, route, back }: NativeStackHeaderProps) {
  return (
    <Bar
      back={back ? navigation.goBack : undefined}
      title={options.title ?? route.name}
      right={options.headerRight?.({ canGoBack: back !== undefined })}
    />
  );
}

export function TabHeader({ options, route }: BottomTabHeaderProps) {
  const title = options.title ?? route.name;
  return (
    <Bar
      title={title}
      // 화면이 headerTitle을 함수로 주면 제목은 그대로 두고 가운데에 그린다
      center={
        typeof options.headerTitle === 'function'
          ? options.headerTitle({ children: title })
          : undefined
      }
      right={options.headerRight?.({ canGoBack: false })}
    />
  );
}

const TAB_ICONS = {
  Home: 'home',
  History: 'list',
  Retro: 'chart-pie',
  Settings: 'settings',
} as const;

/** 탭 바. 고른 탭은 brand 글자와 아이콘이다(색만이 아니라 선택됨 상태로도 알린다) */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole='tablist'
      // 카드와 같은 surface라 스크롤 중에 카드와 섞이지 않게 위 경계를 긋는다
      className='flex-row border-t border-border bg-surface'
      style={{ paddingBottom: insets.bottom }}
    >
      {state.routes.map((route, index) => {
        const selected = state.index === index;
        const { options } = descriptors[route.key];
        const label = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : route.name;
        const icon = TAB_ICONS[route.name as keyof typeof TAB_ICONS];
        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!selected && !event.defaultPrevented) navigation.navigate(route.name);
        };
        return (
          <Pressable
            key={route.key}
            accessibilityRole='tab'
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            onPress={onPress}
            className='min-h-16 flex-1 items-center justify-center gap-1 active:bg-surface-hover'
          >
            <Icon name={icon} className={selected ? 'text-fg-brand' : 'text-fg-muted'} />
            <Text size='sm' className={selected ? 'text-fg-brand' : 'text-fg-muted'}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
