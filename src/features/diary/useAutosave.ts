import { useCallback, useEffect, useRef, useState } from 'react';

export type AutosaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export const AUTOSAVE_DELAY_MS = 1200;

/**
 * Saves `value` a moment after the user stops typing, one save at a time.
 * Unsaved text is saved when the screen closes. A failed save is retried on the next change.
 */
export function useAutosave(
  value: string,
  save: (value: string) => Promise<void>,
  delay = AUTOSAVE_DELAY_MS,
) {
  const [status, setStatus] = useState<AutosaveStatus>('idle');
  const lastSaved = useRef(value);
  const latest = useRef(value);
  const saveRef = useRef(save);
  const inFlight = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(true);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const flush = useCallback(() => {
    const text = latest.current;
    if (text === lastSaved.current) return inFlight.current;
    // Chain after any running save so writes reach the server in order.
    inFlight.current = inFlight.current.then(async () => {
      if (text === lastSaved.current) return;
      if (mounted.current) setStatus('saving');
      try {
        await saveRef.current(text);
        lastSaved.current = text;
        if (mounted.current) setStatus(text === latest.current ? 'saved' : 'saving');
      } catch {
        if (mounted.current) setStatus('error');
      }
    });
    return inFlight.current;
  }, []);

  useEffect(() => {
    latest.current = value;
    if (value === lastSaved.current) return;
    const timer = setTimeout(flush, delay);
    return () => clearTimeout(timer);
  }, [value, delay, flush]);

  // Save whatever is left when the page goes away.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      void flush();
    };
  }, [flush]);

  return { status, flush };
}
