import { act, renderHook } from '@testing-library/react-native';

import { AUTOSAVE_DELAY_MS, useAutosave } from '../useAutosave';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

describe('useAutosave', () => {
  it('saves once after typing pauses, not on every keystroke', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useAutosave(value, save),
      {
        initialProps: { value: '' },
      },
    );

    await rerender({ value: 'D' });
    await wait(300);
    await rerender({ value: 'Dear' });
    await wait(300);
    await rerender({ value: 'Dear diary' });
    expect(save).not.toHaveBeenCalled();

    await wait(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith('Dear diary');
    expect(result.current.status).toBe('saved');
  });

  it('does not save the text it started with', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    await renderHook(() => useAutosave('Already saved', save));
    await wait(AUTOSAVE_DELAY_MS * 2);
    expect(save).not.toHaveBeenCalled();
  });

  it('reports errors and retries on the next change', async () => {
    const save = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
    const { result, rerender } = await renderHook(
      ({ value }: { value: string }) => useAutosave(value, save),
      {
        initialProps: { value: '' },
      },
    );

    await rerender({ value: 'Hello' });
    await wait(AUTOSAVE_DELAY_MS);
    expect(result.current.status).toBe('error');

    await rerender({ value: 'Hello again' });
    await wait(AUTOSAVE_DELAY_MS);
    expect(save).toHaveBeenLastCalledWith('Hello again');
    expect(result.current.status).toBe('saved');
  });

  it('saves unsaved text when the page closes', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const { rerender, unmount } = await renderHook(
      ({ value }: { value: string }) => useAutosave(value, save),
      {
        initialProps: { value: '' },
      },
    );
    await rerender({ value: 'Last words' });
    await act(async () => {
      unmount();
    });
    expect(save).toHaveBeenCalledWith('Last words');
  });
});
