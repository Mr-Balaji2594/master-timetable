import React, { useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { SheetTextInput } from '@/components/ui/sheet-input';
import { Calendar, Plus } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { tapLight } from '@/lib/haptics';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SheetInput } from '@/components/ui/sheet-input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';

interface LeaveItem {
  id: number;
  employee_name: string | null;
  leave_date: string | null;
  due_date?: string | null;
  nature: string;
  days: number;
  reason: string;
  status: string;
}

interface LeaveResponse {
  balance: {
    casual: { limit: number; availed: number };
    medical: { limit: number; availed: number };
    onduty: { limit: number; availed: number };
    earned: { limit: number; availed: number };
  };
  items: LeaveItem[];
}

const applySchema = z.object({
  leave_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format.'),
  nature: z.enum(['casual', 'medical', 'onduty', 'earned']),
  days: z.string().min(1, 'Enter number of days.'),
  reason: z.string().trim().min(3, 'Please provide a brief reason.'),
});

type ApplyFormValues = z.infer<typeof applySchema>;

export default function LeaveTab() {
  const { user, settings } = useAuth();
  const leaveWindowEnabled = Boolean(settings?.leave_entry_window_enabled);
  const leaveWindowDays = Number(settings?.leave_entry_window_days) || 3;
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { leaveScope, setLeaveScope, themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const canApprove = Boolean(user?.is_management || user?.acts_as_hod);
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['68%', '88%'], []);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editingLeave, setEditingLeave] = useState<LeaveItem | null>(null);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  useBackHandlerSheet(sheetOpen, () => sheetRef.current?.dismiss());

  const leaveQuery = useQuery({
    queryKey: ['leaves', leaveScope, user?.id],
    queryFn: async ({ signal }) => {
      const res = await api.get<{ data: LeaveResponse }>(`/leaves?scope=${leaveScope}`, { signal });
      return res.data.data;
    },
    enabled: Boolean(user?.id),
  });

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ApplyFormValues>({
    resolver: zodResolver(applySchema),
    defaultValues: {
      leave_date: new Date().toISOString().slice(0, 10),
      due_date: new Date().toISOString().slice(0, 10),
      nature: 'casual',
      days: '1',
      reason: '',
    },
  });

  const selectedStartDate = watch('leave_date');
  const selectedEndDate = watch('due_date');

  const applyMutation = useMutation({
    mutationFn: async (values: ApplyFormValues) => {
      const payload = {
        leave_date: values.leave_date,
        due_date: values.due_date || values.leave_date,
        nature: values.nature,
        days: Number(values.days) || 1,
        reason: values.reason,
      };
      if (editingLeave) {
        await api.put(`/leaves/${editingLeave.id}`, payload);
      } else {
        await api.post('/leaves', payload);
      }
    },
    onSuccess: () => {
      const wasEdit = Boolean(editingLeave);
      sheetRef.current?.dismiss();
      setActionError(null);
      setEditingLeave(null);
      reset({
        leave_date: new Date().toISOString().slice(0, 10),
        due_date: new Date().toISOString().slice(0, 10),
        nature: 'casual',
        days: '1',
        reason: '',
      });
      qc.invalidateQueries({ queryKey: ['leaves'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      showToast(wasEdit ? 'Leave request updated!' : 'Leave request submitted!', 'success');
    },
    onError: (err) => {
      const msg = extractApiError(err);
      setActionError(msg);
      showToast(msg, 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await api.delete(`/leaves/${id}`);
    },
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: ['leaves'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      showToast('Leave request cancelled.', 'success');
    },
    onError: (err) => {
      const msg = extractApiError(err);
      setActionError(msg);
      showToast(msg, 'error');
    },
  });

  const openCreateLeave = () => {
    setEditingLeave(null);
    setActionError(null);
    reset({
      leave_date: new Date().toISOString().slice(0, 10),
      due_date: new Date().toISOString().slice(0, 10),
      nature: 'casual',
      days: '1',
      reason: '',
    });
    sheetRef.current?.present();
  };

  const openEditLeave = (item: LeaveItem) => {
    setEditingLeave(item);
    setActionError(null);
    const nature = (['casual', 'medical', 'onduty', 'earned'].includes(item.nature)
      ? item.nature
      : 'casual') as ApplyFormValues['nature'];
    reset({
      leave_date: item.leave_date || new Date().toISOString().slice(0, 10),
      due_date: item.due_date || item.leave_date || new Date().toISOString().slice(0, 10),
      nature,
      days: String(item.days || 1),
      reason: item.reason || '',
    });
    sheetRef.current?.present();
  };

  const approveMutation = useMutation({
    mutationFn: async ({ id, action }: { id: number; action: 'approve-hod' | 'approve-principal' | 'reject' }) => {
      await api.post(`/leaves/${id}/${action}`);
    },
    onSuccess: () => {
      setActionError(null);
      qc.invalidateQueries({ queryKey: ['leaves'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setActionError(extractApiError(err)),
  });

  const bal = leaveQuery.data?.balance;
  const items = leaveQuery.data?.items || [];

  return (
    <View className="flex-1 bg-surface">
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 10 }}
        refreshControl={
          <RefreshControl
            refreshing={leaveQuery.isRefetching}
            onRefresh={() => {
              leaveQuery.refetch();
            }}
          />
        }
      >
        <View className="flex-row items-center justify-between">
          <Text className="text-lg font-bold text-ink">Leave Management</Text>
          <Button
            label="Apply"
            size="sm"
            icon={<Plus size={15} color="#ffffff" />}
            onPress={openCreateLeave}
          />
        </View>

        {canApprove ? (
          <View className="flex-row rounded-2xl border border-border bg-card p-1">
            {(['my', 'approvals'] as const).map((s) => (
              <Pressable
                key={s}
                onPress={() => setLeaveScope(s)}
                className={
                  leaveScope === s
                    ? 'flex-1 items-center rounded-xl bg-brand py-2'
                    : 'flex-1 items-center rounded-xl py-2'
                }
              >
                <Text
                  className={
                    leaveScope === s
                      ? 'text-xs font-bold text-white'
                      : 'text-xs font-semibold text-muted'
                  }
                >
                  {s === 'my' ? 'My Leaves' : 'Approvals'}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {bal && leaveScope === 'my' ? (
          <View className="flex-row gap-2">
            {(
              [
                ['CL', `${bal.casual.availed}/${bal.casual.limit}`],
                ['ML', `${bal.medical.availed}/${bal.medical.limit}`],
                ['OD', `${bal.onduty.availed}/${bal.onduty.limit}`],
                ['EL', `${bal.earned.availed}/${bal.earned.limit}`],
              ] as const
            ).map(([label, val]) => (
              <Card key={label} className="flex-1 items-center py-3 px-2">
                <Text className="text-sm font-extrabold text-ink">{val}</Text>
                <Text className="text-[11px] font-semibold text-muted">{label}</Text>
              </Card>
            ))}
          </View>
        ) : null}

        {actionError || leaveQuery.error ? (
          <View className="rounded-xl border border-red-200 bg-red-50 p-3">
            <Text className="text-xs text-red-600">
              {actionError || extractApiError(leaveQuery.error)}
            </Text>
          </View>
        ) : null}

        {leaveQuery.isLoading ? <SkeletonList count={4} /> : null}

        {items.map((item) => (
          <Card key={item.id} className="gap-1.5">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-sm font-bold text-ink flex-1">
                {leaveScope === 'approvals' ? `${item.employee_name || 'Staff'} • ` : ''}
                {item.nature.toUpperCase()} ({item.days}d)
              </Text>
              <Badge
                label={item.status.replace('_', ' ')}
                variant={
                  item.status === 'approved'
                    ? 'success'
                    : item.status === 'rejected'
                    ? 'danger'
                    : 'warning'
                }
              />
            </View>
            <CardDescription>{item.leave_date}</CardDescription>
            <Text className="text-sm text-ink">{item.reason}</Text>

            {leaveScope === 'my' &&
            (item.status === 'pending_hod' || item.status === 'pending_principal') ? (
              <View className="flex-row gap-2 mt-2">
                <Button
                  label="Edit"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onPress={() => openEditLeave(item)}
                />
                <Button
                  label="Cancel"
                  variant="destructive"
                  size="sm"
                  className="flex-1"
                  loading={deleteMutation.isPending}
                  onPress={() => deleteMutation.mutate(item.id)}
                />
              </View>
            ) : null}

            {leaveScope === 'approvals' &&
            (item.status === 'pending_hod' || item.status === 'pending_principal') ? (
              <View className="flex-row gap-2 mt-2">
                <Button
                  label={
                    item.status === 'pending_hod' &&
                    user?.acts_as_hod &&
                    user?.role !== 'principal' &&
                    !user?.is_admin
                      ? 'Approve (HOD)'
                      : 'Approve'
                  }
                  variant="success"
                  size="sm"
                  className="flex-1"
                  loading={approveMutation.isPending}
                  onPress={() =>
                    approveMutation.mutate({
                      id: item.id,
                      action:
                        item.status === 'pending_hod' &&
                        user?.acts_as_hod &&
                        user?.role !== 'principal' &&
                        !user?.is_admin
                          ? 'approve-hod'
                          : 'approve-principal',
                    })
                  }
                />
                <Button
                  label="Reject"
                  variant="destructive"
                  size="sm"
                  className="flex-1"
                  loading={approveMutation.isPending}
                  onPress={() => approveMutation.mutate({ id: item.id, action: 'reject' })}
                />
              </View>
            ) : null}
          </Card>
        ))}

        {!leaveQuery.isLoading && items.length === 0 ? (
          <Card className="items-center py-6">
            <CardDescription>No leave requests found.</CardDescription>
          </Card>
        ) : null}
      </ScrollView>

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
          contentContainerStyle={{ padding: 20, paddingBottom: 140, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text className="text-lg font-bold text-ink">
            {editingLeave ? 'Edit Leave Request' : 'Apply for Leave'}
          </Text>

          {actionError ? (
            <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
              <Text className="text-xs font-medium text-red-600 dark:text-red-400">
                {actionError}
              </Text>
            </View>
          ) : null}

          {leaveWindowEnabled ? (
            <View className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/40 px-3 py-2">
              <Text className="text-[11px] font-medium text-blue-700 dark:text-blue-300">
                Leave entry window: submissions allowed within {leaveWindowDays} day(s) per web settings.
              </Text>
            </View>
          ) : null}

          <Controller
            control={control}
            name="leave_date"
            render={({ field: { onChange, value } }) => {
              const parsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
                ? new Date(`${value}T00:00:00`)
                : new Date();

              const formatIso = (d: Date) => {
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${y}-${m}-${day}`;
              };

              const handleDateChange = (event: DateTimePickerEvent, selected?: Date) => {
                if (Platform.OS === 'android') {
                  setShowDatePicker(false);
                }
                if (event.type === 'set' && selected) {
                  tapLight();
                  const nextIso = formatIso(selected);
                  onChange(nextIso);
                  if (!selectedEndDate || selectedEndDate < nextIso) {
                    setValue('due_date', nextIso, { shouldValidate: true });
                    setValue('days', '1');
                  } else {
                    const endObj = new Date(`${selectedEndDate}T00:00:00`);
                    const diffDays = Math.max(
                      1,
                      Math.round((endObj.getTime() - selected.getTime()) / 86_400_000) + 1
                    );
                    setValue('days', String(diffDays));
                  }
                }
              };

              if (Platform.OS === 'web') {
                return (
                  <Input
                    label="Leave Date"
                    value={value}
                    onChangeText={onChange}
                    placeholder="YYYY-MM-DD"
                    error={errors.leave_date?.message}
                  />
                );
              }

              return (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-ink">Leave Date</Text>
                  <Pressable
                    onPress={() => {
                      tapLight();
                      setShowDatePicker((prev) => !prev);
                    }}
                    className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5"
                  >
                    <View className="flex-row items-center gap-2.5">
                      <Calendar size={18} color="#2563eb" />
                      <Text className="text-sm font-semibold text-ink">
                        {parsed.toLocaleDateString(undefined, {
                          weekday: 'short',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text className="text-xs font-bold text-secondary">Change</Text>
                  </Pressable>
                  {showDatePicker ? (
                    <DateTimePicker
                      value={parsed}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      minimumDate={new Date()}
                      onChange={handleDateChange}
                    />
                  ) : null}
                  {errors.leave_date?.message ? (
                    <Text className="text-xs text-red-600">{errors.leave_date.message}</Text>
                  ) : null}
                </View>
              );
            }}
          />

          <Controller
            control={control}
            name="due_date"
            render={({ field: { onChange, value } }) => {
              const startParsed = /^\d{4}-\d{2}-\d{2}$/.test(selectedStartDate)
                ? new Date(`${selectedStartDate}T00:00:00`)
                : new Date();
              const endParsed = /^\d{4}-\d{2}-\d{2}$/.test(value)
                ? new Date(`${value}T00:00:00`)
                : startParsed;

              const formatIso = (d: Date) => {
                const y = d.getFullYear();
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const day = String(d.getDate()).padStart(2, '0');
                return `${y}-${m}-${day}`;
              };

              const handleEndChange = (event: DateTimePickerEvent, selected?: Date) => {
                if (Platform.OS === 'android') {
                  setShowEndDatePicker(false);
                }
                if (event.type === 'set' && selected) {
                  tapLight();
                  onChange(formatIso(selected));
                  const diffMs = selected.getTime() - startParsed.getTime();
                  const diffDays = Math.max(1, Math.round(diffMs / 86_400_000) + 1);
                  setValue('days', String(diffDays));
                }
              };

              if (Platform.OS === 'web') {
                return (
                  <Input
                    label="End Date"
                    value={value}
                    onChangeText={onChange}
                    placeholder="YYYY-MM-DD"
                    error={errors.due_date?.message}
                  />
                );
              }

              return (
                <View className="gap-1.5">
                  <Text className="text-xs font-semibold text-ink">End Date</Text>
                  <Pressable
                    onPress={() => {
                      tapLight();
                      setShowEndDatePicker((prev) => !prev);
                    }}
                    className="flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5"
                  >
                    <View className="flex-row items-center gap-2.5">
                      <Calendar size={18} color="#14b8a6" />
                      <Text className="text-sm font-semibold text-ink">
                        {endParsed.toLocaleDateString(undefined, {
                          weekday: 'short',
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </Text>
                    </View>
                    <Text className="text-xs font-bold text-secondary">Change</Text>
                  </Pressable>
                  {showEndDatePicker ? (
                    <DateTimePicker
                      value={endParsed}
                      mode="date"
                      display={Platform.OS === 'ios' ? 'inline' : 'default'}
                      minimumDate={startParsed}
                      onChange={handleEndChange}
                    />
                  ) : null}
                </View>
              );
            }}
          />

          <Controller
            control={control}
            name="nature"
            render={({ field: { onChange, value } }) => (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">Leave Type</Text>
                <View className="flex-row gap-2">
                  {(['casual', 'medical', 'onduty', 'earned'] as const).map((t) => (
                    <Pressable
                      key={t}
                      onPress={() => onChange(t)}
                      className={
                        value === t
                          ? 'flex-1 items-center rounded-xl bg-brand py-2.5'
                          : 'flex-1 items-center rounded-xl border border-border bg-surface py-2.5'
                      }
                    >
                      <Text
                        className={
                          value === t
                            ? 'text-xs font-bold text-white capitalize'
                            : 'text-xs font-semibold text-ink capitalize'
                        }
                      >
                        {t}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          />

          <Controller
            control={control}
            name="days"
            render={({ field: { onChange, value } }) => (
              <SheetInput
                label="Days"
                keyboardType="decimal-pad"
                value={value}
                onChangeText={onChange}
                error={errors.days?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="reason"
            render={({ field: { onChange, value } }) => (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">Reason</Text>
                <SheetTextInput
                  multiline
                  placeholder="Brief reason..."
                  placeholderTextColor="#94a3b8"
                  value={value}
                  onChangeText={onChange}
                  style={{
                    minHeight: 88,
                    textAlignVertical: 'top',
                    borderWidth: 1,
                    borderColor: errors.reason ? '#f87171' : isDark ? '#1e2d48' : '#e2e8f0',
                    borderRadius: 16,
                    paddingHorizontal: 16,
                    paddingVertical: 12,
                    fontSize: 14,
                    color: isDark ? '#f8fafc' : '#172033',
                    backgroundColor: isDark ? '#0b1220' : '#f5f7fb',
                  }}
                />
                {errors.reason?.message ? (
                  <Text className="text-xs text-red-600">{errors.reason.message}</Text>
                ) : null}
              </View>
            )}
          />

          <Button
            label="Submit Request"
            size="lg"
            loading={applyMutation.isPending}
            onPress={() => {
              setActionError(null);
              handleSubmit(
                (v) => applyMutation.mutate(v),
                (formErrs) => {
                  const first =
                    formErrs.leave_date?.message ||
                    formErrs.due_date?.message ||
                    formErrs.days?.message ||
                    formErrs.reason?.message ||
                    'Please check the form fields.';
                  setActionError(first);
                }
              )();
            }}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}
