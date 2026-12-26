import React from 'react';
import { Text, View } from 'react-native';
import { Inbox } from 'lucide-react-native';
import { Button } from './button';
import { Card } from './card';

export function EmptyState({
  title = 'Nothing here yet',
  description,
  icon,
  actionLabel,
  onAction,
}: {
  title?: string;
  description?: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <Card className="items-center gap-2.5 py-8 px-6">
      <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-light">
        {icon || <Inbox size={22} color="#2563eb" />}
      </View>
      <Text className="text-sm font-bold text-ink text-center">{title}</Text>
      {description ? (
        <Text className="text-xs leading-5 text-muted text-center">{description}</Text>
      ) : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} size="sm" variant="secondary" onPress={onAction} className="mt-1" />
      ) : null}
    </Card>
  );
}
