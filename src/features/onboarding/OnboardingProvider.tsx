import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

import { initialPrefs, loadPrefs, savePrefs, type OnboardingPrefs } from './storage';

type OnboardingContextValue = {
  prefs: OnboardingPrefs;
  isLoading: boolean;
  update: (changes: Partial<OnboardingPrefs>) => void;
};

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

/** Onboarding answers kept on this device (works before the user has an account). */
export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<OnboardingPrefs>(initialPrefs);
  const [isLoading, setIsLoading] = useState(true);
  const latest = useRef(prefs);

  useEffect(() => {
    let active = true;
    loadPrefs()
      .catch(() => initialPrefs)
      .then((loaded) => {
        if (!active) return;
        latest.current = loaded;
        setPrefs(loaded);
        setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const update = useCallback((changes: Partial<OnboardingPrefs>) => {
    const next = { ...latest.current, ...changes };
    latest.current = next;
    setPrefs(next);
    // Losing this write only means onboarding shows again; never block the UI on it.
    savePrefs(next).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ prefs, isLoading, update }), [prefs, isLoading, update]);

  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingContextValue {
  const context = useContext(OnboardingContext);
  if (!context) throw new Error('useOnboarding must be used inside <OnboardingProvider>');
  return context;
}
