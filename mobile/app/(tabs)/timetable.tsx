import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Wifi, WifiOff } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { tapLight } from '@/lib/haptics';
import { readOfflineTimetable, saveOfflineTimetable } from '@/database/timetableDb';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { EmptyState } from '@/components/ui/empty-state';
import { ErrorState } from '@/components/ui/error-state';
import { SearchBar } from '@/components/ui/search-bar';
import { SkeletonList } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { TimetableCard, TimetableSlotItem } from '@/components/timetable/TimetableCard';
import { TimetableDetailSheet } from '@/components/timetable/TimetableDetailSheet';
import { WeeklyGrid } from '@/components/timetable/WeeklyGrid';

interface TimetablePayload {
  slots: TimetableSlotItem[];
  count: number;
}

const DAYS = [
  { key: 0, label: 'All' },
  { key: 1, label: 'Day I' },
  { key: 2, label: 'Day II' },
  { key: 3, label: 'Day III' },
  { key: 4, label: 'Day IV' },
  { key: 5, label: 'Day V' },
  { key: 6, label: 'Day VI' },
];

export default function TimetableTab() {
  const { user, settings } = useAuth();
  const periodsPerDay = Math.max(1, Math.min(12, Number(settings?.periods_per_day) || 6));
  const periodTimings = useMemo(() => {
    const raw = String(settings?.period_timings || '');
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }, [settings?.period_timings]);
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { selectedDay, setSelectedDay, offlineMode, setOfflineMode, themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const canViewDept = Boolean(user?.is_management || user?.acts_as_hod);
  const isExecutive = Boolean(
    user?.is_admin || user?.role === 'principal' || user?.role === 'vice_principal'
  );
  const [scope, setScope] = useState<'my' | 'department'>('my');
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('weekly');
  const [search, setSearch] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<TimetableSlotItem | null>(null);
  const detailSheetRef = useRef<BottomSheetModal>(null);
  const todayDay = useMemo(() => new Date().getDay(), []);

  const cacheKey = `timetable:${user?.id}:${scope}`;

  const timetableQuery = useQuery({
    queryKey: ['timetable', user?.id, scope],
    queryFn: async ({ signal }) => {
      const cached = await readOfflineTimetable(cacheKey);
      try {
        const res = await api.get<{ data: TimetablePayload }>(
          `/timetable/my?scope=${scope}`,
          {
            signal,
            headers: cached?.etag ? { 'If-None-Match': cached.etag } : undefined,
            validateStatus: (s) => s === 200 || s === 304,
          }
        );
        if (res.status === 304 && cached) {
          setOfflineMode(false);
          return {
            payload: { slots: cached.slots, count: cached.slots.length },
            syncedAt: cached.syncedAt,
          };
        }
        const etag = (res.headers?.etag as string | undefined) || null;
        const saved = await saveOfflineTimetable(cacheKey, res.data.data.slots || [], etag);
        setOfflineMode(false);
        return { payload: res.data.data, syncedAt: saved.syncedAt };
      } catch (err) {
        if (cached) {
          setOfflineMode(true);
          return {
            payload: { slots: cached.slots, count: cached.slots.length },
            syncedAt: cached.syncedAt,
          };
        }
        throw err;
      }
    },
    enabled: Boolean(user?.id),
  });

  const allSlots = timetableQuery.data?.payload.slots || [];

  const searchedSlots = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allSlots;
    return allSlots.filter((s) =>
      [s.subject_name, s.subject_code, s.class_name, s.room_no, s.employee_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [allSlots, search]);

  const dailySlots = useMemo(() => {
    if (selectedDay === 0) return searchedSlots;
    return searchedSlots.filter((s) => s.day_of_week === selectedDay);
  }, [searchedSlots, selectedDay]);

  const slotActionMutation = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve-hod' | 'approve-principal' | 'reject' }) =>
      api.post(`/timetable/${id}/${action}`),
    onSuccess: (_, vars) => {
      detailSheetRef.current?.dismiss();
      qc.invalidateQueries({ queryKey: ['timetable'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      showToast(
        vars.action === 'reject' ? 'Timetable slot rejected.' : 'Timetable slot approved.',
        vars.action === 'reject' ? 'warning' : 'success'
      );
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const openSlot = useCallback((slot: TimetableSlotItem) => {
    tapLight();
    setSelectedSlot(slot);
    detailSheetRef.current?.present();
  }, []);

  const renderSlot = useCallback(
    ({ item, index }: { item: TimetableSlotItem; index: number }) => (
      <TimetableCard
        slot={item}
        index={index}
        showFaculty={scope === 'department'}
        isHighlighted={item.day_of_week === todayDay}
        onPress={() => openSlot(item)}
      />
    ),
    [openSlot, scope, todayDay]
  );

  const listHeader = useMemo(
    () => (
      <View className="gap-3 pb-3">
        <View className="flex-row items-center justify-between">
          <View>
            <Text className="text-lg font-extrabold text-ink">
              {scope === 'department' ? 'Department Timetable' : 'My Timetable'}
            </Text>
            {timetableQuery.data?.syncedAt ? (
              <Text className="text-[11px] text-muted">
                Synced {new Date(timetableQuery.data.syncedAt).toLocaleTimeString()}
              </Text>
            ) : null}
          </View>
          <View className="flex-row items-center gap-1.5">
            {offlineMode ? (
              <WifiOff size={14} color="#f59e0b" />
            ) : (
              <Wifi size={14} color="#16a34a" />
            )}
            <Badge
              label={offlineMode ? 'Offline' : 'Live'}
              variant={offlineMode ? 'warning' : 'success'}
            />
          </View>
        </View>

        <View className="flex-row gap-2">
          <View className="flex-1 flex-row rounded-2xl border border-border bg-card p-1">
            {(['daily', 'weekly'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => {
                  tapLight();
                  setViewMode(m);
                }}
                className={
                  viewMode === m
                    ? 'flex-1 items-center rounded-xl bg-brand py-2'
                    : 'flex-1 items-center rounded-xl py-2'
                }
              >
                <Text
                  className={
                    viewMode === m
                      ? 'text-xs font-bold text-white capitalize'
                      : 'text-xs font-semibold text-muted capitalize'
                  }
                >
                  {m}
                </Text>
              </Pressable>
            ))}
          </View>

          {canViewDept ? (
            <View className="flex-1 flex-row rounded-2xl border border-border bg-card p-1">
              {(['my', 'department'] as const).map((s) => (
                <Pressable
                  key={s}
                  onPress={() => {
                    tapLight();
                    setScope(s);
                  }}
                  className={
                    scope === s
                      ? 'flex-1 items-center rounded-xl bg-secondary py-2'
                      : 'flex-1 items-center rounded-xl py-2'
                  }
                >
                  <Text
                    className={
                      scope === s
                        ? 'text-xs font-bold text-white'
                        : 'text-xs font-semibold text-muted'
                    }
                  >
                    {s === 'my' ? 'Mine' : 'Dept'}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Search subject, class, room, faculty..."
        />

        {viewMode === 'daily' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingVertical: 2 }}
          >
            {DAYS.map((d) => {
              const active = selectedDay === d.key;
              return (
                <Pressable
                  key={d.key}
                  onPress={() => {
                    tapLight();
                    setSelectedDay(d.key);
                  }}
                  style={{
                    borderRadius: 999,
                    paddingHorizontal: 16,
                    paddingVertical: 8,
                    borderWidth: 1,
                    borderColor: active
                      ? isDark
                        ? '#2563eb'
                        : '#142b4a'
                      : isDark
                      ? '#1e2d48'
                      : '#e2e8f0',
                    backgroundColor: active
                      ? isDark
                        ? '#2563eb'
                        : '#142b4a'
                      : isDark
                      ? '#131e33'
                      : '#ffffff',
                  }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: active ? '700' : '600',
                      color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033',
                    }}
                  >
                    {d.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}

        {timetableQuery.error ? (
          <ErrorState
            message={extractApiError(timetableQuery.error)}
            onRetry={() => {
              timetableQuery.refetch();
            }}
          />
        ) : null}
      </View>
    ),
    [canViewDept, isDark, offlineMode, scope, search, selectedDay, setSelectedDay, timetableQuery.data?.syncedAt, timetableQuery.error, viewMode]
  );

  return (
    <View className="flex-1 bg-surface">
      {viewMode === 'weekly' ? (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
          refreshControl={
            <RefreshControl
              refreshing={timetableQuery.isRefetching}
              onRefresh={() => {
                timetableQuery.refetch();
              }}
            />
          }
        >
          {listHeader}
          {timetableQuery.isLoading && allSlots.length === 0 ? (
            <SkeletonList count={3} />
          ) : (
            <WeeklyGrid
              slots={searchedSlots}
              periodsPerDay={periodsPerDay}
              periodTimings={periodTimings}
              showFaculty={scope === 'department'}
              onSelectSlot={openSlot}
            />
          )}
        </ScrollView>
      ) : (
        <FlatList
          data={timetableQuery.isLoading && allSlots.length === 0 ? [] : dailySlots}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderSlot}
          ListHeaderComponent={listHeader}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ padding: 16, paddingBottom: 28 }}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews
          refreshControl={
            <RefreshControl
              refreshing={timetableQuery.isRefetching}
              onRefresh={() => {
                timetableQuery.refetch();
              }}
            />
          }
          ListEmptyComponent={
            timetableQuery.isLoading && allSlots.length === 0 ? (
              <SkeletonList count={4} />
            ) : (
              <EmptyState
                title="No classes found"
                description={
                  search
                    ? 'Try clearing your search filter.'
                    : 'No classes are scheduled for the selected day.'
                }
                actionLabel={search ? 'Clear Search' : undefined}
                onAction={search ? () => setSearch('') : undefined}
              />
            )
          }
        />
      )}

      <TimetableDetailSheet
        ref={detailSheetRef}
        slot={selectedSlot}
        canApprove={canViewDept && scope === 'department'}
        approveLabel={isExecutive ? 'Approve' : 'Approve (HOD)'}
        loadingAction={slotActionMutation.isPending}
        onApprove={(id) =>
          slotActionMutation.mutate({
            id,
            action: isExecutive ? 'approve-principal' : 'approve-hod',
          })
        }
        onReject={(id) => slotActionMutation.mutate({ id, action: 'reject' })}
        onClose={() => detailSheetRef.current?.dismiss()}
      />
    </View>
  );
}
