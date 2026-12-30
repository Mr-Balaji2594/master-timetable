import '../global.css';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/ui/button';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme, vars } from 'nativewind';
import { QueryClientProvider } from '@tanstack/react-query';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { queryClient } from '@/lib/queryClient';
import {
  authenticateWithBiometrics,
  getBiometricEnabled,
  isBiometricSupported,
} from '@/lib/biometrics';
import { addNotificationTapListener, configureNotificationHandler } from '@/lib/notifications';
import { BiometricLockGate } from '@/components/BiometricLockGate';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { SplashIntro } from '@/components/SplashIntro';
import { ToastProvider } from '@/components/ui/toast';
import { useAppStore } from '@/store/useAppStore';

configureNotificationHandler();

function AuthGate() {
  const { loading, user, settings, pendingTotp, refreshProfile, logout } = useAuth();
  const isMaintenance = Boolean(settings?.maintenance_mode_enabled) && Boolean(user) && !user?.is_admin;
  const maintenanceMessage =
    typeof settings?.maintenance_mode_message === 'string' && settings.maintenance_mode_message.trim()
      ? settings.maintenance_mode_message
      : 'System is currently under maintenance. Please try again later.';
  const [introDone, setIntroDone] = useState(false);
  const [splashMounted, setSplashMounted] = useState(true);
  const [biometricChecked, setBiometricChecked] = useState(false);
  const [locked, setLocked] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), 1450);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!user) {
        if (active) {
          setLocked(false);
          setBiometricChecked(true);
        }
        return;
      }

      const [supported, enabled] = await Promise.all([
        isBiometricSupported(),
        getBiometricEnabled(),
      ]);

      if (active) {
        setLocked(supported && enabled);
        setBiometricChecked(true);
      }
    })();

    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    return addNotificationTapListener((type) => {
      if (type === 'leave') {
        router.push('/(tabs)/leave');
      } else if (type === 'notice') {
        router.push('/(tabs)/notices');
      } else if (type === 'substitution') {
        router.push('/(tabs)/more');
      }
    });
  }, [router]);

  const ready = !loading && introDone && biometricChecked;

  useEffect(() => {
    if (!ready || locked) return;

    const current = segments[0];

    if (pendingTotp) {
      if (current !== 'totp') {
        router.replace('/totp');
      }
      return;
    }

    if (!user) {
      if (current !== 'login') {
        router.replace('/login');
      }
      return;
    }

    if (user.must_change_password) {
      if (current !== 'change-password') {
        router.replace('/change-password');
      }
      return;
    }

    if (current === 'login' || current === 'totp' || current === 'change-password' || !current) {
      router.replace('/(tabs)');
    }
  }, [ready, locked, pendingTotp, router, segments, user]);

  const { themeMode } = useAppStore();
  const screenBg = themeMode === 'dark' ? '#0b1220' : '#f5f7fb';

  return (
    <>
      {isMaintenance ? (
        <View className="flex-1 items-center justify-center bg-surface px-8 gap-4">
          <Text className="text-2xl font-extrabold text-ink text-center">Under Maintenance</Text>
          <Text className="text-sm text-muted text-center leading-5">{maintenanceMessage}</Text>
          <View className="w-full gap-2 mt-2">
            <Button label="Check Again" size="lg" onPress={() => { refreshProfile(); }} />
            <Button label="Sign Out" variant="ghost" onPress={logout} />
          </View>
        </View>
      ) : user && locked ? (
        <BiometricLockGate
          userName={user.name}
          onUnlock={async () => {
            const ok = await authenticateWithBiometrics();
            if (ok) setLocked(false);
          }}
          onSignOut={async () => {
            setLocked(false);
            await logout();
          }}
        />
      ) : (
        <Stack
          screenOptions={{
            headerShown: false,
            animation: 'fade',
            contentStyle: { backgroundColor: screenBg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="login" />
          <Stack.Screen name="totp" />
          <Stack.Screen name="change-password" />
          <Stack.Screen name="qr-scanner" options={{ presentation: 'fullScreenModal' }} />
          <Stack.Screen name="lesson-plans" />
          <Stack.Screen name="live-pulse" />
          <Stack.Screen name="bookings" />
        </Stack>
      )}
      {splashMounted ? (
        <SplashIntro
          isExiting={ready}
          onExitComplete={() => setSplashMounted(false)}
        />
      ) : null}
    </>
  );
}

const lightThemeVars = vars({
  '--color-primary': '#142b4a',
  '--color-secondary': '#2563eb',
  '--color-accent': '#14b8a6',
  '--color-surface': '#f5f7fb',
  '--color-card': '#ffffff',
  '--color-ink': '#172033',
  '--color-muted': '#64748b',
  '--color-border': '#e2e8f0',
  '--color-brand': '#142b4a',
  '--color-brand-light': '#e8eef6',
});

const darkThemeVars = vars({
  '--color-primary': '#2563eb',
  '--color-secondary': '#3b82f6',
  '--color-accent': '#2dd4bf',
  '--color-surface': '#0b1220',
  '--color-card': '#131e33',
  '--color-ink': '#f8fafc',
  '--color-muted': '#94a3b8',
  '--color-border': '#1e2d48',
  '--color-brand': '#2563eb',
  '--color-brand-light': '#172554',
});

export default function RootLayout() {
  const { setColorScheme } = useColorScheme();
  const { themeMode, hydrateTheme } = useAppStore();

  useEffect(() => {
    hydrateTheme();
  }, [hydrateTheme]);

  useEffect(() => {
    setColorScheme(themeMode);
  }, [setColorScheme, themeMode]);

  const isDark = themeMode === 'dark';

  return (
    <ErrorBoundary>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <View
          style={[
            { flex: 1, backgroundColor: isDark ? '#0b1220' : '#f5f7fb' },
            isDark ? darkThemeVars : lightThemeVars,
          ]}
        >
          <QueryClientProvider client={queryClient}>
            <BottomSheetModalProvider>
              <ToastProvider>
                <AuthProvider>
                  <StatusBar style={isDark ? 'light' : 'dark'} />
                  <AuthGate />
                </AuthProvider>
              </ToastProvider>
            </BottomSheetModalProvider>
          </QueryClientProvider>
        </View>
      </GestureHandlerRootView>
    </ErrorBoundary>
  );
}
