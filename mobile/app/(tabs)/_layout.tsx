import React from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { Bell, CalendarDays, ClipboardList, Home, LayoutGrid } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { useAppStore } from '@/store/useAppStore';

function TabIcon({
  icon,
  focused,
  isDark,
}: {
  icon: React.ReactNode;
  focused: boolean;
  isDark: boolean;
}) {
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 4,
        borderRadius: 999,
        backgroundColor: focused
          ? isDark
            ? 'rgba(37, 99, 235, 0.24)'
            : '#e8eef6'
          : 'transparent',
      }}
    >
      {icon}
    </View>
  );
}

export default function TabsLayout() {
  const { user, settings, can, moduleEnabled } = useAuth();
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';

  const showTimetable = moduleEnabled('module_timetable_enabled') && can('timetable');
  const showLeave = moduleEnabled('module_leave_enabled') && can('leave');
  const showNotices = moduleEnabled('module_notices_enabled') && can('notices');
  const instShort =
    typeof settings?.institution_short_name === 'string' && settings.institution_short_name.trim()
      ? settings.institution_short_name.trim()
      : null;

  const headerBg = isDark ? '#0b1220' : '#ffffff';
  const headerText = isDark ? '#f8fafc' : '#142b4a';
  const barBg = isDark ? '#131e33' : '#ffffff';
  const borderColor = isDark ? '#1e2d48' : '#e2e8f0';
  const activeColor = isDark ? '#60a5fa' : '#142b4a';
  const inactiveColor = isDark ? '#64748b' : '#64748b';

  return (
    <Tabs
      screenOptions={{
        sceneStyle: {
          backgroundColor: isDark ? '#0b1220' : '#f5f7fb',
        },
        headerStyle: {
          backgroundColor: headerBg,
          elevation: 0,
          shadowOpacity: 0,
          borderBottomWidth: 1,
          borderBottomColor: borderColor,
        },
        headerTintColor: headerText,
        headerTitleStyle: { fontWeight: '800', fontSize: 17 },
        tabBarActiveTintColor: activeColor,
        tabBarInactiveTintColor: inactiveColor,
        tabBarStyle: {
          backgroundColor: barBg,
          borderTopColor: borderColor,
          height: 66,
          paddingBottom: 8,
          paddingTop: 6,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '700', marginTop: 2 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          headerTitle: user ? (instShort ? `${instShort} Dashboard` : 'Dashboard') : 'Master Timetable',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              isDark={isDark}
              icon={<Home size={20} color={color} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="timetable"
        options={{
          title: 'Timetable',
          href: showTimetable ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              isDark={isDark}
              icon={<CalendarDays size={20} color={color} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="leave"
        options={{
          title: 'Leave',
          href: showLeave ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              isDark={isDark}
              icon={<ClipboardList size={20} color={color} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="notices"
        options={{
          title: 'Notices',
          href: showNotices ? undefined : null,
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              isDark={isDark}
              icon={<Bell size={20} color={color} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              focused={focused}
              isDark={isDark}
              icon={<LayoutGrid size={20} color={color} strokeWidth={focused ? 2.4 : 2} />}
            />
          ),
        }}
      />
    </Tabs>
  );
}
