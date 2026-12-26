import React from 'react';
import { Text, TextInput, TextInputProps, View } from 'react-native';
import { cn } from '@/lib/utils';

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  className?: string;
}

export function Input({ label, error, className, ...props }: InputProps) {
  return (
    <View className="gap-1.5">
      {label ? (
        <Text className="text-xs font-semibold text-ink">{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor="#94a3b8"
        className={cn(
          'rounded-2xl border border-border bg-surface px-4 py-3 text-sm text-ink',
          error && 'border-red-400 bg-red-50/40 dark:bg-red-950/30',
          className
        )}
        {...props}
      />
      {error ? <Text className="text-xs text-red-600 dark:text-red-400">{error}</Text> : null}
    </View>
  );
}
