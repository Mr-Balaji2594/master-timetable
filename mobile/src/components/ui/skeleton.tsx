import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

export function SkeletonList({ count = 3 }: { count?: number }) {
  const opacity = useSharedValue(0.45);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.9, { duration: 680 }),
        withTiming(0.45, { duration: 680 })
      ),
      -1,
      false
    );

    return () => {
      cancelAnimation(opacity);
    };
  }, [opacity]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View className="gap-2.5">
      {Array.from({ length: count }).map((_, idx) => (
        <Animated.View
          key={idx}
          style={pulseStyle}
          className="rounded-2xl border border-border bg-card p-4 gap-2.5"
        >
          <View className="h-4 w-3/5 rounded-md bg-slate-200 dark:bg-slate-700" />
          <View className="h-3 w-2/5 rounded-md bg-slate-200 dark:bg-slate-700" />
          <View className="h-3 w-4/5 rounded-md bg-slate-100 dark:bg-slate-800" />
        </Animated.View>
      ))}
    </View>
  );
}
