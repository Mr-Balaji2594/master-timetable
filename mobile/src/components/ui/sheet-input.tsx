import React from 'react';
import { Platform, Text, TextInput, TextInputProps, View } from 'react-native';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';
import { useAppStore } from '@/store/useAppStore';

export interface SheetInputProps extends TextInputProps {
  label?: string;
  error?: string;
}

export const SheetTextInput = Platform.OS === 'web' ? TextInput : BottomSheetTextInput;

/**
 * Keyboard-aware TextInput specifically for Gorhom BottomSheetModal forms.
 * Prevents the Android/iOS soft keyboard from covering inputs inside sheets,
 * and falls back to standard TextInput on web where BottomSheetTextInput's blur
 * handler calls RNTextInput.State.currentlyFocusedInput() (unavailable on web).
 */
export function SheetInput({
  label,
  error,
  multiline,
  style,
  ...props
}: SheetInputProps) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';

  return (
    <View className="gap-1.5">
      {label ? (
        <Text className="text-xs font-semibold text-ink">{label}</Text>
      ) : null}
      <SheetTextInput
        multiline={multiline}
        placeholderTextColor="#94a3b8"
        style={[
          {
            borderWidth: 1,
            borderColor: error ? '#f87171' : isDark ? '#1e2d48' : '#e2e8f0',
            borderRadius: 16,
            paddingHorizontal: 16,
            paddingVertical: 12,
            fontSize: 14,
            color: isDark ? '#f8fafc' : '#172033',
            backgroundColor: isDark ? '#0b1220' : '#f5f7fb',
            minHeight: multiline ? 88 : undefined,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          style,
        ]}
        {...props}
      />
      {error ? (
        <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text>
      ) : null}
    </View>
  );
}
