import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { clearOfflineTimetableDb } from '../database/timetableDb';
import { api, extractApiError, registerAuthFailureHandler } from '../lib/api';
import { clearOfflineCache } from '../lib/cache';
import { registerForPushNotifications, unregisterPushToken } from '../lib/notifications';
import { clearToken, getToken, setToken } from '../lib/storage';
import { BootstrapPayload, LoginResponse, MobileUser } from '../types/auth';

interface PendingTotp {
  challengeToken: string;
  empId: string;
  name: string;
}

interface AuthContextValue {
  loading: boolean;
  user: MobileUser | null;
  permissions: Record<string, boolean>;
  settings: Record<string, unknown>;
  unreadNotificationsCount: number;
  pendingTotp: PendingTotp | null;
  authNotice: string | null;
  clearAuthNotice: () => void;
  login: (empId: string, departmentId: number, password: string) => Promise<void>;
  verifyTotp: (code: string) => Promise<void>;
  cancelTotp: () => void;
  changePassword: (
    currentPassword: string,
    newPassword: string,
    confirmation: string
  ) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
  can: (moduleKey: string) => boolean;
  moduleEnabled: (settingKey: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<MobileUser | null>(null);
  const [permissions, setPermissions] = useState<Record<string, boolean>>({});
  const [settings, setSettings] = useState<Record<string, unknown>>({});
  const [unreadNotificationsCount, setUnreadNotificationsCount] = useState(0);
  const [pendingTotp, setPendingTotp] = useState<PendingTotp | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const applyBootstrap = useCallback((payload: BootstrapPayload) => {
    setUser(payload.user);
    setPermissions(payload.permissions || {});
    setSettings(payload.settings || {});
    setUnreadNotificationsCount(payload.unread_notifications_count || 0);
    registerForPushNotifications();
  }, []);

  const resetAuthState = useCallback(() => {
    setUser(null);
    setPermissions({});
    setSettings({});
    setUnreadNotificationsCount(0);
    setPendingTotp(null);
  }, []);

  useEffect(() => {
    registerAuthFailureHandler((_code, message) => {
      clearOfflineCache();
      clearOfflineTimetableDb();
      resetAuthState();
      if (message) {
        setAuthNotice(message);
      }
    });
  }, [resetAuthState]);

  const refreshProfile = useCallback(async () => {
    const res = await api.get<{ success: boolean; data: BootstrapPayload }>('/auth/me');
    if (res.data?.data) {
      applyBootstrap(res.data.data);
    }
  }, [applyBootstrap]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        if (!token) {
          return;
        }
        const res = await api.get<{ success: boolean; data: BootstrapPayload }>('/auth/me');
        if (active && res.data?.data) {
          applyBootstrap(res.data.data);
        }
      } catch {
        await clearToken();
        if (active) {
          resetAuthState();
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [applyBootstrap, resetAuthState]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && user?.id) {
        api
          .get<{ success: boolean; data: BootstrapPayload }>('/auth/me')
          .then((res) => {
            if (res.data?.data) {
              applyBootstrap(res.data.data);
            }
          })
          .catch(() => {
            // Silently keep current state when offline.
          });
      }
    });
    return () => sub.remove();
  }, [applyBootstrap, user?.id]);

  const login = useCallback(
    async (empId: string, departmentId: number, password: string) => {
      setAuthNotice(null);
      const deviceName = `MasterTimetable (${Platform.OS})`;
      const res = await api.post<LoginResponse>('/auth/login', {
        emp_id: empId.trim(),
        department_id: departmentId,
        password,
        device_name: deviceName,
      });

      const body = res.data;
      if (body.requires_totp && body.challenge_token) {
        setPendingTotp({
          challengeToken: body.challenge_token,
          empId: body.employee?.emp_id || empId,
          name: body.employee?.name || '',
        });
        return;
      }

      if (body.token && body.data) {
        await setToken(body.token);
        setPendingTotp(null);
        applyBootstrap(body.data);
        return;
      }

      throw new Error(extractApiError(new Error('Unexpected login response.')));
    },
    [applyBootstrap]
  );

  const verifyTotp = useCallback(
    async (code: string) => {
      if (!pendingTotp) {
        throw new Error('Verification session expired. Please sign in again.');
      }

      const res = await api.post<LoginResponse>('/auth/totp/verify', {
        challenge_token: pendingTotp.challengeToken,
        code: code.trim(),
      });

      const body = res.data;
      if (body.token && body.data) {
        await setToken(body.token);
        setPendingTotp(null);
        applyBootstrap(body.data);
        return;
      }

      throw new Error('Invalid authenticator response.');
    },
    [applyBootstrap, pendingTotp]
  );

  const cancelTotp = useCallback(() => {
    setPendingTotp(null);
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string, confirmation: string) => {
      const res = await api.post<{ success: boolean; data: BootstrapPayload }>(
        '/auth/change-password',
        {
          current_password: currentPassword,
          new_password: newPassword,
          new_password_confirmation: confirmation,
          revoke_other_tokens: true,
        }
      );

      if (res.data?.data) {
        applyBootstrap(res.data.data);
      }
    },
    [applyBootstrap]
  );

  const logout = useCallback(async () => {
    try {
      await unregisterPushToken();
      await api.post('/auth/logout');
    } catch {
      // Clear local session even if server is unreachable.
    } finally {
      await clearToken();
      await clearOfflineCache();
      await clearOfflineTimetableDb();
      resetAuthState();
      setAuthNotice(null);
    }
  }, [resetAuthState]);

  const can = useCallback(
    (moduleKey: string) => {
      if (user?.is_admin) return true;
      return Boolean(permissions[moduleKey]);
    },
    [permissions, user?.is_admin]
  );

  const moduleEnabled = useCallback(
    (settingKey: string) => {
      if (!(settingKey in settings)) return true;
      return Boolean(settings[settingKey]);
    },
    [settings]
  );

  return (
    <AuthContext.Provider
      value={{
        loading,
        user,
        permissions,
        settings,
        unreadNotificationsCount,
        pendingTotp,
        authNotice,
        clearAuthNotice: () => setAuthNotice(null),
        login,
        verifyTotp,
        cancelTotp,
        changePassword,
        refreshProfile,
        logout,
        can,
        moduleEnabled,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
