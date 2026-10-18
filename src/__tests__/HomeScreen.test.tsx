import { render, screen } from '@testing-library/react-native';

import { HomeScreen } from '@/features/home/HomeScreen';
import { strings } from '@/lib/strings';

describe('HomeScreen', () => {
  it('shows the app name and tagline', async () => {
    await render(<HomeScreen />);

    expect(screen.getByText(strings.home.title)).toBeOnTheScreen();
    expect(screen.getByText(strings.home.subtitle)).toBeOnTheScreen();
  });
});
