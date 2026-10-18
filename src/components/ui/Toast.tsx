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
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { strings } from '@/lib/strings';

import { notifyFeedback } from './haptics';
import { Icon, type IconName } from './Icon';
import { PressableScale } from './PressableScale';
import { Text } from './Text';
import { useTheme } from './theme/ThemeProvider';

export type ToastType = 'info' | 'success' | 'error';

export type ToastOptions = {
  message: string;
  type?: ToastType;
  /** Milliseconds before it hides itself. */
  duration?: number;
};

type ActiveToast = Required<ToastOptions> & { id: number };

type ToastContextValue = {
  show: (options: ToastOptions) => void;
  hide: () => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const icons: Record<ToastType, IconName> = {
  info: 'information-circle',
  success: 'checkmark-circle',
  error: 'alert-circle',
};

/** One toast at a time; a new one replaces the current one. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const nextId = useRef(0);

  const hide = useCallback(() => setToast(null), []);

  const show = useCallback(({ message, type = 'info', duration = 3500 }: ToastOptions) => {
    nextId.current += 1;
    setToast({ id: nextId.current, message, type, duration });
    if (type !== 'info') notifyFeedback(type);
    AccessibilityInfo.announceForAccessibility(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(hide, toast.duration);
    return () => clearTimeout(timer);
  }, [toast, hide]);

  const value = useMemo(() => ({ show, hide }), [show, hide]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? <ToastView key={toast.id} toast={toast} onDismiss={hide} /> : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}

function ToastView({ toast, onDismiss }: { toast: ActiveToast; onDismiss: () => void }) {
  const { colors, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  const iconColor = { info: colors.accent, success: colors.success, error: colors.danger }[
    toast.type
  ];

  return (
    <View
      pointerEvents="box-none"
      className="absolute left-0 right-0 items-center px-4"
      style={{ bottom: insets.bottom + 16 }}
    >
      <Animated.View
        entering={FadeInDown.springify().damping(18)}
        exiting={FadeOutDown}
        style={styles.toast}
      >
        <PressableScale
          onPress={onDismiss}
          haptic={false}
          accessibilityRole="alert"
          accessibilityLabel={toast.message}
          accessibilityHint={strings.ui.toastDismiss}
          className="flex-row items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3.5"
          style={{ boxShadow: shadows.lg }}
        >
          <Icon name={icons[toast.type]} color={iconColor} />
          <Text variant="label" className="flex-1">
            {toast.message}
          </Text>
        </PressableScale>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  toast: { width: '100%', maxWidth: 520 },
});
