import React from 'react';
import { ActivityIndicator, Pressable, PressableProps, Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { cva, type VariantProps } from 'class-variance-authority';
import { PRESS_SPRING } from '@/animations/motion';
import { tapLight } from '@/lib/haptics';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'flex-row items-center justify-center rounded-2xl',
  {
    variants: {
      variant: {
        default: 'bg-brand shadow-sm',
        dark: 'bg-ink shadow-sm',
        secondary: 'bg-brand-light border border-indigo-200/70',
        destructive: 'bg-red-50 border border-red-200 dark:bg-red-950/50 dark:border-red-900',
        success: 'bg-emerald-50 border border-emerald-200 dark:bg-emerald-950/50 dark:border-emerald-900',
        outline: 'bg-card border border-border',
        ghost: 'bg-transparent',
      },
      size: {
        sm: 'px-3.5 py-2',
        default: 'px-4 py-3',
        lg: 'px-5 py-3.5',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

const buttonTextVariants = cva('font-bold text-center', {
  variants: {
    variant: {
      default: 'text-white',
      dark: 'text-white',
      secondary: 'text-brand',
      destructive: 'text-red-600 dark:text-red-400',
      success: 'text-emerald-700 dark:text-emerald-400',
      outline: 'text-ink',
      ghost: 'text-muted',
    },
    size: {
      sm: 'text-xs',
      default: 'text-sm',
      lg: 'text-base',
    },
  },
  defaultVariants: {
    variant: 'default',
    size: 'default',
  },
});

export interface ButtonProps
  extends PressableProps,
    VariantProps<typeof buttonVariants> {
  label: string;
  loading?: boolean;
  icon?: React.ReactNode;
  className?: string;
}

export function Button({
  label,
  loading,
  icon,
  variant,
  size,
  className,
  disabled,
  onPressIn,
  onPressOut,
  ...props
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const scale = useSharedValue(1);
  const spinnerColor =
    variant === 'default' || variant === 'dark' ? '#ffffff' : '#6366f1';

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle} className={className}>
      <Pressable
        disabled={isDisabled}
        onPressIn={(e) => {
          tapLight();
          scale.value = withSpring(0.965, PRESS_SPRING);
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          scale.value = withSpring(1, PRESS_SPRING);
          onPressOut?.(e);
        }}
        className={cn(
          buttonVariants({ variant, size }),
          isDisabled && 'opacity-60'
        )}
        {...props}
      >
        {loading ? (
          <ActivityIndicator size="small" color={spinnerColor} />
        ) : (
          <>
            {icon}
            <Text className={cn(buttonTextVariants({ variant, size }), icon && 'ml-2')}>
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}
