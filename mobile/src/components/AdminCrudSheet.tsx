import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { useAppStore } from '@/store/useAppStore';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';
import { Button } from '@/components/ui/button';
import { SheetInput } from '@/components/ui/sheet-input';

export interface CrudField {
  key: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric' | 'email-address' | 'phone-pad';
}

export interface AdminCrudSheetProps {
  visible: boolean;
  title: string;
  submitLabel: string;
  fields: CrudField[];
  initialValues: Record<string, string>;
  loading?: boolean;
  error?: string | null;
  onClose: () => void;
  onSubmit: (values: Record<string, string>) => void;
}

export function AdminCrudSheet({
  visible,
  title,
  submitLabel,
  fields,
  initialValues,
  loading = false,
  error = null,
  onClose,
  onSubmit,
}: AdminCrudSheetProps) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const ref = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['65%', '90%'], []);
  const [values, setValues] = useState<Record<string, string>>(initialValues);
  const [localError, setLocalError] = useState<string | null>(null);

  useBackHandlerSheet(visible, onClose);

  useEffect(() => {
    if (visible) {
      setValues(initialValues);
      setLocalError(null);
      ref.current?.present();
    } else {
      ref.current?.dismiss();
    }
  }, [visible, initialValues]);

  const handleSave = () => {
    for (const f of fields) {
      if (f.required && !(values[f.key] || '').trim()) {
        setLocalError(`${f.label} is required.`);
        return;
      }
    }
    setLocalError(null);
    onSubmit(values);
  };

  const displayError = error || localError;

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={snapPoints}
      enablePanDownToClose
      onDismiss={onClose}
      backgroundStyle={{ backgroundColor: isDark ? '#131e33' : '#ffffff' }}
      handleIndicatorStyle={{ backgroundColor: isDark ? '#475569' : '#cbd5e1' }}
      keyboardBehavior="extend"
      keyboardBlurBehavior="restore"
      android_keyboardInputMode="adjustResize"
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} />
      )}
    >
      <BottomSheetScrollView
        contentContainerStyle={{ padding: 20, paddingBottom: 150, gap: 12 }}
        keyboardShouldPersistTaps="handled"
      >
        <Text className="text-lg font-bold text-ink">{title}</Text>

        {displayError ? (
          <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
            <Text className="text-xs font-medium text-red-600 dark:text-red-400">
              {displayError}
            </Text>
          </View>
        ) : null}

        {fields.map((f) => (
          <SheetInput
            key={f.key}
            label={f.required ? `${f.label} *` : f.label}
            placeholder={f.placeholder}
            multiline={f.multiline}
            keyboardType={f.keyboardType}
            value={values[f.key] ?? ''}
            onChangeText={(text) =>
              setValues((prev) => ({ ...prev, [f.key]: text }))
            }
          />
        ))}

        <Button
          label={submitLabel}
          size="lg"
          loading={loading}
          onPress={handleSave}
        />
      </BottomSheetScrollView>
    </BottomSheetModal>
  );
}
