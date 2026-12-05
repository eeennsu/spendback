import { Icon } from '@eeennsu/native';
import { render, screen } from '@testing-library/react-native';

import { CATEGORY_ICONS } from '../src/domain/categoryLook';
import { CATEGORY_ICON_COMPONENTS } from '../src/ui/categoryIcons';

describe('카테고리 아이콘 표', () => {
  it('CATEGORY_ICONS 26개가 모두 컴포넌트를 갖는다', () => {
    expect(CATEGORY_ICONS).toHaveLength(26);
    expect(Object.keys(CATEGORY_ICON_COMPONENTS).sort()).toEqual([...CATEGORY_ICONS].sort());
    for (const icon of CATEGORY_ICONS) {
      expect(CATEGORY_ICON_COMPONENTS[icon]).toBeTruthy();
    }
  });

  it('Icon의 svg 통로로 그린다', async () => {
    await render(<Icon svg={CATEGORY_ICON_COMPONENTS.coffee} label='커피' />);
    expect(screen.getByLabelText('커피')).toBeTruthy();
    expect(screen.toJSON()).toBeTruthy();
  });
});
