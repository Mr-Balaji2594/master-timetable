import React from 'react';
import { Text, View } from 'react-native';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva('rounded-full px-2.5 py-1 self-start', {
  variants: {
    variant: {
      default: 'bg-brand-light',
      success: 'bg-emerald-50 dark:bg-emerald-950/60',
      warning: 'bg-amber-50 dark:bg-amber-950/60',
      danger: 'bg-red-50 dark:bg-red-950/60',
      secondary: 'bg-slate-100 dark:bg-slate-800',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

const badgeTextVariants = cva('text-[11px] font-bold capitalize', {
  variants: {
    variant: {
      default: 'text-brand',
      success: 'text-emerald-700 dark:text-emerald-400',
      warning: 'text-amber-700 dark:text-amber-400',
      danger: 'text-red-600 dark:text-red-400',
      secondary: 'text-slate-600 dark:text-slate-300',
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

export interface BadgeProps extends VariantProps<typeof badgeVariants> {
  label: string;
  className?: string;
}

export function Badge({ label, variant, className }: BadgeProps) {
  return (
    <View className={cn(badgeVariants({ variant }), className)}>
      <Text className={badgeTextVariants({ variant })}>{label}</Text>
    </View>
  );
}
