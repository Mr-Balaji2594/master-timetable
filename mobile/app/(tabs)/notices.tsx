import React, { useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  Text,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { Pencil, Pin, Plus, Trash2 } from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SheetInput } from '@/components/ui/sheet-input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useAppStore } from '@/store/useAppStore';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';

interface NoticeItem {
  id: number;
  title: string;
  body: string;
  category: string | null;
  priority: string | null;
  is_pinned: boolean;
  created_by_name: string | null;
  is_read: boolean;
}

const noticeSchema = z.object({
  title: z.string().trim().min(3, 'Enter a short title.'),
  body: z.string().trim().min(5, 'Enter the notice details.'),
  priority: z.enum(['normal', 'high', 'urgent']),
});

type NoticeForm = z.infer<typeof noticeSchema>;

export default function NoticesTab() {
  const { user } = useAuth();
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const qc = useQueryClient();
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingNotice, setEditingNotice] = useState<NoticeItem | null>(null);
  const [postError, setPostError] = useState<string | null>(null);
  const sheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['68%', '88%'], []);
  const [sheetOpen, setSheetOpen] = useState(false);
  useBackHandlerSheet(sheetOpen, () => sheetRef.current?.dismiss());

  const canPost = Boolean(
    user?.is_admin ||
      user?.role === 'principal' ||
      user?.role === 'vice_principal' ||
      user?.role === 'office_admin'
  );

  const noticesQuery = useQuery({
    queryKey: ['notices'],
    queryFn: async ({ signal }) => {
      const res = await api.get<{ data: NoticeItem[] }>('/notices', { signal });
      return res.data.data || [];
    },
  });

  const markReadMutation = useMutation({
    mutationFn: (id: number) => api.post(`/notices/${id}/read`),
    onMutate: async (id) => {
      qc.setQueryData<NoticeItem[]>(['notices'], (old) =>
        (old || []).map((n) => (n.id === id ? { ...n, is_read: true } : n))
      );
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['dashboard'] }),
  });

  const {
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<NoticeForm>({
    resolver: zodResolver(noticeSchema),
    defaultValues: { title: '', body: '', priority: 'normal' },
  });

  const createMutation = useMutation({
    mutationFn: (values: NoticeForm) =>
      editingNotice
        ? api.put(`/notices/${editingNotice.id}`, values)
        : api.post('/notices', values),
    onSuccess: () => {
      sheetRef.current?.dismiss();
      setEditingNotice(null);
      reset({ title: '', body: '', priority: 'normal' });
      setPostError(null);
      qc.invalidateQueries({ queryKey: ['notices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setPostError(extractApiError(err)),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => api.delete(`/notices/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['notices'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err) => setPostError(extractApiError(err)),
  });

  const items = noticesQuery.data || [];

  return (
    <View className="flex-1 bg-surface">
      <FlatList
        data={noticesQuery.isLoading ? [] : items}
        keyExtractor={(notice) => String(notice.id)}
        contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 32 }}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={noticesQuery.isRefetching}
            onRefresh={() => {
              noticesQuery.refetch();
            }}
          />
        }
        ListHeaderComponent={
          <View className="gap-2.5 pb-1">
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-bold text-ink">Circulars &amp; Notices</Text>
              {canPost ? (
                <Button
                  label="Post"
                  size="sm"
                  icon={<Plus size={15} color="#ffffff" />}
                  onPress={() => {
                    setEditingNotice(null);
                    reset({ title: '', body: '', priority: 'normal' });
                    setPostError(null);
                    sheetRef.current?.present();
                  }}
                />
              ) : null}
            </View>
            {noticesQuery.error ? (
              <View className="rounded-xl border border-red-200 bg-red-50 p-3">
                <Text className="text-xs text-red-600">{extractApiError(noticesQuery.error)}</Text>
              </View>
            ) : null}
            {noticesQuery.isLoading ? <SkeletonList count={4} /> : null}
          </View>
        }
        ListEmptyComponent={
          !noticesQuery.isLoading ? (
            <Card className="items-center py-6">
              <CardDescription>No active notices.</CardDescription>
            </Card>
          ) : undefined
        }
        renderItem={({ item: notice }) => {
          const expanded = expandedId === notice.id;
          return (
            <Pressable
              onPress={() => {
                const next = expanded ? null : notice.id;
                setExpandedId(next);
                if (next && !notice.is_read) {
                  markReadMutation.mutate(notice.id);
                }
              }}
            >
              <Card className={!notice.is_read ? 'border-l-4 border-l-brand gap-1' : 'gap-1'}>
                <View className="flex-row items-center justify-between gap-2">
                  <View className="flex-row items-center gap-1.5 flex-1">
                    {notice.is_pinned ? <Pin size={14} color="#4f46e5" /> : null}
                    <Text className="text-sm font-bold text-ink flex-1">{notice.title}</Text>
                  </View>
                  {notice.priority === 'urgent' || notice.priority === 'high' ? (
                    <Badge
                      label={notice.priority}
                      variant={notice.priority === 'urgent' ? 'danger' : 'warning'}
                    />
                  ) : !notice.is_read ? (
                    <View className="h-2 w-2 rounded-full bg-brand" />
                  ) : null}
                </View>
                <CardDescription className="capitalize">
                  {notice.category || 'general'}
                  {notice.created_by_name ? ` • ${notice.created_by_name}` : ''}
                </CardDescription>
                <Text className="text-sm leading-5 text-ink mt-1" numberOfLines={expanded ? undefined : 2}>
                  {notice.body}
                </Text>
                {expanded && canPost ? (
                  <View className="mt-2 flex-row justify-end gap-2">
                    <Button
                      label="Edit"
                      variant="secondary"
                      size="sm"
                      icon={<Pencil size={13} color="#2563eb" />}
                      onPress={() => {
                        setEditingNotice(notice);
                        reset({
                          title: notice.title,
                          body: notice.body,
                          priority:
                            notice.priority === 'urgent' || notice.priority === 'high'
                              ? notice.priority
                              : 'normal',
                        });
                        setPostError(null);
                        sheetRef.current?.present();
                      }}
                    />
                    <Button
                      label="Delete"
                      variant="destructive"
                      size="sm"
                      icon={<Trash2 size={13} color="#dc2626" />}
                      loading={deleteMutation.isPending}
                      onPress={() => deleteMutation.mutate(notice.id)}
                    />
                  </View>
                ) : null}
              </Card>
            </Pressable>
          );
        }}
      />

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
            {editingNotice ? 'Edit Notice' : 'Post Notice'}
          </Text>
          {postError ? (
            <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
              <Text className="text-xs text-red-600 dark:text-red-400">{postError}</Text>
            </View>
          ) : null}

          <Controller
            control={control}
            name="title"
            render={({ field: { onChange, value } }) => (
              <SheetInput
                label="Title"
                placeholder="e.g. Faculty Meeting"
                value={value}
                onChangeText={onChange}
                error={errors.title?.message}
              />
            )}
          />

          <Controller
            control={control}
            name="priority"
            render={({ field: { onChange, value } }) => (
              <View className="gap-1.5">
                <Text className="text-xs font-semibold text-ink">Priority</Text>
                <View className="flex-row gap-2">
                  {(['normal', 'high', 'urgent'] as const).map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => onChange(p)}
                      className={
                        value === p
                          ? 'flex-1 items-center rounded-xl bg-brand py-2.5'
                          : 'flex-1 items-center rounded-xl border border-border bg-surface py-2.5'
                      }
                    >
                      <Text
                        className={
                          value === p
                            ? 'text-xs font-bold text-white capitalize'
                            : 'text-xs font-semibold text-ink capitalize'
                        }
                      >
                        {p}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          />

          <Controller
            control={control}
            name="body"
            render={({ field: { onChange, value } }) => (
              <SheetInput
                label="Message"
                multiline
                placeholder="Notice details (high/urgent triggers push notifications)..."
                value={value}
                onChangeText={onChange}
                error={errors.body?.message}
              />
            )}
          />

          <Button
            label={editingNotice ? 'Save Changes' : 'Publish Notice'}
            size="lg"
            loading={createMutation.isPending}
            onPress={() => {
              handleSubmit((v) => createMutation.mutate(v))();
            }}
          />
        </BottomSheetScrollView>
      </BottomSheetModal>
    </View>
  );
}
