import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react-native';
import { notifyError, notifySuccess, notifyWarning } from '@/lib/haptics';

export type ToastVariant = 'success' | 'error' | 'warning' | 'info';

interface ToastState {
  message: string;
  variant: ToastVariant;
  id: number;
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_META: Record<ToastVariant, { bg: string; border: string; text: string; icon: React.ReactNode }> = {
  success: {
    bg: 'bg-emerald-50 dark:bg-emerald-950/95',
    border: 'border-emerald-200 dark:border-emerald-800',
    text: 'text-emerald-800 dark:text-emerald-200',
    icon: <CheckCircle2 size={18} color="#16a34a" />,
  },
  error: {
    bg: 'bg-red-50 dark:bg-red-950/95',
    border: 'border-red-200 dark:border-red-800',
    text: 'text-red-800 dark:text-red-200',
    icon: <AlertCircle size={18} color="#dc2626" />,
  },
  warning: {
    bg: 'bg-amber-50 dark:bg-amber-950/95',
    border: 'border-amber-200 dark:border-amber-800',
    text: 'text-amber-800 dark:text-amber-200',
    icon: <TriangleAlert size={18} color="#d97706" />,
  },
  info: {
    bg: 'bg-brand-light',
    border: 'border-border',
    text: 'text-ink',
    icon: <Info size={18} color="#2563eb" />,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string, variant: ToastVariant = 'info') => {
    if (variant === 'success') notifySuccess();
    else if (variant === 'warning') notifyWarning();
    else if (variant === 'error') notifyError();

    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message, variant, id: Date.now() });
    timerRef.current = setTimeout(() => setToast(null), 2800);
  }, []);

  const meta = toast ? VARIANT_META[toast.variant] : null;

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      {toast && meta ? (
        <View
          pointerEvents="none"
          className="absolute top-12 left-4 right-4 z-50 items-center"
        >
          <Animated.View
            key={toast.id}
            entering={FadeInUp.duration(220)}
            exiting={FadeOutUp.duration(180)}
            className={`w-full max-w-md flex-row items-center gap-2.5 rounded-2xl border px-4 py-3 shadow-md ${meta.bg} ${meta.border}`}
          >
            {meta.icon}
            <Text className={`flex-1 text-xs font-semibold leading-4 ${meta.text}`}>
              {toast.message}
            </Text>
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}
