import React from 'react';
import { Text, View } from 'react-native';
import { AlertCircle } from 'lucide-react-native';
import { Button } from './button';

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 gap-2.5">
      <View className="flex-row items-start gap-2.5">
        <AlertCircle size={18} color="#dc2626" style={{ marginTop: 1 }} />
        <Text className="flex-1 text-xs font-medium leading-5 text-red-700 dark:text-red-300">
          {message}
        </Text>
      </View>
      {onRetry ? (
        <Button label="Try Again" variant="destructive" size="sm" onPress={onRetry} />
      ) : null}
    </View>
  );
}
