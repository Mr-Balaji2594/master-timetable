import React, { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { EASE_OUT_QUINT } from '@/animations/motion';
import { useReducedMotion } from '@/hooks/useReducedMotion';

const COLLEGE_LOGO = require('../../assets/college-logo.png');

export interface SplashIntroProps {
  isExiting?: boolean;
  onExitComplete?: () => void;
}

const ENTER_SPRING = {
  damping: 24,
  stiffness: 180,
  mass: 0.9,
};

export function SplashIntro({ isExiting = false, onExitComplete }: SplashIntroProps) {
  const reducedMotion = useReducedMotion();
  const containerOpacity = useSharedValue(1);
  const containerScale = useSharedValue(1);

  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.88);
  const ringOpacity = useSharedValue(0);
  const ringScale = useSharedValue(0.82);

  const dividerScaleX = useSharedValue(0);
  const textOpacity = useSharedValue(0);
  const textY = useSharedValue(12);
  const footerOpacity = useSharedValue(0);
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reducedMotion) {
      logoOpacity.value = 1;
      logoScale.value = 1;
      ringOpacity.value = 1;
      ringScale.value = 1;
      dividerScaleX.value = 1;
      textOpacity.value = 1;
      textY.value = 0;
      footerOpacity.value = 1;
      progress.value = 1;
      return;
    }

    // 1. Emblem & hairline frame settle cleanly
    logoOpacity.value = withTiming(1, { duration: 420, easing: EASE_OUT_QUINT });
    logoScale.value = withSpring(1, ENTER_SPRING);
    ringOpacity.value = withDelay(120, withTiming(1, { duration: 480, easing: EASE_OUT_QUINT }));
    ringScale.value = withDelay(120, withSpring(1, ENTER_SPRING));

    // 2. Title & institution lockup glide into place
    textOpacity.value = withDelay(180, withTiming(1, { duration: 400, easing: EASE_OUT_QUINT }));
    textY.value = withDelay(180, withSpring(0, ENTER_SPRING));

    // 3. Precision horizontal divider draws outward
    dividerScaleX.value = withDelay(
      260,
      withTiming(1, { duration: 440, easing: Easing.out(Easing.cubic) })
    );

    // 4. Footer & hairline loader
    footerOpacity.value = withDelay(320, withTiming(1, { duration: 360, easing: EASE_OUT_QUINT }));
    progress.value = withDelay(
      200,
      withTiming(1, { duration: 1080, easing: Easing.inOut(Easing.cubic) })
    );

    return () => {
      cancelAnimation(logoOpacity);
      cancelAnimation(logoScale);
      cancelAnimation(ringOpacity);
      cancelAnimation(ringScale);
      cancelAnimation(dividerScaleX);
      cancelAnimation(textOpacity);
      cancelAnimation(textY);
      cancelAnimation(footerOpacity);
      cancelAnimation(progress);
    };
  }, [
    dividerScaleX,
    footerOpacity,
    logoOpacity,
    logoScale,
    progress,
    reducedMotion,
    ringOpacity,
    ringScale,
    textOpacity,
    textY,
  ]);

  useEffect(() => {
    if (!isExiting) return;

    if (reducedMotion) {
      containerOpacity.value = 0;
      onExitComplete?.();
      return;
    }

    containerScale.value = withTiming(1.025, { duration: 320, easing: Easing.out(Easing.cubic) });
    containerOpacity.value = withTiming(
      0,
      { duration: 280, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished && onExitComplete) {
          runOnJS(onExitComplete)();
        }
      }
    );
  }, [containerOpacity, containerScale, isExiting, onExitComplete, reducedMotion]);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
    transform: [{ scale: containerScale.value }],
  }));

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: ringOpacity.value,
    transform: [{ scale: ringScale.value }],
  }));

  const textStyle = useAnimatedStyle(() => ({
    opacity: textOpacity.value,
    transform: [{ translateY: textY.value }],
  }));

  const dividerStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: dividerScaleX.value }],
  }));

  const footerStyle = useAnimatedStyle(() => ({
    opacity: footerOpacity.value,
  }));

  const barStyle = useAnimatedStyle(() => ({
    width: `${Math.round(progress.value * 100)}%`,
  }));

  const version = Constants.expoConfig?.version || '1.0.0';

  return (
    <Animated.View
      pointerEvents={isExiting ? 'none' : 'auto'}
      style={[StyleSheet.absoluteFill, containerStyle, { zIndex: 100 }]}
      className="items-center justify-center bg-white dark:bg-[#0B1220] px-8"
    >
      {/* Subtle architectural top accent bar */}
      <View className="absolute top-0 left-0 right-0 h-1 bg-[#142B4A] dark:bg-blue-500" />

      {/* Center Lockup */}
      <View className="items-center">
        {/* Precision double-frame emblem */}
        <View className="items-center justify-center mb-7">
          <Animated.View
            style={ringStyle}
            className="h-32 w-32 items-center justify-center rounded-[30px] border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-slate-900/60"
          >
            <Animated.View
              style={[
                logoStyle,
                {
                  shadowColor: '#142B4A',
                  shadowOffset: { width: 0, height: 10 },
                  shadowOpacity: 0.08,
                  shadowRadius: 20,
                  elevation: 6,
                },
              ]}
              className="h-24 w-24 items-center justify-center rounded-[22px] bg-white p-2 border border-slate-100"
            >
              <Image
                source={COLLEGE_LOGO}
                style={{ width: 78, height: 78 }}
                resizeMode="contain"
                accessibilityLabel="Annai Theresa Arts and Science College logo"
              />
            </Animated.View>
          </Animated.View>
        </View>

        {/* Typography hierarchy */}
        <Animated.View style={textStyle} className="items-center">
          <Text
            style={{ letterSpacing: 2.2 }}
            className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase mb-2"
          >
            Academic ERP
          </Text>

          <Text
            style={{ letterSpacing: -0.6 }}
            className="text-[28px] font-extrabold text-[#142B4A] dark:text-white text-center"
          >
            Master Timetable
          </Text>

          <Animated.View
            style={dividerStyle}
            className="my-3.5 h-[1.5px] w-12 rounded-full bg-blue-600/80 dark:bg-blue-400"
          />

          <Text className="text-[13px] font-medium text-slate-600 dark:text-slate-300 text-center">
            Annai Theresa Arts &amp; Science College
          </Text>
          <Text className="mt-1 text-[11px] text-slate-400 dark:text-slate-500 text-center">
            Thirukazhukundram • Faculty &amp; Administration
          </Text>
        </Animated.View>

        {/* Minimal hairline progress bar */}
        <View className="mt-10 h-[2px] w-40 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
          <Animated.View
            style={barStyle}
            className="h-full rounded-full bg-[#142B4A] dark:bg-blue-400"
          />
        </View>
      </View>

      {/* Restrained enterprise footer */}
      <Animated.View
        style={footerStyle}
        className="absolute bottom-10 items-center gap-1"
      >
        <Text
          style={{ letterSpacing: 1.2 }}
          className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase"
        >
          Version {version}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
