import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Lock } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { extractApiError } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const schema = z
  .object({
    current_password: z.string().min(1, 'Current password is required.'),
    new_password: z.string().min(8, 'Use at least 8 characters.'),
    confirmation: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((d) => d.new_password === d.confirmation, {
    message: 'Passwords do not match.',
    path: ['confirmation'],
  });

type FormValues = z.infer<typeof schema>;

export default function ChangePasswordRoute() {
  const { user, changePassword, logout } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { current_password: '', new_password: '', confirmation: '' },
  });

  const onSubmit = async (values: FormValues) => {
    setServerError(null);
    try {
      await changePassword(values.current_password, values.new_password, values.confirmation);
    } catch (err) {
      setServerError(extractApiError(err));
    }
  };

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 20 }}>
        <View className="rounded-3xl border border-border bg-card p-6 gap-4 shadow-sm">
          <View className="flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60">
              <Lock size={22} color="#d97706" />
            </View>
            <View className="flex-1">
              <Text className="text-lg font-bold text-ink">Password Update Required</Text>
              <Text className="text-xs text-muted">Hi {user?.name}</Text>
            </View>
          </View>

          {serverError ? (
            <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
              <Text className="text-xs text-red-600 dark:text-red-400">{serverError}</Text>
            </View>
          ) : null}

          <Controller
            control={control}
            name="current_password"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Current Password"
                secureTextEntry
                value={value}
                onChangeText={onChange}
                error={errors.current_password?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="new_password"
            render={({ field: { onChange, value } }) => (
              <Input
                label="New Password"
                secureTextEntry
                value={value}
                onChangeText={onChange}
                error={errors.new_password?.message}
              />
            )}
          />
          <Controller
            control={control}
            name="confirmation"
            render={({ field: { onChange, value } }) => (
              <Input
                label="Confirm New Password"
                secureTextEntry
                value={value}
                onChangeText={onChange}
                error={errors.confirmation?.message}
              />
            )}
          />

          <Button
            label="Update Password"
            size="lg"
            loading={isSubmitting}
            onPress={() => {
              handleSubmit(onSubmit)();
            }}
          />
          <Button label="Sign Out" variant="destructive" onPress={logout} />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
