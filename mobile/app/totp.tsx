import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { KeyRound } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const totpSchema = z.object({
  code: z.string().trim().min(6, 'Enter your 6-digit authenticator code.').max(6),
});

export default function TotpRoute() {
  const { pendingTotp, verifyTotp, cancelTotp } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<{ code: string }>({
    resolver: zodResolver(totpSchema),
    defaultValues: { code: '' },
  });

  const onSubmit = async ({ code }: { code: string }) => {
    setServerError(null);
    try {
      await verifyTotp(code);
    } catch (err) {
      setServerError(extractApiError(err));
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 justify-center bg-surface p-6"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Animated.View
        entering={FadeInUp.duration(360)}
        className="rounded-3xl border border-border bg-card p-6 gap-4 shadow-sm"
      >
        <View className="flex-row items-center gap-3">
          <View className="h-11 w-11 items-center justify-center rounded-xl bg-brand-light">
            <KeyRound size={22} color="#6366f1" />
          </View>
          <View className="flex-1">
            <Text className="text-lg font-bold text-ink">Two-Factor Verification</Text>
            <Text className="text-xs text-muted">
              {pendingTotp?.name || pendingTotp?.empId}
            </Text>
          </View>
        </View>

        {serverError ? (
          <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
            <Text className="text-xs text-red-600 dark:text-red-400">{serverError}</Text>
          </View>
        ) : null}

        <Controller
          control={control}
          name="code"
          render={({ field: { onChange, value } }) => (
            <Input
              placeholder="000000"
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              value={value}
              onChangeText={onChange}
              error={errors.code?.message}
              className="text-center text-2xl font-bold tracking-[10px]"
            />
          )}
        />

        <Button
          label="Verify & Sign In"
          size="lg"
          loading={isSubmitting}
          onPress={() => {
            handleSubmit(onSubmit)();
          }}
        />
        <Button label="Back to Sign In" variant="ghost" onPress={cancelTotp} />
      </Animated.View>
    </KeyboardAvoidingView>
  );
}
