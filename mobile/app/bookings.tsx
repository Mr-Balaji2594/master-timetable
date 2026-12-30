import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { tapLight } from '@/lib/haptics';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SheetInput } from '@/components/ui/sheet-input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';

type ResourceType = 'auditorium' | 'smart_room' | 'handheld_projector';

interface ResourceUnitOption {
  id: number;
  unit_number: string;
  resource_name: string;
  resource_type: string;
  status: string;
}

interface BookingItem {
  id: number;
  resource_unit_id: number;
  unit_number: string | null;
  resource_name: string | null;
  resource_type?: string | null;
  booking_start: string | null;
  booking_end: string | null;
}

interface BookingRequestItem {
  id: number;
  request_number: string;
  purpose: string;
  description: string | null;
  status: string;
  employee_name: string | null;
  is_owner: boolean;
  items: BookingItem[];
}

interface BookingsResponse {
  data: BookingRequestItem[];
  meta?: {
    resource_units?: ResourceUnitOption[];
    academic_days?: Record<string, number>;
  };
}

interface PeriodSlot {
  period: number;
  start: string;
  end: string;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

const TYPE_META: Record<string, { label: string; color: string }> = {
  auditorium: { label: 'Auditorium', color: '#7c3aed' },
  smart_room: { label: 'Smart Room', color: '#2563eb' },
  handheld_projector: { label: 'Handheld Projector', color: '#db2777' },
};

const STATUS_FILTERS = [
  { key: '', label: 'All' },
  { key: 'pending_approval', label: 'Pending' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'cancelled', label: 'Cancelled' },
  { key: 'completed', label: 'Completed' },
] as const;

function formatTime12(hhmm: string): string {
  const m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || '').trim());
  if (!m) return hhmm;
  const h = Number(m[1]);
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m[2]} ${suffix}`;
}

function formatDmy(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

function parseMins(hhmm: string): number {
  const [h, m] = String(hhmm || '09:00').split(':').map(Number);
  return (Number.isNaN(h) ? 9 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

function fmtMins(mins: number): string {
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

function buildPeriodSlots(settings: Record<string, unknown>): PeriodSlot[] {
  const raw = String(settings?.period_timings || '').trim();
  if (raw) {
    const parsed = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((part, idx) => {
        const [start, end] = part.split('-').map((t) => t.trim());
        return start && end ? { period: idx + 1, start, end } : null;
      })
      .filter((s): s is PeriodSlot => s !== null);
    if (parsed.length > 0) return parsed;
  }

  const startM = parseMins(String(settings?.period_start_time || '09:00'));
  const endM = parseMins(String(settings?.college_end_time || '14:00'));
  const len = Math.max(15, Number(settings?.period_duration_minutes) || 60);
  const out: PeriodSlot[] = [];
  let cur = startM;
  let p = 1;
  while (cur + len <= endM && p <= 10) {
    out.push({ period: p, start: fmtMins(cur), end: fmtMins(cur + len) });
    cur += len;
    p++;
  }
  return out.length > 0
    ? out
    : [
        { period: 1, start: '09:00', end: '10:00' },
        { period: 2, start: '10:00', end: '11:00' },
        { period: 3, start: '11:00', end: '12:00' },
        { period: 4, start: '12:00', end: '13:00' },
        { period: 5, start: '13:00', end: '14:00' },
      ];
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function BookingsScreen() {
  const router = useRouter();
  const { user, settings } = useAuth();
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const qc = useQueryClient();
  const { showToast } = useToast();
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['82%', '95%'], []);
  const [sheetOpen, setSheetOpen] = useState(false);
  useBackHandlerSheet(sheetOpen, () => sheetRef.current?.dismiss());

  const periodSlots = useMemo(() => buildPeriodSlots(settings || {}), [settings]);

  const [editing, setEditing] = useState<BookingRequestItem | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  // Form state matching web ResourceBooking/Index.jsx
  const [resourceType, setResourceType] = useState<ResourceType>('smart_room');
  const [unitIds, setUnitIds] = useState<number[]>([]);
  const [date, setDate] = useState(tomorrowIso());
  const [day, setDay] = useState<number>(1);
  const [period, setPeriod] = useState<number>(1);
  const [combinedPeriod, setCombinedPeriod] = useState(false);
  const [periodTo, setPeriodTo] = useState<number | null>(null);
  const [startTime, setStartTime] = useState(periodSlots[0]?.start || '09:00');
  const [endTime, setEndTime] = useState(periodSlots[0]?.end || '10:00');
  const [purpose, setPurpose] = useState('');
  const [description, setDescription] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['bookings-full', user?.id],
    queryFn: async ({ signal }) => {
      const res = await api.get<BookingsResponse>('/admin/bookings', { signal });
      return res.data;
    },
    enabled: Boolean(user?.id),
  });

  const requests = query.data?.data || [];
  const allUnits = query.data?.meta?.resource_units || [];
  const academicDays = query.data?.meta?.academic_days || {};

  const hasAcademicCalendar = Object.keys(academicDays).length > 0;
  const isWorkingDay = !date || !hasAcademicCalendar ? true : Boolean(academicDays[date]);

  const resourceTypeOptions = useMemo(() => {
    const seen = new Set<string>();
    for (const u of allUnits) {
      if (u.resource_type) seen.add(u.resource_type);
    }
    const keys = seen.size > 0 ? Array.from(seen) : ['auditorium', 'smart_room', 'handheld_projector'];
    return keys.map((k) => ({
      key: k as ResourceType,
      label: TYPE_META[k]?.label || k.replace(/_/g, ' '),
      color: TYPE_META[k]?.color || '#2563eb',
    }));
  }, [allUnits]);

  const filteredUnits = useMemo(
    () => allUnits.filter((u) => u.resource_type === resourceType),
    [allUnits, resourceType]
  );

  const filteredRequests = useMemo(() => {
    const q = search.trim().toLowerCase();
    return requests.filter((b) => {
      if (statusFilter && b.status !== statusFilter) return false;
      if (!q) return true;
      return (
        b.request_number.toLowerCase().includes(q) ||
        b.purpose.toLowerCase().includes(q) ||
        (b.employee_name || '').toLowerCase().includes(q) ||
        b.items.some((it) => `${it.resource_name} ${it.unit_number}`.toLowerCase().includes(q))
      );
    });
  }, [requests, statusFilter, search]);

  const applyPeriodTimes = (startP: number, endP: number | null) => {
    const s = periodSlots.find((x) => x.period === startP) || periodSlots[0];
    const e = endP ? periodSlots.find((x) => x.period === endP) || s : s;
    if (s) setStartTime(s.start);
    if (e) setEndTime(e.end);
  };

  const openCreate = () => {
    const tmr = tomorrowIso();
    const firstType = resourceTypeOptions[0]?.key || 'smart_room';
    setEditing(null);
    setFormError(null);
    setResourceType(firstType);
    setUnitIds([]);
    setDate(tmr);
    setDay(academicDays[tmr] || 1);
    setPeriod(1);
    setCombinedPeriod(false);
    setPeriodTo(null);
    applyPeriodTimes(1, null);
    setPurpose('');
    setDescription('');
    sheetRef.current?.present();
  };

  const openEdit = (b: BookingRequestItem) => {
    setEditing(b);
    setFormError(null);
    setPurpose(b.purpose || '');
    setDescription(b.description || '');
    sheetRef.current?.present();
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!purpose.trim()) throw new Error('Purpose is required.');

      if (editing) {
        await api.put(`/admin/bookings/${editing.id}`, {
          purpose: purpose.trim(),
          description: description.trim() || undefined,
        });
        return;
      }

      if (unitIds.length === 0) throw new Error('Select at least one resource unit.');
      if (!isWorkingDay) {
        throw new Error('Selected date is not a working day in the Academic Calendar.');
      }
      if (combinedPeriod && (!periodTo || periodTo <= period)) {
        throw new Error('End period must be after start period.');
      }

      await api.post('/admin/bookings', {
        resource_type: resourceType,
        resource_unit_ids: unitIds,
        date,
        day: String(day),
        period: String(period),
        period_to: combinedPeriod && periodTo ? String(periodTo) : undefined,
        start_time: startTime.trim(),
        end_time: endTime.trim(),
        purpose: purpose.trim(),
        description: description.trim() || undefined,
      });
    },
    onSuccess: () => {
      const wasEdit = Boolean(editing);
      sheetRef.current?.dismiss();
      setEditing(null);
      setFormError(null);
      qc.invalidateQueries({ queryKey: ['bookings-full'] });
      showToast(wasEdit ? 'Booking updated!' : 'Booking request submitted!', 'success');
    },
    onError: (err) => {
      const msg = err instanceof Error && !('response' in err) ? err.message : extractApiError(err);
      setFormError(msg);
      showToast(msg, 'error');
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'approved' | 'rejected' }) =>
      api.post(`/admin/bookings/${id}/status`, { status }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings-full'] });
      showToast('Booking status updated.', 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/bookings/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['bookings-full'] });
      showToast('Booking deleted.', 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (event.type === 'set' && selected) {
      tapLight();
      const iso = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`;
      setDate(iso);
      if (academicDays[iso]) {
        setDay(academicDays[iso]);
      }
    }
  };

  const toggleUnit = (id: number) => {
    tapLight();
    setUnitIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const canApprove = Boolean(user?.is_admin || user?.role === 'office_admin');

  return (
    <View className="flex-1 bg-surface">
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-border bg-card px-4 pt-12 pb-3">
        <Pressable onPress={() => router.back()} className="flex-row items-center gap-2 py-1">
          <ArrowLeft size={20} color={isDark ? '#f8fafc' : '#172033'} />
          <Text className="text-base font-bold text-ink">Resource Bookings</Text>
        </Pressable>
        <Button
          label="New Booking"
          size="sm"
          icon={<Plus size={15} color="#ffffff" />}
          onPress={openCreate}
        />
      </View>

      {/* Status Filter Pills */}
      <View className="border-b border-border bg-card">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 10, gap: 8, alignItems: 'center' }}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key || 'all'}
                onPress={() => setStatusFilter(f.key)}
                style={{
                  borderRadius: 999,
                  paddingHorizontal: 14,
                  paddingVertical: 7,
                  borderWidth: 1,
                  borderColor: active ? (isDark ? '#2563eb' : '#142b4a') : isDark ? '#1e2d48' : '#e2e8f0',
                  backgroundColor: active ? (isDark ? '#2563eb' : '#142b4a') : isDark ? '#0b1220' : '#f5f7fb',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: active ? '700' : '600', color: active ? '#ffffff' : isDark ? '#94a3b8' : '#64748b' }}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={query.isLoading ? [] : filteredRequests}
        keyExtractor={(b) => String(b.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 36 }}
        initialNumToRender={8}
        windowSize={5}
        removeClippedSubviews
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => { query.refetch(); }} />
        }
        ListHeaderComponent={
          <View className="gap-2.5 pb-1">
            <View className="flex-row items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5">
              <Search size={16} color={isDark ? '#94a3b8' : '#64748b'} />
              <Input
                value={search}
                onChangeText={setSearch}
                placeholder="Search request #, purpose, unit..."
                className="flex-1 border-0 p-0 bg-transparent"
              />
            </View>
            {query.isLoading ? <SkeletonList count={4} /> : null}
            {query.error ? (
              <View className="rounded-xl border border-red-200 bg-red-50 p-3">
                <Text className="text-xs text-red-600">{extractApiError(query.error)}</Text>
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          !query.isLoading ? (
            <Card className="items-center py-8 gap-1">
              <Text className="text-sm font-semibold text-ink">No booking requests found</Text>
              <CardDescription>Tap &ldquo;New Booking&rdquo; to request a resource.</CardDescription>
            </Card>
          ) : undefined
        }
        renderItem={({ item: b }) => {
          const canManage = (b.is_owner || user?.is_admin) && b.status === 'pending_approval';
          return (
            <Card className="gap-1.5">
              <View className="flex-row items-center justify-between gap-2">
                <CardTitle>{b.request_number}</CardTitle>
                <Badge
                  label={b.status.replace(/_/g, ' ')}
                  variant={
                    b.status === 'approved'
                      ? 'success'
                      : b.status === 'rejected'
                      ? 'danger'
                      : b.status === 'completed'
                      ? 'default'
                      : 'warning'
                  }
                />
              </View>
              <Text className="text-sm font-semibold text-ink">{b.purpose}</Text>
              {b.description ? <CardDescription>{b.description}</CardDescription> : null}
              {b.items?.length > 0 ? (
                <View className="flex-row flex-wrap gap-1.5 mt-1">
                  {b.items.map((it) => (
                    <Badge
                      key={it.id}
                      label={`${it.resource_name || 'Unit'} #${it.unit_number || it.resource_unit_id}`}
                      variant="secondary"
                    />
                  ))}
                </View>
              ) : null}
              <CardDescription>By: {b.employee_name || 'Staff'}</CardDescription>

              {(canManage || (b.status === 'pending_approval' && canApprove)) ? (
                <View className="flex-row gap-2 pt-2 border-t border-border">
                  {canManage ? (
                    <>
                      <Button
                        label="Edit"
                        variant="outline"
                        size="sm"
                        icon={<Pencil size={13} color={isDark ? '#f8fafc' : '#172033'} />}
                        className="flex-1"
                        onPress={() => openEdit(b)}
                      />
                      <Button
                        label="Delete"
                        variant="destructive"
                        size="sm"
                        icon={<Trash2 size={13} color="#ffffff" />}
                        className="flex-1"
                        onPress={() => deleteMutation.mutate(b.id)}
                      />
                    </>
                  ) : null}
                  {b.status === 'pending_approval' && canApprove ? (
                    <>
                      <Button
                        label="Approve"
                        variant="success"
                        size="sm"
                        icon={<Check size={13} color="#ffffff" />}
                        className="flex-1"
                        onPress={() => statusMutation.mutate({ id: b.id, status: 'approved' })}
                      />
                      <Button
                        label="Reject"
                        variant="destructive"
                        size="sm"
                        icon={<X size={13} color="#ffffff" />}
                        className="flex-1"
                        onPress={() => statusMutation.mutate({ id: b.id, status: 'rejected' })}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        }}
      />

      {/* Web-parity Create / Edit Bottom Sheet */}
      <BottomSheetModal
        ref={sheetRef}
        snapPoints={snapPoints}
        enablePanDownToClose
        onChange={(index) => setSheetOpen(index >= 0)}
        backgroundStyle={{ backgroundColor: isDark ? '#131e33' : '#ffffff' }}
        handleIndicatorStyle={{ backgroundColor: isDark ? '#475569' : '#cbd5e1' }}
        keyboardBehavior="extend"
        keyboardBlurBehavior="restore"
        android_keyboardInputMode="adjustResize"
        backdropComponent={(props) => (
          <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} />
        )}
      >
        <BottomSheetScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 150, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-lg font-bold text-ink">
            {editing ? 'Edit Booking Request' : 'New Resource Booking'}
          </Text>

          {formError ? (
            <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
              <Text className="text-xs font-medium text-red-600 dark:text-red-400">{formError}</Text>
            </View>
          ) : null}

          {!editing ? (
            <>
              {/* Resource Type */}
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">Resource Type *</Text>
                <View className="flex-row flex-wrap gap-2">
                  {resourceTypeOptions.map((rt) => {
                    const active = resourceType === rt.key;
                    return (
                      <Pressable
                        key={rt.key}
                        onPress={() => {
                          tapLight();
                          setResourceType(rt.key);
                          setUnitIds([]);
                        }}
                        style={{
                          borderRadius: 12,
                          paddingHorizontal: 14,
                          paddingVertical: 8,
                          borderWidth: 1,
                          borderColor: active ? rt.color : isDark ? '#1e2d48' : '#e2e8f0',
                          backgroundColor: active ? rt.color : isDark ? '#0b1220' : '#f5f7fb',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033' }}>
                          {rt.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Resource Units multi-select */}
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">
                  Resource Units * ({unitIds.length} selected)
                </Text>
                {filteredUnits.length === 0 ? (
                  <Text className="text-xs text-muted">
                    No active units available for {TYPE_META[resourceType]?.label || resourceType}.
                  </Text>
                ) : (
                  <View className="flex-row flex-wrap gap-2">
                    {filteredUnits.map((u) => {
                      const active = unitIds.includes(u.id);
                      return (
                        <Pressable
                          key={u.id}
                          onPress={() => toggleUnit(u.id)}
                          style={{
                            borderRadius: 12,
                            paddingHorizontal: 12,
                            paddingVertical: 8,
                            borderWidth: 1,
                            borderColor: active ? '#16a34a' : isDark ? '#1e2d48' : '#e2e8f0',
                            backgroundColor: active ? '#16a34a' : isDark ? '#0b1220' : '#f5f7fb',
                          }}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '600', color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033' }}>
                            {active ? '✓ ' : ''}
                            {u.resource_name} #{u.unit_number}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                )}
              </View>

              {/* Booking Date */}
              {Platform.OS === 'web' ? (
                <Input
                  label="Booking Date (YYYY-MM-DD) *"
                  value={date}
                  onChangeText={(v) => {
                    setDate(v);
                    if (academicDays[v]) setDay(academicDays[v]);
                  }}
                />
              ) : (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-ink">Booking Date *</Text>
                  <Pressable
                    onPress={() => setShowDatePicker((p) => !p)}
                    className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3"
                  >
                    <View className="flex-row items-center gap-2">
                      <Calendar size={17} color="#2563eb" />
                      <Text className="text-sm font-semibold text-ink">{formatDmy(date)}</Text>
                    </View>
                    <Text className="text-xs text-muted">
                      {academicDays[date] ? `Day ${ROMAN[academicDays[date] - 1] || academicDays[date]}` : 'Pick date'}
                    </Text>
                  </Pressable>
                  {showDatePicker ? (
                    <DateTimePicker
                      value={new Date(`${date}T00:00:00`)}
                      minimumDate={new Date(`${tomorrowIso()}T00:00:00`)}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                      onChange={handleDateChange}
                    />
                  ) : null}
                </View>
              )}

              {!isWorkingDay ? (
                <View className="flex-row items-center gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2">
                  <AlertTriangle size={15} color="#d97706" />
                  <Text className="flex-1 text-xs font-medium text-amber-800">
                    Selected date is not a working day in the Academic Calendar.
                  </Text>
                </View>
              ) : null}

              {/* Day Order (Roman I–VI) */}
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">Day Order *</Text>
                <View className="flex-row flex-wrap gap-2">
                  {[1, 2, 3, 4, 5, 6].map((d) => {
                    const active = day === d;
                    return (
                      <Pressable
                        key={d}
                        onPress={() => setDay(d)}
                        style={{
                          borderRadius: 10,
                          paddingHorizontal: 14,
                          paddingVertical: 7,
                          borderWidth: 1,
                          borderColor: active ? '#2563eb' : isDark ? '#1e2d48' : '#e2e8f0',
                          backgroundColor: active ? '#2563eb' : isDark ? '#0b1220' : '#f5f7fb',
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033' }}>
                          Day {ROMAN[d - 1]}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Period (with 12h timing labels) */}
              <View className="gap-1.5">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-semibold text-ink">Period *</Text>
                  <Pressable
                    onPress={() => {
                      const next = !combinedPeriod;
                      setCombinedPeriod(next);
                      if (!next) {
                        setPeriodTo(null);
                        applyPeriodTimes(period, null);
                      }
                    }}
                    className="rounded-full border border-blue-300 bg-blue-50 px-2.5 py-0.5"
                  >
                    <Text className="text-[11px] font-semibold text-blue-700">
                      {combinedPeriod ? 'Single Period' : '+ Combined Period'}
                    </Text>
                  </Pressable>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {periodSlots.map((slot) => {
                    const active = period === slot.period;
                    return (
                      <Pressable
                        key={slot.period}
                        onPress={() => {
                          setPeriod(slot.period);
                          const nextTo = combinedPeriod && periodTo && periodTo > slot.period ? periodTo : null;
                          setPeriodTo(nextTo);
                          applyPeriodTimes(slot.period, nextTo);
                        }}
                        style={{
                          borderRadius: 10,
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          borderWidth: 1,
                          borderColor: active ? '#2563eb' : isDark ? '#1e2d48' : '#e2e8f0',
                          backgroundColor: active ? '#2563eb' : isDark ? '#0b1220' : '#f5f7fb',
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033' }}>
                          {ROMAN[slot.period - 1] || slot.period}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <Text className="text-[11px] text-muted">
                  Time: {formatTime12(startTime)} – {formatTime12(endTime)}
                </Text>
              </View>

              {combinedPeriod ? (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-ink">End Period *</Text>
                  <View className="flex-row flex-wrap gap-2">
                    {periodSlots
                      .filter((s) => s.period > period)
                      .map((s) => {
                        const active = periodTo === s.period;
                        return (
                          <Pressable
                            key={s.period}
                            onPress={() => {
                              setPeriodTo(s.period);
                              applyPeriodTimes(period, s.period);
                            }}
                            style={{
                              borderRadius: 10,
                              paddingHorizontal: 12,
                              paddingVertical: 7,
                              borderWidth: 1,
                              borderColor: active ? '#2563eb' : isDark ? '#1e2d48' : '#e2e8f0',
                              backgroundColor: active ? '#2563eb' : isDark ? '#0b1220' : '#f5f7fb',
                            }}
                          >
                            <Text style={{ fontSize: 11, fontWeight: '700', color: active ? '#ffffff' : isDark ? '#f8fafc' : '#172033' }}>
                              To {ROMAN[s.period - 1] || s.period}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}

          <SheetInput label="Purpose *" value={purpose} onChangeText={setPurpose} placeholder="e.g. Guest Lecture / Seminar" />
          <SheetInput label="Description" value={description} onChangeText={setDescription} placeholder="Additional details..." multiline />

          <Button
            label={editing ? 'Save Changes' : 'Submit Booking Request'}
            size="lg"
            loading={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}
