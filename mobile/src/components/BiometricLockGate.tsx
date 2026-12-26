import React from 'react';
import { Image, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Fingerprint } from 'lucide-react-native';
import { Button } from '@/components/ui/button';

const COLLEGE_LOGO = require('../../assets/college-logo.png');

export function BiometricLockGate({
  userName,
  onUnlock,
  onSignOut,
}: {
  userName?: string;
  onUnlock: () => void;
  onSignOut: () => void;
}) {
  return (
    <Animated.View
      entering={FadeIn.duration(260)}
      className="flex-1 items-center justify-center bg-surface px-8 gap-5"
    >
      <View className="h-24 w-24 items-center justify-center rounded-3xl bg-white p-2 border border-slate-200 shadow-sm">
        <Image
          source={COLLEGE_LOGO}
          style={{ width: 76, height: 76 }}
          resizeMode="contain"
          accessibilityLabel="College logo"
        />
      </View>

      <View className="flex-row items-center gap-1.5 rounded-full bg-brand-light px-3 py-1 border border-indigo-200 dark:border-indigo-800">
        <Fingerprint size={14} color="#6366f1" />
        <Text className="text-[11px] font-semibold text-brand">Biometric Lock</Text>
      </View>

      <View className="items-center gap-1">
        <Text className="text-2xl font-bold text-ink">App Locked</Text>
        <Text className="text-sm text-muted text-center">
          Verify your identity to access {userName ? `${userName}'s` : 'your'} workspace
        </Text>
      </View>

      <View className="w-full gap-2.5 mt-2">
        <Button label="Unlock with Biometrics" size="lg" onPress={onUnlock} />
        <Button label="Sign Out Instead" variant="ghost" onPress={onSignOut} />
      </View>
    </Animated.View>
  );
}
