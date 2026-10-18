import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Text as RNText } from 'react-native';

import { Avatar, Button, Chip, getInitials, ToastProvider, useToast } from '..';

describe('getInitials', () => {
  it('uses the first and last word', () => {
    expect(getInitials('Ana María López')).toBe('AL');
    expect(getInitials('  pranali   more ')).toBe('PM');
  });

  it('handles single names and empty input', () => {
    expect(getInitials('jo')).toBe('J');
    expect(getInitials('   ')).toBe('?');
  });
});

describe('Avatar', () => {
  it('shows initials and is labelled with the full name when there is no photo', async () => {
    await render(<Avatar name="Tejas Nikam" />);
    expect(screen.getByText('TN')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tejas Nikam')).toBeOnTheScreen();
  });
});

describe('Button', () => {
  it('calls onPress', async () => {
    const onPress = jest.fn();
    await render(<Button label="Add step" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Add step' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled or loading', async () => {
    const onPress = jest.fn();
    await render(
      <>
        <Button label="Disabled" disabled onPress={onPress} />
        <Button label="Saving" loading onPress={onPress} />
      </>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Disabled' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Saving' }));
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Saving' })).toBeBusy();
  });
});

describe('Chip', () => {
  it('exposes its selected state to screen readers', async () => {
    const onPress = jest.fn();
    await render(<Chip label="Hiking" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'Hiking' });
    expect(chip).toBeSelected();
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe('Toast', () => {
  function Trigger() {
    const toast = useToast();
    return (
      <RNText
        onPress={() => toast.show({ message: 'Step added', type: 'success', duration: 1000 })}
      >
        trigger
      </RNText>
    );
  }

  it('shows a message and hides it after the duration', async () => {
    jest.useFakeTimers();
    await render(
      <ToastProvider>
        <Trigger />
      </ToastProvider>,
    );

    await fireEvent.press(screen.getByText('trigger'));
    expect(screen.getByText('Step added')).toBeOnTheScreen();

    await act(() => jest.advanceTimersByTime(1100));
    expect(screen.queryByText('Step added')).not.toBeOnTheScreen();
    jest.useRealTimers();
  });

  it('throws a helpful error outside the provider', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(render(<Trigger />)).rejects.toThrow('useToast must be used inside');
  });
});
