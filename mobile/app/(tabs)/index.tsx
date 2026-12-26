import React, { useMemo } from 'react';
import { RefreshControl, ScrollView, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { BookOpen, Clock, FileWarning, Sparkles, Users } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { readCache, writeCache } from '@/lib/cache';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { SkeletonList } from '@/components/ui/skeleton';
import { WeeklyBarChart } from '@/components/ui/weekly-bar-chart';

interface TodayClass {
  id: number;
  period_no: number;
  room_no: string | null;
  class_name: string | null;
  subject_name: string | null;
  subject_code: string | null;
}

interface DashboardData {
  date: string;
  stats: {
    today_classes_count: number;
    today_substitutions_count: number;
    my_pending_leaves_count: number;
    pending_approvals_count: number;
    unread_notices_count: number;
  };
  today_classes: TodayClass[];
}

interface SlotLite {
  day_of_week: number;
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export default function HomeTab() {
  const { user, settings, refreshProfile } = useAuth();
  const periodsPerDay = Math.max(1, Math.min(12, Number(settings?.periods_per_day) || 6));
  const academicYear = String(settings?.academic_year || '').trim();
  const academicSemester = String(settings?.academic_semester || '').trim();
  const { offlineMode, setOfflineMode, themeMode } = useAppStore();
  const isDark = themeMode === 'dark';

  const dashboardQuery = useQuery({
    queryKey: ['dashboard', user?.id],
    queryFn: async () => {
      try {
        const res = await api.get<{ data: DashboardData }>('/dashboard');
        await writeCache(`dashboard:${user?.id}`, res.data.data);
        setOfflineMode(false);
        return res.data.data;
      } catch (err) {
        const cached = await readCache<DashboardData>(`dashboard:${user?.id}`);
        if (cached) {
          setOfflineMode(true);
          return cached.data;
        }
        throw err;
      }
    },
    enabled: Boolean(user?.id),
  });

  const weeklyQuery = useQuery({
    queryKey: ['timetable-chart', user?.id],
    queryFn: async () => {
      const res = await api.get<{ data: { slots: SlotLite[] } }>('/timetable/my');
      return res.data.data?.slots || [];
    },
    enabled: Boolean(user?.id),
  });

  const chartData = useMemo(() => {
    const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const counts = [0, 0, 0, 0, 0, 0];
    for (const s of weeklyQuery.data || []) {
      if (s.day_of_week >= 1 && s.day_of_week <= 6) {
        counts[s.day_of_week - 1] += 1;
      }
    }
    return labels.map((label, i) => ({
      label,
      value: counts[i],
      color: i + 1 === new Date().getDay() ? (isDark ? '#818cf8' : '#4f46e5') : isDark ? '#475569' : '#cbd5e1',
    }));
  }, [isDark, weeklyQuery.data]);

      const data = dashboardQuery.data;
  const nextClass = data?.today_classes?.[0] ?? null;
  const freePeriodsToday = Math.max(0, periodsPerDay - (data?.stats.today_classes_count ?? 0));

  return (
    <ScrollView
      className="flex-1 bg-surface"
      contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: 28 }}
      refreshControl={
        <RefreshControl
          refreshing={dashboardQuery.isRefetching}
          onRefresh={() => {
            refreshProfile();
            dashboardQuery.refetch();
            weeklyQuery.refetch();
          }}
        />
      }
    >
      <Animated.View
        entering={FadeInDown.duration(380)}
        className="overflow-hidden rounded-3xl bg-brand p-5 shadow-md"
      >
        <View className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/15" />
        <View className="absolute -bottom-12 -left-8 h-28 w-28 rounded-full bg-white/10" />

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-1.5">
            <Sparkles size={14} color="#e0e7ff" />
            <Text className="text-xs font-semibold text-indigo-100">{getGreeting()}</Text>
          </View>
          <View className="rounded-full bg-white/20 px-2.5 py-1">
            <Text className="text-[10px] font-bold uppercase tracking-wider text-white">
              {offlineMode ? 'Offline Cache' : (user?.role || 'staff').replace(/_/g, ' ')}
            </Text>
          </View>
        </View>

        <Text className="mt-2 text-2xl font-extrabold tracking-tight text-white">
          {user?.name}
        </Text>
        <Text className="mt-0.5 text-xs text-indigo-100">
          {user?.emp_id} • {user?.department_name || 'College'}
          {academicYear || academicSemester
            ? `\n${[academicYear, academicSemester ? `${academicSemester} Sem` : ''].filter(Boolean).join(' • ')}`
            : ''}
        </Text>
      </Animated.View>

      {dashboardQuery.error ? (
        <View className="rounded-2xl border border-red-200 bg-red-50 dark:bg-red-950/50 dark:border-red-900 p-3.5">
          <Text className="text-xs font-medium text-red-600 dark:text-red-400">
            {extractApiError(dashboardQuery.error)}
          </Text>
        </View>
      ) : null}

      {dashboardQuery.isLoading && !data ? (
        <SkeletonList count={3} />
      ) : (
        <>
          {nextClass ? (
            <Animated.View entering={FadeInDown.delay(45).duration(340)}>
              <Card className="border-l-4 border-l-teal gap-1.5">
                <View className="flex-row items-center justify-between">
                  <Badge label={`Next • Period ${nextClass.period_no}`} variant="default" />
                  <Text className="text-[11px] font-semibold text-muted">
                    {freePeriodsToday} free period(s) today
                  </Text>
                </View>
                <CardTitle>
                  {nextClass.subject_name || 'Upcoming Class'}{' '}
                  {nextClass.subject_code ? `(${nextClass.subject_code})` : ''}
                </CardTitle>
                <CardDescription>
                  {nextClass.class_name || 'Class'}
                  {nextClass.room_no ? ` • Room ${nextClass.room_no}` : ''}
                </CardDescription>
              </Card>
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeInDown.delay(70).duration(360)} className="flex-row flex-wrap gap-2.5">
            <Card className="w-[48%] gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-brand-light">
                <BookOpen size={18} color="#4f46e5" />
              </View>
              <View>
                <Text className="text-2xl font-extrabold text-ink">
                  {data?.stats.today_classes_count ?? 0}
                </Text>
                <CardDescription>Classes Today</CardDescription>
              </View>
            </Card>
            <Card className="w-[48%] gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60">
                <Clock size={18} color="#d97706" />
              </View>
              <View>
                <Text className="text-2xl font-extrabold text-ink">
                  {data?.stats.today_substitutions_count ?? 0}
                </Text>
                <CardDescription>Substitutions</CardDescription>
              </View>
            </Card>
            <Card className="w-[48%] gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-red-50 dark:bg-red-950/60">
                <FileWarning size={18} color="#dc2626" />
              </View>
              <View>
                <Text className="text-2xl font-extrabold text-ink">
                  {data?.stats.my_pending_leaves_count ?? 0}
                </Text>
                <CardDescription>My Pending Leave</CardDescription>
              </View>
            </Card>
            <Card className="w-[48%] gap-2">
              <View className="h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 dark:bg-emerald-950/60">
                <Users size={18} color="#16a34a" />
              </View>
              <View>
                <Text className="text-2xl font-extrabold text-brand">
                  {user?.is_management
                    ? data?.stats.pending_approvals_count ?? 0
                    : data?.stats.unread_notices_count ?? 0}
                </Text>
                <CardDescription>
                  {user?.is_management ? 'Approvals Queue' : 'Unread Notices'}
                </CardDescription>
              </View>
            </Card>
          </Animated.View>

          <Animated.View entering={FadeInDown.delay(130).duration(380)}>
            <Card className="gap-2">
              <View className="flex-row items-center justify-between">
                <View>
                  <CardTitle>Weekly Class Load</CardTitle>
                  <CardDescription>Today highlighted in indigo</CardDescription>
                </View>
                <Badge label="Mon–Sat" variant="default" />
              </View>
              <WeeklyBarChart data={chartData} />
            </Card>
          </Animated.View>

          <View className="flex-row items-center justify-between mt-1">
            <Text className="text-sm font-bold text-ink">Today's Classes</Text>
            <Badge label={`${data?.today_classes?.length ?? 0} periods`} variant="secondary" />
          </View>

          {data?.today_classes?.length ? (
            data.today_classes.map((slot, idx) => (
              <Animated.View key={slot.id} entering={FadeInDown.delay(160 + idx * 45).duration(300)}>
                <Card className="flex-row items-center gap-3.5 border-l-4 border-l-brand">
                  <View className="h-12 w-12 items-center justify-center rounded-2xl bg-brand-light">
                    <Text className="text-sm font-extrabold text-brand">P{slot.period_no}</Text>
                  </View>
                  <View className="flex-1">
                    <Text className="text-sm font-bold text-ink">
                      {slot.subject_name || 'Subject'}{' '}
                      {slot.subject_code ? `(${slot.subject_code})` : ''}
                    </Text>
                    <CardDescription>
                      {slot.class_name || 'Class'}
                      {slot.room_no ? ` • Room ${slot.room_no}` : ''}
                    </CardDescription>
                  </View>
                </Card>
              </Animated.View>
            ))
          ) : (
            <Card className="items-center py-6">
              <CardDescription>No classes scheduled for today.</CardDescription>
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}
