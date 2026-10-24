import { render, screen } from '@testing-library/react-native';

import { strings } from '@/lib/strings';

import { pinOffset, PHOTO_SIZE, POINTER, StepPin } from '../components/StepPin';
import type { StepPin as StepPinData } from '../pins';

const pin: StepPinData = {
  id: 'a',
  number: 2,
  day: 1,
  color: '#2F6B4F',
  label: 'Belém Tower',
  lngLat: [-9.2, 38.69],
  cover: { id: 'm', objectKey: 'k' },
};

describe('StepPin', () => {
  it('shows the number and, when asked, the name', async () => {
    await render(<StepPin pin={pin} photoUri={undefined} selected={false} showLabel />);
    expect(screen.getByLabelText(strings.map.pinLabel(2, 1, 'Belém Tower'))).toBeOnTheScreen();
    expect(screen.getByText('2')).toBeOnTheScreen();
    expect(screen.getByText('Belém Tower')).toBeOnTheScreen();
  });

  it('hides the name when zoomed out, but not on the selected pin', async () => {
    await render(<StepPin pin={pin} photoUri={undefined} selected={false} showLabel={false} />);
    expect(screen.queryByText('Belém Tower')).toBeNull();
    await render(<StepPin pin={pin} photoUri={undefined} selected showLabel={false} />);
    expect(screen.getByText('Belém Tower')).toBeOnTheScreen();
  });

  it('lifts the pin so its pointer tip marks the place', () => {
    expect(pinOffset(true)).toBe(PHOTO_SIZE + POINTER);
    expect(pinOffset(false)).toBeLessThan(pinOffset(true));
  });
});
