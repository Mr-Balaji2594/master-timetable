import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';

const THEME_KEY = 'mt_theme_mode';

export type ThemeMode = 'light' | 'dark';

interface AppUiState {
  selectedDay: number;
  setSelectedDay: (day: number) => void;
  leaveScope: 'my' | 'approvals';
  setLeaveScope: (scope: 'my' | 'approvals') => void;
  offlineMode: boolean;
  setOfflineMode: (offline: boolean) => void;
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  hydrateTheme: () => Promise<void>;
  resetUi: () => void;
}

const getInitialDay = () => {
  const d = new Date().getDay();
  return d >= 1 && d <= 6 ? d : 1;
};

export const useAppStore = create<AppUiState>((set) => ({
  selectedDay: getInitialDay(),
  setSelectedDay: (selectedDay) => set({ selectedDay }),
  leaveScope: 'my',
  setLeaveScope: (leaveScope) => set({ leaveScope }),
  offlineMode: false,
  setOfflineMode: (offlineMode) => set({ offlineMode }),
  themeMode: 'light',
  setThemeMode: (themeMode) => {
    set({ themeMode });
    AsyncStorage.setItem(THEME_KEY, themeMode).catch(() => {});
  },
  hydrateTheme: async () => {
    try {
      const saved = await AsyncStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        set({ themeMode: saved });
      }
    } catch {
      // Default remains light.
    }
  },
  resetUi: () =>
    set({
      selectedDay: getInitialDay(),
      leaveScope: 'my',
      offlineMode: false,
    }),
}));
