import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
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
import { ArrowLeft, Calendar, Check, ChevronDown, Pencil, Plus, Search, Trash2, X } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { tapLight } from '@/lib/haptics';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SheetInput } from '@/components/ui/sheet-input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAppStore } from '@/store/useAppStore';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';

interface LessonPlanItem {
  id: number;
  employee_id: number;
  class_id: number | null;
  subject_id: number | null;
  day: number | null;
  plan_date: string | null;
  period: number | null;
  period_to: number | null;
  topic: string;
  description: string | null;
  unit: string | null;
  co_code: string | null;
  bloom_level: string | null;
  resource_url: string | null;
  status: string;
  employee_name: string | null;
  class_name: string | null;
  subject_name: string | null;
  subject_code: string | null;
  is_owner: boolean;
}

interface RefOption {
  id: number;
  name: string;
  code?: string;
}

interface TimetableRef {
  day: number;
  period: number;
  class_id: number | null;
  subject_id: number | null;
}

interface LessonPlanResponse {
  data: LessonPlanItem[];
  meta?: {
    my_classes?: RefOption[];
    my_subjects?: RefOption[];
    my_timetable?: TimetableRef[];
    academic_days?: Record<string, number>;
  };
}

const BLOOM_LEVELS = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6'] as const;
const STATUS_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'pending_hod', label: 'Pending HOD' },
  { key: 'pending_principal', label: 'Pending Principal' },
  { key: 'approved', label: 'Approved' },
  { key: 'rejected', label: 'Rejected' },
] as const;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function LessonPlansScreen() {
  const router = useRouter();
  const { user, settings } = useAuth();
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const qc = useQueryClient();
  const { showToast } = useToast();
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['78%', '92%'], []);
  const [sheetOpen, setSheetOpen] = useState(false);
  useBackHandlerSheet(sheetOpen, () => sheetRef.current?.dismiss());

  const fieldEnabled = (key: string) => settings?.[key] !== false;
  const maxPeriods = Math.max(1, Math.min(12, Number(settings?.periods_per_day) || 6));
  const periodList = useMemo(() => Array.from({ length: maxPeriods }, (_, i) => i + 1), [maxPeriods]);
  const entryWindowEnabled = Boolean(settings?.lesson_plan_entry_window_enabled);
  const entryWindowDays = Number(settings?.lesson_plan_entry_window_days) || 3;
  const activeSemester = String(settings?.academic_semester || '');

  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [editing, setEditing] = useState<LessonPlanItem | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [pickerType, setPickerType] = useState<'class' | 'subject' | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Form fields
  const [planDate, setPlanDate] = useState<string>(todayIso());
  const [period, setPeriod] = useState<number>(1);
  const [periodTo, setPeriodTo] = useState<number | null>(null);
  const [classId, setClassId] = useState<number | null>(null);
  const [subjectId, setSubjectId] = useState<number | null>(null);
  const [unit, setUnit] = useState('');
  const [coCode, setCoCode] = useState('');
  const [bloomLevel, setBloomLevel] = useState<string>('');
  const [topic, setTopic] = useState('');
  const [description, setDescription] = useState('');
  const [resourceUrl, setResourceUrl] = useState('');

  const query = useQuery({
    queryKey: ['lesson-plans-full', user?.id],
    queryFn: async ({ signal }) => {
      const res = await api.get<LessonPlanResponse>('/admin/lesson-plans', { signal });
      return res.data;
    },
    enabled: Boolean(user?.id),
  });

  const items = query.data?.data || [];
  const myClasses = query.data?.meta?.my_classes || [];
  const mySubjects = query.data?.meta?.my_subjects || [];
  const myTimetable = query.data?.meta?.my_timetable || [];
  const academicDays = query.data?.meta?.academic_days || {};

  const selectedClass = useMemo(() => {
    if (classId == null) return null;
    const found = myClasses.find((c) => Number(c.id) === Number(classId));
    if (found) return found;
    if (editing && Number(editing.class_id) === Number(classId) && editing.class_name) {
      return { id: Number(editing.class_id), name: editing.class_name };
    }
    return null;
  }, [myClasses, classId, editing]);

  const selectedSubject = useMemo(() => {
    if (subjectId == null) return null;
    const found = mySubjects.find((s) => Number(s.id) === Number(subjectId));
    if (found) return found;
    if (editing && Number(editing.subject_id) === Number(subjectId) && editing.subject_name) {
      return {
        id: Number(editing.subject_id),
        name: editing.subject_name,
        code: editing.subject_code || undefined,
      };
    }
    return null;
  }, [mySubjects, subjectId, editing]);

  const scopedSubjects = useMemo(() => {
    const isPrivileged = Boolean(
      user?.is_admin || user?.role === 'principal' || user?.role === 'vice_principal'
    );
    if (!classId || isPrivileged) return mySubjects;
    const matchedIds = new Set(
      myTimetable
        .filter((s) => s.class_id === classId && s.subject_id)
        .map((s) => s.subject_id as number)
    );
    if (matchedIds.size === 0) return mySubjects;
    const narrowed = mySubjects.filter((s) => matchedIds.has(s.id));
    return narrowed.length > 0 ? narrowed : mySubjects;
  }, [classId, mySubjects, myTimetable, user?.is_admin, user?.role]);

  const pickerItems = useMemo(() => {
    const source = pickerType === 'class' ? myClasses : scopedSubjects;
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (it) =>
        it.name.toLowerCase().includes(q) ||
        (it.code || '').toLowerCase().includes(q)
    );
  }, [pickerType, myClasses, scopedSubjects, pickerSearch]);

  const filteredItems = useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((it) => (it.status || 'pending_hod') === statusFilter);
  }, [items, statusFilter]);

  const tryAutoFillFromTimetable = (isoDate: string, nextPeriod: number) => {
    const dayOrder = academicDays[isoDate];
    if (!dayOrder) return;
    const match = myTimetable.find((s) => s.day === dayOrder && s.period === nextPeriod);
    if (match) {
      if (match.class_id) setClassId(match.class_id);
      if (match.subject_id) setSubjectId(match.subject_id);
    }
  };

  const openCreate = () => {
    const d = todayIso();
    setEditing(null);
    setFormError(null);
    setPlanDate(d);
    setPeriod(1);
    setPeriodTo(null);
    setClassId(myClasses[0]?.id ?? null);
    setSubjectId(mySubjects[0]?.id ?? null);
    setUnit('');
    setCoCode('');
    setBloomLevel('');
    setTopic('');
    setDescription('');
    setResourceUrl('');
    tryAutoFillFromTimetable(d, 1);
    sheetRef.current?.present();
  };

  const openEdit = (lp: LessonPlanItem) => {
    setEditing(lp);
    setFormError(null);
    setPlanDate(lp.plan_date || todayIso());
    setPeriod(lp.period || 1);
    setPeriodTo(lp.period_to || null);
    setClassId(lp.class_id);
    setSubjectId(lp.subject_id);
    setUnit(lp.unit || '');
    setCoCode(lp.co_code || '');
    setBloomLevel(lp.bloom_level || '');
    setTopic(lp.topic || '');
    setDescription(lp.description || '');
    setResourceUrl(lp.resource_url || '');
    sheetRef.current?.present();
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!classId) throw new Error('Please select a class.');
      if (!subjectId) throw new Error('Please select a subject.');
      if (!topic.trim()) throw new Error('Topic is required.');
      if (periodTo && periodTo <= period) throw new Error('End period must be after start period.');

      const payload = {
        class_id: classId,
        subject_id: subjectId,
        plan_date: planDate,
        day: academicDays[planDate] ?? undefined,
        period,
        period_to: periodTo || undefined,
        topic: topic.trim(),
        unit: unit.trim() || undefined,
        co_code: coCode.trim() || undefined,
        bloom_level: bloomLevel || undefined,
        resource_url: resourceUrl.trim() || undefined,
        description: description.trim() || undefined,
      };

      if (editing) {
        await api.put(`/admin/lesson-plans/${editing.id}`, payload);
      } else {
        await api.post('/admin/lesson-plans', payload);
      }
    },
    onSuccess: () => {
      const wasEdit = Boolean(editing);
      sheetRef.current?.dismiss();
      setEditing(null);
      setFormError(null);
      qc.invalidateQueries({ queryKey: ['lesson-plans-full'] });
      qc.invalidateQueries({ queryKey: ['module', 'lesson_plans'] });
      showToast(wasEdit ? 'Lesson plan updated!' : 'Lesson plan submitted!', 'success');
    },
    onError: (err) => {
      const msg = err instanceof Error && !('response' in err) ? err.message : extractApiError(err);
      setFormError(msg);
      showToast(msg, 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/admin/lesson-plans/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lesson-plans-full'] });
      qc.invalidateQueries({ queryKey: ['module', 'lesson_plans'] });
      showToast('Lesson plan deleted.', 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: number) => api.post(`/admin/lesson-plans/${id}/approve`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lesson-plans-full'] });
      showToast('Lesson plan approved.', 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: number) => api.post(`/admin/lesson-plans/${id}/reject`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['lesson-plans-full'] });
      showToast('Lesson plan rejected.', 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const canApprove = Boolean(user?.is_management || user?.acts_as_hod);

  const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (event.type === 'set' && selected) {
      tapLight();
      const iso = `${selected.getFullYear()}-${String(selected.getMonth() + 1).padStart(2, '0')}-${String(selected.getDate()).padStart(2, '0')}`;
      setPlanDate(iso);
      tryAutoFillFromTimetable(iso, period);
    }
  };

  return (
    <View className="flex-1 bg-surface">
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-border bg-card px-4 pt-12 pb-3">
        <Pressable onPress={() => router.back()} className="flex-row items-center gap-2 py-1">
          <ArrowLeft size={20} color={isDark ? '#f8fafc' : '#172033'} />
          <View>
            <Text className="text-base font-bold text-ink">Lesson Plans</Text>
            {activeSemester ? (
              <Text className="text-[11px] text-muted">{activeSemester} Semester</Text>
            ) : null}
          </View>
        </Pressable>
        <Button
          label="New Plan"
          size="sm"
          icon={<Plus size={15} color="#ffffff" />}
          onPress={openCreate}
        />
      </View>

      {/* Status filter pills */}
      <View className="border-b border-border bg-card">
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 0 }}
          contentContainerStyle={{
            paddingHorizontal: 14,
            paddingVertical: 10,
            gap: 8,
            alignItems: 'center',
          }}
        >
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => setStatusFilter(f.key)}
                style={
                  active
                    ? { backgroundColor: isDark ? '#2563eb' : '#142b4a' }
                    : undefined
                }
                className={
                  active
                    ? 'rounded-full px-4 py-2'
                    : 'rounded-full border border-border bg-surface px-4 py-2'
                }
              >
                <Text
                  className={
                    active
                      ? 'text-xs font-bold text-white'
                      : 'text-xs font-semibold text-muted'
                  }
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Virtualized List */}
      <FlatList
        data={query.isLoading ? [] : filteredItems}
        keyExtractor={(lp) => String(lp.id)}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        refreshControl={
          <RefreshControl refreshing={query.isRefetching} onRefresh={() => { query.refetch(); }} />
        }
        ListHeaderComponent={
          <>
            {query.isLoading ? <SkeletonList count={4} /> : null}
            {query.error ? (
              <View className="rounded-xl border border-red-200 bg-red-50 p-3 mb-2">
                <Text className="text-xs text-red-600">{extractApiError(query.error)}</Text>
              </View>
            ) : null}
          </>
        }
        ListEmptyComponent={
          !query.isLoading ? (
            <Card className="items-center py-8 gap-2">
              <Text className="text-sm font-semibold text-ink">No lesson plans found</Text>
              <CardDescription>Tap &ldquo;New Plan&rdquo; above to add one.</CardDescription>
            </Card>
          ) : undefined
        }
        renderItem={({ item: lp }) => {
          const periodLabel = lp.period_to ? `P${lp.period}–P${lp.period_to}` : `P${lp.period || '-'}`;
          const canEditDelete = (lp.is_owner || user?.is_admin) && lp.status !== 'approved';
          const canActApproval =
            canApprove &&
            (!lp.is_owner || user?.is_admin) &&
            (lp.status === 'pending_hod' || lp.status === 'pending_principal');

          return (
            <Card className="gap-2">
              <View className="flex-row items-start justify-between gap-2">
                <Text className="text-sm font-bold text-ink flex-1">{lp.topic}</Text>
                <Badge
                  label={(lp.status || 'pending_hod').replace(/_/g, ' ')}
                  variant={
                    lp.status === 'approved'
                      ? 'success'
                      : lp.status === 'rejected'
                      ? 'danger'
                      : 'warning'
                  }
                />
              </View>

              <CardDescription>
                {lp.plan_date} • {periodLabel} • {lp.class_name || 'Class'}
                {'\n'}
                {lp.subject_code ? `${lp.subject_code} — ` : ''}
                {lp.subject_name || 'Subject'}
                {!lp.is_owner && lp.employee_name ? `\nFaculty: ${lp.employee_name}` : ''}
              </CardDescription>

              <View className="flex-row flex-wrap gap-1.5">
                {lp.unit ? <Badge label={`Unit: ${lp.unit}`} variant="secondary" /> : null}
                {lp.co_code ? <Badge label={lp.co_code} variant="secondary" /> : null}
                {lp.bloom_level ? <Badge label={lp.bloom_level} variant="default" /> : null}
              </View>

              {lp.description ? (
                <Text className="text-xs text-ink leading-5">{lp.description}</Text>
              ) : null}

              {(canEditDelete || canActApproval) ? (
                <View className="flex-row gap-2 pt-2 border-t border-border">
                  {canEditDelete ? (
                    <>
                      <Button
                        label="Edit"
                        variant="outline"
                        size="sm"
                        icon={<Pencil size={13} color={isDark ? '#f8fafc' : '#172033'} />}
                        className="flex-1"
                        onPress={() => openEdit(lp)}
                      />
                      <Button
                        label="Delete"
                        variant="destructive"
                        size="sm"
                        icon={<Trash2 size={13} color="#ffffff" />}
                        className="flex-1"
                        loading={deleteMutation.isPending}
                        onPress={() => deleteMutation.mutate(lp.id)}
                      />
                    </>
                  ) : null}
                  {canActApproval ? (
                    <>
                      <Button
                        label="Approve"
                        variant="success"
                        size="sm"
                        icon={<Check size={13} color="#ffffff" />}
                        className="flex-1"
                        loading={approveMutation.isPending}
                        onPress={() => approveMutation.mutate(lp.id)}
                      />
                      <Button
                        label="Reject"
                        variant="destructive"
                        size="sm"
                        icon={<X size={13} color="#ffffff" />}
                        className="flex-1"
                        loading={rejectMutation.isPending}
                        onPress={() => rejectMutation.mutate(lp.id)}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}
            </Card>
          );
        }}
      />

      {/* Create / Edit Bottom Sheet */}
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
            {editing ? 'Edit Lesson Plan' : 'New Lesson Plan'}
          </Text>

          {formError ? (
            <View className="rounded-xl border border-red-200 bg-red-50 p-3">
              <Text className="text-xs font-medium text-red-600">{formError}</Text>
            </View>
          ) : null}

          {/* Plan Date */}
          {Platform.OS === 'web' ? (
            <Input
              label="Plan Date"
              value={planDate}
              onChangeText={(v) => {
                setPlanDate(v);
                if (/^\d{4}-\d{2}-\d{2}$/.test(v)) tryAutoFillFromTimetable(v, period);
              }}
              placeholder="YYYY-MM-DD"
            />
          ) : (
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-ink">Plan Date</Text>
              <Pressable
                onPress={() => setShowDatePicker((p) => !p)}
                className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3"
              >
                <View className="flex-row items-center gap-2">
                  <Calendar size={17} color="#2563eb" />
                  <Text className="text-sm font-semibold text-ink">{planDate}</Text>
                </View>
                <Text className="text-xs text-muted">
                  {academicDays[planDate] ? `Day Order ${academicDays[planDate]}` : 'Tap to pick'}
                </Text>
              </Pressable>
              {showDatePicker ? (
                <DateTimePicker
                  value={new Date(`${planDate}T00:00:00`)}
                  mode="date"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={handleDateChange}
                />
              ) : null}
            </View>
          )}

          {entryWindowEnabled ? (
            <View className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2">
              <Text className="text-[11px] font-medium text-blue-700">
                Entry window: plans can be submitted for the last {entryWindowDays} day(s) per web settings.
              </Text>
            </View>
          ) : null}

          {/* Period */}
          <View className="gap-1.5">
            <Text className="text-xs font-semibold text-ink">Period</Text>
            <View className="flex-row flex-wrap gap-2">
              {periodList.map((p) => (
                <Pressable
                  key={p}
                  onPress={() => {
                    tapLight();
                    setPeriod(p);
                    if (periodTo && periodTo <= p) setPeriodTo(null);
                    tryAutoFillFromTimetable(planDate, p);
                  }}
                  className={
                    period === p
                      ? 'rounded-xl bg-brand px-4 py-2'
                      : 'rounded-xl border border-border bg-surface px-4 py-2'
                  }
                >
                  <Text className={period === p ? 'text-xs font-bold text-white' : 'text-xs font-semibold text-ink'}>
                    P{p}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>

          {/* Optional Combine End Period */}
          <View className="gap-1.5">
            <Text className="text-xs font-semibold text-ink">End Period (optional, for lab/combined)</Text>
            <View className="flex-row flex-wrap gap-2">
              <Pressable
                onPress={() => setPeriodTo(null)}
                className={
                  periodTo === null
                    ? 'rounded-xl bg-slate-700 px-3 py-1.5'
                    : 'rounded-xl border border-border bg-surface px-3 py-1.5'
                }
              >
                <Text className={periodTo === null ? 'text-xs font-bold text-white' : 'text-xs text-muted'}>
                  Single
                </Text>
              </Pressable>
              {periodList
                .filter((p) => p > period)
                .map((p) => (
                  <Pressable
                    key={p}
                    onPress={() => setPeriodTo(p)}
                    className={
                      periodTo === p
                        ? 'rounded-xl bg-brand px-3 py-1.5'
                        : 'rounded-xl border border-border bg-surface px-3 py-1.5'
                    }
                  >
                    <Text className={periodTo === p ? 'text-xs font-bold text-white' : 'text-xs font-semibold text-ink'}>
                      To P{p}
                    </Text>
                  </Pressable>
                ))}
            </View>
          </View>

          {/* Class Dropdown Selector */}
          <View className="gap-1.5">
            <Text className="text-xs font-semibold text-ink">Class *</Text>
            <Pressable
              onPress={() => {
                setPickerSearch('');
                setPickerType('class');
              }}
              className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5"
            >
              <Text
                className={selectedClass ? 'text-sm font-semibold text-ink flex-1' : 'text-sm text-muted flex-1'}
                numberOfLines={1}
              >
                {selectedClass ? selectedClass.name : 'Tap to select class'}
              </Text>
              <ChevronDown size={18} color="#64748b" />
            </Pressable>
          </View>

          {/* Subject Dropdown Selector */}
          <View className="gap-1.5">
            <Text className="text-xs font-semibold text-ink">Subject *</Text>
            <Pressable
              onPress={() => {
                setPickerSearch('');
                setPickerType('subject');
              }}
              className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5"
            >
              <Text
                className={selectedSubject ? 'text-sm font-semibold text-ink flex-1' : 'text-sm text-muted flex-1'}
                numberOfLines={1}
              >
                {selectedSubject
                  ? `${selectedSubject.code ? `${selectedSubject.code} • ` : ''}${selectedSubject.name}`
                  : 'Tap to select subject'}
              </Text>
              <ChevronDown size={18} color="#64748b" />
            </Pressable>
          </View>

          <SheetInput label="Topic *" value={topic} onChangeText={setTopic} placeholder="e.g. Introduction to Normalization" />

          {(fieldEnabled('field_lp_unit_enabled') || fieldEnabled('field_lp_co_code_enabled')) ? (
            <View className="flex-row gap-2">
              {fieldEnabled('field_lp_unit_enabled') ? (
                <View className="flex-1">
                  <SheetInput label="Unit" value={unit} onChangeText={setUnit} placeholder="Unit 1" />
                </View>
              ) : null}
              {fieldEnabled('field_lp_co_code_enabled') ? (
                <View className="flex-1">
                  <SheetInput label="CO Code" value={coCode} onChangeText={setCoCode} placeholder="CO1" />
                </View>
              ) : null}
            </View>
          ) : null}

          {fieldEnabled('field_lp_bloom_level_enabled') ? (
            <View className="gap-1.5">
              <Text className="text-xs font-semibold text-ink">Bloom Level (optional)</Text>
              <View className="flex-row flex-wrap gap-2">
                {BLOOM_LEVELS.map((lvl) => {
                  const active = bloomLevel === lvl;
                  return (
                    <Pressable
                      key={lvl}
                      onPress={() => setBloomLevel(active ? '' : lvl)}
                      className={
                        active
                          ? 'rounded-xl bg-brand px-3.5 py-1.5'
                          : 'rounded-xl border border-border bg-surface px-3.5 py-1.5'
                      }
                    >
                      <Text className={active ? 'text-xs font-bold text-white' : 'text-xs font-semibold text-ink'}>
                        {lvl}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}

          {fieldEnabled('field_lp_description_enabled') ? (
            <SheetInput
              label="Description / Teaching Notes"
              value={description}
              onChangeText={setDescription}
              placeholder="Brief delivery notes..."
              multiline
            />
          ) : null}

          {fieldEnabled('field_lp_resource_url_enabled') ? (
            <SheetInput
              label="Resource URL (optional)"
              value={resourceUrl}
              onChangeText={setResourceUrl}
              placeholder="https://..."
              autoCapitalize="none"
            />
          ) : null}

          <Button
            label={editing ? 'Save Changes' : 'Submit Lesson Plan'}
            size="lg"
            loading={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>

      {/* Searchable Class / Subject Picker Modal */}
      <Modal
        visible={pickerType !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setPickerType(null)}
      >
        <View className="flex-1 justify-end bg-black/55">
          <View
            style={{ backgroundColor: isDark ? '#131e33' : '#ffffff' }}
            className="max-h-[75%] rounded-t-3xl p-5 gap-3"
          >
            <View className="flex-row items-center justify-between">
              <Text style={{ color: isDark ? '#f8fafc' : '#172033' }} className="text-base font-bold">
                {pickerType === 'class' ? 'Select Class' : 'Select Subject'}
              </Text>
              <Pressable onPress={() => setPickerType(null)} className="p-1">
                <X size={20} color={isDark ? '#94a3b8' : '#64748b'} />
              </Pressable>
            </View>

            <View
              style={{
                backgroundColor: isDark ? '#0b1220' : '#f5f7fb',
                borderColor: isDark ? '#1e2d48' : '#e2e8f0',
              }}
              className="flex-row items-center gap-2 rounded-2xl border px-3.5 py-2.5"
            >
              <Search size={16} color={isDark ? '#94a3b8' : '#64748b'} />
              <TextInput
                style={{ flex: 1, fontSize: 14, color: isDark ? '#f8fafc' : '#172033', padding: 0 }}
                placeholder={pickerType === 'class' ? 'Search class...' : 'Search subject name or code...'}
                placeholderTextColor="#94a3b8"
                value={pickerSearch}
                onChangeText={setPickerSearch}
                autoCorrect={false}
              />
            </View>

            <FlatList
              data={pickerItems}
              keyExtractor={(item) => String(item.id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 24, gap: 6 }}
              ListEmptyComponent={
                <Text className="py-8 text-center text-sm text-muted">
                  No matching {pickerType === 'class' ? 'classes' : 'subjects'} found.
                </Text>
              }
              renderItem={({ item }) => {
                const selected = pickerType === 'class' ? classId === item.id : subjectId === item.id;
                return (
                  <Pressable
                    onPress={() => {
                      tapLight();
                      if (pickerType === 'class') {
                        setClassId(item.id);
                      } else {
                        setSubjectId(item.id);
                      }
                      setPickerType(null);
                    }}
                    className={
                      selected
                        ? 'flex-row items-center justify-between rounded-2xl border border-blue-400 bg-blue-50 px-4 py-3'
                        : 'flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3'
                    }
                  >
                    <View className="flex-1 pr-2">
                      <Text className={selected ? 'text-sm font-bold text-blue-700' : 'text-sm font-medium text-ink'}>
                        {item.name}
                      </Text>
                      {item.code ? (
                        <Text className="text-xs text-muted mt-0.5">{item.code}</Text>
                      ) : null}
                    </View>
                    {selected ? <Check size={17} color="#2563eb" /> : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}
