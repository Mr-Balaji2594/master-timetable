import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, DoorOpen, Radio } from 'lucide-react-native';
import { api, extractApiError } from '@/lib/api';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { Card, CardDescription } from '@/components/ui/card';
import { SkeletonList } from '@/components/ui/skeleton';

interface LiveClass {
  id: number;
  room_no: string;
  class_name: string;
  subject_name: string;
  subject_code: string;
  faculty_name: string;
  is_substituted: boolean;
}

interface LivePulseData {
  today: string;
  day_order: number | null;
  active_period: number | null;
  active_timing_label: string | null;
  is_working_day: boolean;
  live_classes: LiveClass[];
  free_rooms: string[];
  notices: { id: number; title: string; priority: string }[];
}

function formatClock(date: Date): string {
  return date
    .toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    })
    .toUpperCase();
}

export default function LivePulseScreen() {
  const router = useRouter();
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const [clock, setClock] = useState(() => formatClock(new Date()));

  useEffect(() => {
    const id = setInterval(() => setClock(formatClock(new Date())), 1000);
    return () => clearInterval(id);
  }, []);

  const query = useQuery({
    queryKey: ['live-pulse'],
    queryFn: async ({ signal }) => {
      const res = await api.get<{ data: LivePulseData }>('/live-pulse', { signal });
      return res.data.data;
    },
    refetchInterval: 60_000,
  });

  const data = query.data;

  return (
    <View className="flex-1 bg-surface">
      <View className="flex-row items-center justify-between border-b border-border bg-card px-4 pt-12 pb-3">
        <Pressable onPress={() => router.back()} className="flex-row items-center gap-2 py-1">
          <ArrowLeft size={20} color={isDark ? '#f8fafc' : '#172033'} />
          <View>
            <View className="flex-row items-center gap-1.5">
              <Radio size={14} color="#16a34a" />
              <Text className="text-base font-bold text-ink">Live Campus Pulse</Text>
            </View>
            <Text className="text-[11px] text-muted">
              {clock}
              {data?.active_period ? ` • Period ${data.active_period}` : ''}
            </Text>
          </View>
        </Pressable>
        {data?.active_timing_label ? (
          <Badge label={data.active_timing_label} variant="default" />
        ) : null}
      </View>

      <FlatList
        data={query.isLoading ? [] : data?.live_classes || []}
        keyExtractor={(c) => String(c.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }}
        initialNumToRender={10}
        windowSize={5}
        removeClippedSubviews
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => { query.refetch(); }} />
        }
        ListHeaderComponent={
          <View className="gap-3 pb-1">
            {query.isLoading ? <SkeletonList count={4} /> : null}
            {query.error ? (
              <View className="rounded-xl border border-red-200 bg-red-50 p-3">
                <Text className="text-xs text-red-600">{extractApiError(query.error)}</Text>
              </View>
            ) : null}

            {data ? (
              <View className="flex-row gap-2.5">
                <Card className="flex-1 items-center py-3">
                  <Text className="text-xl font-extrabold text-ink">
                    {data.live_classes.length}
                  </Text>
                  <Text className="text-[11px] text-muted">Running Classes</Text>
                </Card>
                <Card className="flex-1 items-center py-3">
                  <Text className="text-xl font-extrabold text-emerald-600">
                    {data.free_rooms.length}
                  </Text>
                  <Text className="text-[11px] text-muted">Free Rooms</Text>
                </Card>
              </View>
            ) : null}

            {data && data.free_rooms.length > 0 ? (
              <Card className="gap-2">
                <View className="flex-row items-center gap-1.5">
                  <DoorOpen size={15} color="#16a34a" />
                  <Text className="text-xs font-bold text-ink">Free Rooms Now</Text>
                </View>
                <View className="flex-row flex-wrap gap-1.5">
                  {data.free_rooms.slice(0, 20).map((r) => (
                    <Badge key={r} label={r} variant="success" />
                  ))}
                </View>
              </Card>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !query.isLoading && data ? (
            <Card className="items-center py-8 gap-1">
              <Text className="text-sm font-semibold text-ink">
                {data.is_working_day ? 'No classes running right now' : 'Non-working day'}
              </Text>
              <CardDescription>Auto-refreshes every 60 seconds.</CardDescription>
            </Card>
          ) : undefined
        }
        renderItem={({ item: c }) => (
          <Card
            style={{ borderLeftWidth: 4, borderLeftColor: c.is_substituted ? '#f59e0b' : '#2563eb' }}
            className="gap-1"
          >
            <View className="flex-row items-center justify-between gap-2">
              <Badge label={`Room ${c.room_no}`} variant="secondary" />
              {c.is_substituted ? (
                <Badge label="Substitute" variant="warning" />
              ) : c.subject_code ? (
                <Badge label={c.subject_code} variant="default" />
              ) : null}
            </View>
            <Text className="text-sm font-bold text-ink mt-1">{c.class_name}</Text>
            <CardDescription>
              {c.subject_name} • {c.faculty_name}
            </CardDescription>
          </Card>
        )}
      />
    </View>
  );
}
