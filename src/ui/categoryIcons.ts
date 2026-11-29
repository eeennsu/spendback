import type { Icon } from '@eeennsu/native';
import Baby from 'lucide-react-native/icons/baby';
import Bike from 'lucide-react-native/icons/bike';
import Book from 'lucide-react-native/icons/book';
import Building from 'lucide-react-native/icons/building';
import Bus from 'lucide-react-native/icons/bus';
import Car from 'lucide-react-native/icons/car';
import Coffee from 'lucide-react-native/icons/coffee';
import Dumbbell from 'lucide-react-native/icons/dumbbell';
import Fuel from 'lucide-react-native/icons/fuel';
import Gamepad from 'lucide-react-native/icons/gamepad';
import Gift from 'lucide-react-native/icons/gift';
import HeartPulse from 'lucide-react-native/icons/heart-pulse';
import PawPrint from 'lucide-react-native/icons/paw-print';
import PiggyBank from 'lucide-react-native/icons/piggy-bank';
import Plane from 'lucide-react-native/icons/plane';
import Scissors from 'lucide-react-native/icons/scissors';
import Shield from 'lucide-react-native/icons/shield';
import Shirt from 'lucide-react-native/icons/shirt';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import ShoppingBasket from 'lucide-react-native/icons/shopping-basket';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Tag from 'lucide-react-native/icons/tag';
import Ticket from 'lucide-react-native/icons/ticket';
import Utensils from 'lucide-react-native/icons/utensils';
import Wallet from 'lucide-react-native/icons/wallet';
import Wine from 'lucide-react-native/icons/wine';
import type { ComponentProps } from 'react';

import type { CategoryIcon } from '../domain/categoryLook';

/** DS Icon의 svg 통로가 받는 아이콘 컴포넌트 */
type IconSvg = Extract<ComponentProps<typeof Icon>, { svg: unknown }>['svg'];

/** 아이콘마다 경로로 가져온다. 목록 파일에서 가져오면 아이콘 전부가 번들에 든다(DS 구현 노트 F-22) */
export const CATEGORY_ICON_COMPONENTS: Record<CategoryIcon, IconSvg> = {
  'utensils': Utensils,
  'coffee': Coffee,
  'bike': Bike,
  'bus': Bus,
  'shopping-bag': ShoppingBag,
  'shopping-basket': ShoppingBasket,
  'building': Building,
  'ticket': Ticket,
  'heart-pulse': HeartPulse,
  'gift': Gift,
  'tag': Tag,
  'wallet': Wallet,
  'piggy-bank': PiggyBank,
  'car': Car,
  'fuel': Fuel,
  'plane': Plane,
  'book': Book,
  'dumbbell': Dumbbell,
  'paw-print': PawPrint,
  'baby': Baby,
  'shirt': Shirt,
  'scissors': Scissors,
  'gamepad': Gamepad,
  'wine': Wine,
  'smartphone': Smartphone,
  'shield': Shield,
};
