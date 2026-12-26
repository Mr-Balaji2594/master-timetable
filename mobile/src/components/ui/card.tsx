import React from 'react';
import { Text, View, ViewProps, TextProps } from 'react-native';
import { cn } from '@/lib/utils';

export function Card({ className, ...props }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        'rounded-2xl border border-border bg-card p-4 shadow-sm',
        className
      )}
      {...props}
    />
  );
}

export function CardTitle({ className, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      className={cn('text-[15px] font-bold text-ink', className)}
      {...props}
    />
  );
}

export function CardDescription({ className, ...props }: TextProps & { className?: string }) {
  return (
    <Text
      className={cn('text-xs text-muted leading-5', className)}
      {...props}
    />
  );
}
