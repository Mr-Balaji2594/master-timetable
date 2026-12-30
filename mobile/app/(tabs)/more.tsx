import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  Activity,
  ArrowLeft,
  BookOpen,
  Building2,
  CalendarCheck,
  Clock,
  FileText,
  Fingerprint,
  GraduationCap,
  HelpCircle,
  KeyRound,
  LogOut,
  Moon,
  Plus,
  QrCode,
  Search,
  ShieldAlert,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react-native';
import { useAuth } from '@/context/AuthContext';
import { api, extractApiError } from '@/lib/api';
import {
  authenticateWithBiometrics,
  getBiometricEnabled,
  isBiometricSupported,
  setBiometricEnabled,
} from '@/lib/biometrics';
import { useAppStore } from '@/store/useAppStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { ConfirmationDialog } from '@/components/ui/confirm-dialog';
import { Input } from '@/components/ui/input';
import { SheetInput } from '@/components/ui/sheet-input';
import { SkeletonList } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useBackHandlerSheet } from '@/hooks/useBackHandlerSheet';
import { AdminCrudSheet } from '@/components/AdminCrudSheet';
import { ADMIN_CRUD_CONFIG, CrudModuleKey, isCrudModule } from '@/lib/adminCrudConfig';

type SubView =
  | 'menu'
  | 'substitutions'
  | 'attendance'
  | 'calendar'
  | 'directory'
  | 'employees'
  | 'departments'
  | 'classes'
  | 'subjects'
  | 'exams'
  | 'lesson_plans'
  | 'live_pulse'
  | 'meetings'
  | 'bookings'
  | 'helpdesk'
  | 'delegations'
  | 'payroll'
  | 'audit_logs'
  | 'login_attempts'
  | 'system_health'
  | 'research_fdp'
  | 'feedback'
  | 'obe'
  | 'syllabus_progress'
  | 'appraisal'
  | 'notifications'
  | 'compensations'
  | 'earned_leaves'
  | 'quick_search'
  | 'free_rooms'
  | 'workload'
  | 'my_exam_duties';

const ENDPOINT_MAP: Partial<Record<SubView, string>> = {
  substitutions: '/substitutions',
  attendance: '/attendance/my',
  calendar: '/academic-calendar',
  directory: '/directory',
  employees: '/admin/employees',
  departments: '/admin/departments',
  classes: '/admin/classes',
  subjects: '/admin/subjects',
  exams: '/admin/exams',
  lesson_plans: '/admin/lesson-plans',
  meetings: '/admin/meetings',
  bookings: '/admin/bookings',
  helpdesk: '/admin/helpdesk',
  delegations: '/admin/delegations',
  payroll: '/admin/payroll',
  audit_logs: '/admin/audit-logs',
  login_attempts: '/admin/login-attempts',
  system_health: '/admin/system-health',
  research_fdp: '/insights/research-fdp',
  feedback: '/insights/feedback',
  obe: '/insights/obe',
  syllabus_progress: '/insights/syllabus-progress',
  appraisal: '/insights/appraisal',
  notifications: '/notifications',
  compensations: '/compensations',
  earned_leaves: '/earned-leaves',
  quick_search: '/quick-search',
  free_rooms: '/rooms/free',
  workload: '/workload',
  my_exam_duties: '/exams/my-duties',
};

const bookingSchema = z.object({
  purpose: z.string().trim().min(3, 'Enter booking purpose.'),
  description: z.string().optional(),
});

const helpdeskSchema = z.object({
  subject: z.string().trim().min(3, 'Enter ticket subject.'),
  description: z.string().trim().min(5, 'Describe the issue.'),
  location: z.string().optional(),
});

export default function MoreTab() {
  const { user, can, moduleEnabled, logout } = useAuth();
  const { resetUi, themeMode, setThemeMode } = useAppStore();
  const isDark = themeMode === 'dark';
  const qc = useQueryClient();
  const router = useRouter();
  const [view, setView] = useState<SubView>('menu');
  const [search, setSearch] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [bioSupported, setBioSupported] = useState(false);
  const [bioEnabled, setBioEnabled] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const { showToast } = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const createSheetRef = useRef<BottomSheetModal>(null);
  const snapPoints = useMemo(() => ['60%', '82%'], []);
  const [createSheetOpen, setCreateSheetOpen] = useState(false);
  const [crudOpen, setCrudOpen] = useState(false);
  const [crudModule, setCrudModule] = useState<CrudModuleKey | null>(null);
  const [crudEditId, setCrudEditId] = useState<number | null>(null);
  const [crudInitial, setCrudInitial] = useState<Record<string, string>>({});
  const [crudError, setCrudError] = useState<string | null>(null);

  const crudSaveMutation = useMutation({
    mutationFn: async (values: Record<string, string>) => {
      if (!crudModule) return;
      const cfg = ADMIN_CRUD_CONFIG[crudModule];
      const payload: Record<string, unknown> = {};
      for (const f of cfg.fields) {
        const rawVal = (values[f.key] ?? '').trim();
        if (rawVal === '') continue;
        payload[f.key] = f.keyboardType === 'numeric' ? Number(rawVal) : rawVal;
      }
      if (crudEditId) {
        await api.put(`${cfg.endpoint}/${crudEditId}`, payload);
      } else {
        await api.post(cfg.endpoint, payload);
      }
    },
    onSuccess: () => {
      const mod = crudModule;
      const wasEdit = Boolean(crudEditId);
      setCrudOpen(false);
      setCrudError(null);
      if (mod) {
        qc.invalidateQueries({ queryKey: ['module', mod] });
        showToast(
          `${ADMIN_CRUD_CONFIG[mod].singular} ${wasEdit ? 'updated' : 'created'}!`,
          'success'
        );
      }
    },
    onError: (err) => {
      const msg = extractApiError(err);
      setCrudError(msg);
      showToast(msg, 'error');
    },
  });

  const crudDeleteMutation = useMutation({
    mutationFn: async ({ mod, id }: { mod: CrudModuleKey; id: number }) => {
      await api.delete(`${ADMIN_CRUD_CONFIG[mod].endpoint}/${id}`);
    },
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ['module', vars.mod] });
      showToast(`${ADMIN_CRUD_CONFIG[vars.mod].singular} deleted.`, 'success');
    },
    onError: (err) => showToast(extractApiError(err), 'error'),
  });

  const openCrudCreate = (mod: CrudModuleKey) => {
    setCrudModule(mod);
    setCrudEditId(null);
    setCrudInitial({});
    setCrudError(null);
    setCrudOpen(true);
  };

  const openCrudEdit = (mod: CrudModuleKey, item: Record<string, any>) => {
    const cfg = ADMIN_CRUD_CONFIG[mod];
    const init: Record<string, string> = {};
    for (const f of cfg.fields) {
      const v = item[f.key];
      init[f.key] = v === null || v === undefined ? '' : String(v);
    }
    setCrudModule(mod);
    setCrudEditId(item.id);
    setCrudInitial(init);
    setCrudError(null);
    setCrudOpen(true);
  };

  useBackHandlerSheet(view !== 'menu', () => {
    setView('menu');
    setSearch('');
    setSubmittedSearch('');
  });
  useBackHandlerSheet(createSheetOpen, () => createSheetRef.current?.dismiss());

  const bookingForm = useForm<z.infer<typeof bookingSchema>>({
    resolver: zodResolver(bookingSchema),
    defaultValues: { purpose: '', description: '' },
  });

  const helpdeskForm = useForm<z.infer<typeof helpdeskSchema>>({
    resolver: zodResolver(helpdeskSchema),
    defaultValues: { subject: '', description: '', location: '' },
  });

  const createBookingMutation = useMutation({
    mutationFn: (v: z.infer<typeof bookingSchema>) => api.post('/admin/bookings', v),
    onSuccess: () => {
      createSheetRef.current?.dismiss();
      bookingForm.reset();
      setFormError(null);
      qc.invalidateQueries({ queryKey: ['module', 'bookings'] });
    },
    onError: (err) => setFormError(extractApiError(err)),
  });

  const createTicketMutation = useMutation({
    mutationFn: (v: z.infer<typeof helpdeskSchema>) => api.post('/admin/helpdesk', v),
    onSuccess: () => {
      createSheetRef.current?.dismiss();
      helpdeskForm.reset();
      setFormError(null);
      qc.invalidateQueries({ queryKey: ['module', 'helpdesk'] });
    },
    onError: (err) => setFormError(extractApiError(err)),
  });

  useEffect(() => {
    Promise.all([isBiometricSupported(), getBiometricEnabled()]).then(([sup, en]) => {
      setBioSupported(sup);
      setBioEnabled(en);
    });
  }, []);

  const handleToggleBiometrics = async (next: boolean) => {
    if (next) {
      const ok = await authenticateWithBiometrics();
      if (!ok) return;
    }
    await setBiometricEnabled(next);
    setBioEnabled(next);
  };

  const endpoint = ENDPOINT_MAP[view];
  const searchable = view === 'directory' || view === 'employees' || view === 'quick_search';

  const activeQuery = useQuery({
    queryKey: ['module', view, searchable ? submittedSearch : ''],
    queryFn: async () => {
      if (!endpoint) return null;
      const param = view === 'quick_search' ? 'q' : 'search';
      const q = searchable && submittedSearch ? `?${param}=${encodeURIComponent(submittedSearch)}` : '';
      const res = await api.get(`${endpoint}${q}`);
      return res.data.data;
    },
    enabled: view !== 'menu' && Boolean(endpoint),
  });

  const subStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'accepted' | 'declined' }) =>
      api.post(`/substitutions/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['module', 'substitutions'] }),
  });

  const toggleEmployeeMutation = useMutation({
    mutationFn: (id: number) => api.post(`/admin/employees/${id}/toggle-status`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['module', 'employees'] }),
  });

  const bookingStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'approved' | 'rejected' }) =>
      api.post(`/admin/bookings/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['module', 'bookings'] }),
  });

  const ticketStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'resolved' | 'closed' }) =>
      api.post(`/admin/helpdesk/${id}/status`, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['module', 'helpdesk'] }),
  });

  const lessonApproveMutation = useMutation({
    mutationFn: (id: number) => api.post(`/admin/lesson-plans/${id}/approve`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['module', 'lesson_plans'] });
      showToast('Lesson plan approved.', 'success');
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.post('/notifications/read-all'),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['module', 'notifications'] });
      showToast('All notifications marked read.', 'success');
    },
  });

  const handleLogout = async () => {
    setLogoutConfirmOpen(false);
    resetUi();
    qc.clear();
    await logout();
    showToast('Signed out safely.', 'info');
  };

  if (view !== 'menu') {
    const raw = activeQuery.data;
    const list: any[] = Array.isArray(raw)
      ? raw
      : Array.isArray(raw?.records)
      ? raw.records
      : Array.isArray(raw?.days)
      ? raw.days
      : [];

    return (
      <View className="flex-1 bg-surface">
        <ScrollView
          contentContainerStyle={{ padding: 16, gap: 10 }}
          refreshControl={
            <RefreshControl
              refreshing={activeQuery.isRefetching}
              onRefresh={() => {
                activeQuery.refetch();
              }}
            />
          }
        >
          <Pressable
            onPress={() => {
              setView('menu');
              setSearch('');
              setSubmittedSearch('');
            }}
            className="flex-row items-center gap-1.5 py-1"
          >
            <ArrowLeft size={16} color="#4f46e5" />
            <Text className="text-sm font-bold text-brand">Back to Modules</Text>
          </Pressable>

          <View className="flex-row items-center justify-between">
            <Text className="text-lg font-bold text-ink capitalize">
              {view.replace(/_/g, ' ')}
            </Text>
            {view === 'bookings' || view === 'helpdesk' ? (
              <Button
                label="New"
                size="sm"
                icon={<Plus size={14} color="#ffffff" />}
                onPress={() => {
                  setFormError(null);
                  createSheetRef.current?.present();
                }}
              />
            ) : isCrudModule(view) && (user?.is_management || user?.acts_as_hod) ? (
              <Button
                label="New"
                size="sm"
                icon={<Plus size={14} color="#ffffff" />}
                onPress={() => openCrudCreate(view)}
              />
            ) : view === 'notifications' ? (
              <Button
                label="Read All"
                size="sm"
                variant="secondary"
                loading={markAllReadMutation.isPending}
                onPress={() => markAllReadMutation.mutate()}
              />
            ) : null}
          </View>

        {searchable ? (
          <View className="flex-row gap-2 items-center">
            <View className="flex-1">
              <Input
                placeholder="Search name, ID, or email..."
                value={search}
                onChangeText={setSearch}
                onSubmitEditing={() => setSubmittedSearch(search.trim())}
              />
            </View>
            <Button
              label="Go"
              icon={<Search size={14} color="#ffffff" />}
              onPress={() => setSubmittedSearch(search.trim())}
            />
          </View>
        ) : null}

        {activeQuery.error ? (
          <View className="rounded-xl border border-red-200 bg-red-50 p-3">
            <Text className="text-xs text-red-600">{extractApiError(activeQuery.error)}</Text>
          </View>
        ) : null}

        {activeQuery.isLoading ? <SkeletonList count={4} /> : null}

        {view === 'system_health' && raw && !activeQuery.isLoading ? (
          <View className="gap-2.5">
            <Card className="flex-row items-center justify-between">
              <CardTitle>Database</CardTitle>
              <Badge label={raw.database_ok ? 'Healthy' : 'Offline'} variant={raw.database_ok ? 'success' : 'danger'} />
            </Card>
            <Card className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
            <Moon size={20} color="#0f172a" />
          </View>
          <View className="flex-1">
            <CardTitle>Dark Mode</CardTitle>
            <CardDescription>Default is Light; toggle anytime</CardDescription>
          </View>
        </View>
        <Switch
          value={themeMode === 'dark'}
          onValueChange={(dark) => setThemeMode(dark ? 'dark' : 'light')}
        />
      </Card>

      <Card className="gap-1">
              <CardTitle>Runtime</CardTitle>
              <CardDescription>
                Env: {raw.app_env} • PHP {raw.php_version} • Laravel {raw.laravel_version}
              </CardDescription>
            </Card>
            <Card className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
            <Moon size={20} color="#0f172a" />
          </View>
          <View className="flex-1">
            <CardTitle>Dark Mode</CardTitle>
            <CardDescription>Default is Light; toggle anytime</CardDescription>
          </View>
        </View>
        <Switch
          value={themeMode === 'dark'}
          onValueChange={(dark) => setThemeMode(dark ? 'dark' : 'light')}
        />
      </Card>

      <Card className="gap-1">
              <CardTitle>Security & Accounts</CardTitle>
              <CardDescription>
                Maintenance: {raw.maintenance_mode ? 'ON' : 'OFF'} • TOTP: {raw.totp_enabled ? 'ON' : 'OFF'}
                {'\n'}Active Staff: {raw.active_employees} • Inactive: {raw.inactive_employees}
                {'\n'}Registered Mobile Devices: {raw.registered_devices}
              </CardDescription>
            </Card>
          </View>
        ) : null}

        {view === 'employees' &&
          list.map((emp) => (
            <Card key={emp.id} className="gap-1.5">
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-bold text-ink flex-1">
                  {emp.name} ({emp.emp_id})
                </Text>
                <Badge label={emp.is_active ? 'Active' : 'Inactive'} variant={emp.is_active ? 'success' : 'danger'} />
              </View>
              <CardDescription>
                {emp.role.replace(/_/g, ' ')} • {emp.department_name || 'N/A'}
                {emp.has_totp ? ' • 2FA ON' : ''}
              </CardDescription>
              {emp.can_manage ? (
                <Button
                  label={emp.is_active ? 'Deactivate Account' : 'Activate Account'}
                  variant={emp.is_active ? 'destructive' : 'success'}
                  size="sm"
                  loading={toggleEmployeeMutation.isPending}
                  onPress={() => toggleEmployeeMutation.mutate(emp.id)}
                />
              ) : null}
            </Card>
          ))}

        {view === 'substitutions' &&
          list.map((item) => (
            <Card key={item.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink">
                  P{item.period_no} • {item.class_name || 'Class'}
                </Text>
                <Badge
                  label={item.status}
                  variant={item.status === 'accepted' ? 'success' : item.status === 'declined' ? 'danger' : 'warning'}
                />
              </View>
              <CardDescription>
                {item.leave_date} • {item.subject_name || 'Subject'}
                {'\n'}Original: {item.original_employee_name || 'N/A'} → Sub: {item.substitute_employee_name || 'N/A'}
              </CardDescription>
              {item.is_substitute && item.status === 'pending' ? (
                <View className="flex-row gap-2 mt-1">
                  <Button
                    label="Accept"
                    variant="success"
                    size="sm"
                    className="flex-1"
                    onPress={() => subStatusMutation.mutate({ id: item.id, status: 'accepted' })}
                  />
                  <Button
                    label="Decline"
                    variant="destructive"
                    size="sm"
                    className="flex-1"
                    onPress={() => subStatusMutation.mutate({ id: item.id, status: 'declined' })}
                  />
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'attendance' &&
          list.map((rec) => (
            <Card key={rec.id} className="gap-1">
              <CardTitle>{rec.attendance_date}</CardTitle>
              <CardDescription>
                In: {rec.check_in || '--'} • Out: {rec.check_out || '--'}
              </CardDescription>
            </Card>
          ))}

        {view === 'calendar' && (() => {
          const d = new Date();
          const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
          const formatDmy = (iso: string) => {
            const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
            return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
          };
          const todayEntry = list.find((day) => day.calendar_date === todayIso);
          const sortedList = [...list].sort((a, b) => {
            if (a.calendar_date === todayIso) return -1;
            if (b.calendar_date === todayIso) return 1;
            const aUpcoming = a.calendar_date >= todayIso ? 0 : 1;
            const bUpcoming = b.calendar_date >= todayIso ? 0 : 1;
            if (aUpcoming !== bUpcoming) return aUpcoming - bUpcoming;
            return String(a.calendar_date).localeCompare(String(b.calendar_date));
          });

          return (
            <View className="gap-2.5">
              <Card
                style={{ borderLeftWidth: 4, borderLeftColor: '#2563eb' }}
                className="gap-1.5"
              >
                <View className="flex-row items-center justify-between">
                  <CardTitle>Today • {formatDmy(todayIso)}</CardTitle>
                  <Badge
                    label={
                      todayEntry
                        ? todayEntry.is_working_day
                          ? todayEntry.day_order || 'Working'
                          : 'Holiday'
                        : d.getDay() === 0
                        ? 'Sunday'
                        : 'Today'
                    }
                    variant={
                      todayEntry
                        ? todayEntry.is_working_day
                          ? 'success'
                          : 'secondary'
                        : 'default'
                    }
                  />
                </View>
                <CardDescription>
                  {todayEntry?.remarks ||
                    (todayEntry
                      ? todayEntry.is_working_day
                        ? 'Scheduled working day.'
                        : 'No regular classes scheduled.'
                      : 'Current date auto-selected.')}
                </CardDescription>
              </Card>

              {sortedList
                .filter((day) => day.calendar_date !== todayIso)
                .map((day) => (
                  <Card key={day.calendar_date} className="gap-1">
                    <View className="flex-row items-center justify-between">
                      <CardTitle>{formatDmy(day.calendar_date)}</CardTitle>
                      <Badge
                        label={day.is_working_day ? day.day_order || 'Working' : 'Holiday'}
                        variant={day.is_working_day ? 'success' : 'secondary'}
                      />
                    </View>
                    {day.remarks ? <CardDescription>{day.remarks}</CardDescription> : null}
                  </Card>
                ))}
            </View>
          );
        })()}

        {view === 'directory' &&
          list.map((emp) => (
            <Card key={emp.id} className="gap-1">
              <CardTitle>
                {emp.name} ({emp.emp_id})
              </CardTitle>
              <CardDescription>
                {emp.designation || emp.role} • {emp.department_name || 'College'}
                {emp.email ? `\n${emp.email}` : ''}
                {emp.phone ? ` • ${emp.phone}` : ''}
              </CardDescription>
            </Card>
          ))}

        {view === 'departments' &&
          list.map((d) => (
            <Card key={d.id} className="gap-1.5">
              <CardTitle>
                {d.name} ({d.code})
              </CardTitle>
              <CardDescription>
                HOD: {d.hod_name || 'Unassigned'} • Staff: {d.staff_count}
              </CardDescription>
              {user?.is_admin || user?.role === 'principal' ? (
                <View className="flex-row gap-2 pt-1">
                  <Button label="Edit" variant="outline" size="sm" className="flex-1" onPress={() => openCrudEdit('departments', d)} />
                  {user?.is_admin ? (
                    <Button label="Delete" variant="destructive" size="sm" className="flex-1" loading={crudDeleteMutation.isPending} onPress={() => crudDeleteMutation.mutate({ mod: 'departments', id: d.id })} />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'classes' &&
          list.map((c) => (
            <Card key={c.id} className="gap-1.5">
              <CardTitle>{c.name}</CardTitle>
              <CardDescription>
                {c.department_name || 'College'} • Year {c.year || '—'} {c.block ? `• ${c.block}` : ''}
              </CardDescription>
              {user?.is_management || user?.acts_as_hod ? (
                <View className="flex-row gap-2 pt-1">
                  <Button label="Edit" variant="outline" size="sm" className="flex-1" onPress={() => openCrudEdit('classes', c)} />
                  {user?.is_admin || user?.role === 'principal' ? (
                    <Button label="Delete" variant="destructive" size="sm" className="flex-1" loading={crudDeleteMutation.isPending} onPress={() => crudDeleteMutation.mutate({ mod: 'classes', id: c.id })} />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'subjects' &&
          list.map((s) => (
            <Card key={s.id} className="gap-1.5">
              <CardTitle>
                {s.name} ({s.code})
              </CardTitle>
              <CardDescription>
                {s.department_name || 'College'} • Sem {s.sem || s.semester || '—'} • {s.credits ?? 0} credits
              </CardDescription>
              {user?.is_management || user?.acts_as_hod ? (
                <View className="flex-row gap-2 pt-1">
                  <Button label="Edit" variant="outline" size="sm" className="flex-1" onPress={() => openCrudEdit('subjects', s)} />
                  {user?.is_admin || user?.role === 'principal' ? (
                    <Button label="Delete" variant="destructive" size="sm" className="flex-1" loading={crudDeleteMutation.isPending} onPress={() => crudDeleteMutation.mutate({ mod: 'subjects', id: s.id })} />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'exams' &&
          list.map((e) => (
            <Card key={e.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <CardTitle>{e.exam_name}</CardTitle>
                <Badge label={`${e.invigilators_count} invig.`} variant="default" />
              </View>
              <CardDescription>
                {e.exam_date} ({e.session}) • {e.subject_name || e.subject_code || 'Subject'}
                {'\n'}{e.class_name || 'Class'} {e.room_no ? `• Room ${e.room_no}` : ''}
              </CardDescription>
              {user?.is_management || user?.acts_as_hod ? (
                <View className="flex-row gap-2 pt-1">
                  <Button label="Edit" variant="outline" size="sm" className="flex-1" onPress={() => openCrudEdit('exams', e)} />
                  {user?.is_admin || user?.role === 'principal' ? (
                    <Button label="Delete" variant="destructive" size="sm" className="flex-1" loading={crudDeleteMutation.isPending} onPress={() => crudDeleteMutation.mutate({ mod: 'exams', id: e.id })} />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'lesson_plans' &&
          list.map((lp) => (
            <Card key={lp.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">{lp.topic}</Text>
                <Badge label={lp.status || 'pending'} variant={lp.status === 'approved' ? 'success' : 'secondary'} />
              </View>
              <CardDescription>
                {lp.plan_date} • P{lp.period} • {lp.employee_name || 'Faculty'}
                {'\n'}{lp.class_name || 'Class'} • {lp.subject_name || 'Subject'}
              </CardDescription>
              {lp.status !== 'approved' && (user?.is_management || user?.acts_as_hod) ? (
                <Button
                  label="Approve Lesson Plan"
                  variant="success"
                  size="sm"
                  loading={lessonApproveMutation.isPending}
                  onPress={() => lessonApproveMutation.mutate(lp.id)}
                />
              ) : null}
            </Card>
          ))}

        {view === 'meetings' &&
          list.map((m) => (
            <Card key={m.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">{m.title}</Text>
                <Badge label={m.status || 'scheduled'} variant="default" />
              </View>
              <CardDescription>
                {m.meeting_date} {m.start_time || ''} • {m.venue || 'Campus'}
                {'\n'}Chair: {m.chairperson_name || 'N/A'} • Actions: {m.action_items_count}
              </CardDescription>
              {user?.is_management || user?.acts_as_hod ? (
                <View className="flex-row gap-2 pt-1">
                  <Button label="Edit" variant="outline" size="sm" className="flex-1" onPress={() => openCrudEdit('meetings', m)} />
                  {user?.is_admin || user?.role === 'principal' ? (
                    <Button label="Delete" variant="destructive" size="sm" className="flex-1" loading={crudDeleteMutation.isPending} onPress={() => crudDeleteMutation.mutate({ mod: 'meetings', id: m.id })} />
                  ) : null}
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'bookings' &&
          list.map((b) => (
            <Card key={b.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <CardTitle>{b.request_number || `#${b.id}`}</CardTitle>
                <Badge label={b.status.replace(/_/g, ' ')} variant={b.status === 'approved' ? 'success' : b.status === 'rejected' ? 'danger' : 'warning'} />
              </View>
              <CardDescription>
                {b.purpose} • {b.employee_name || 'Staff'}
              </CardDescription>
              {b.status === 'pending_approval' && (user?.is_admin || user?.role === 'office_admin') ? (
                <View className="flex-row gap-2 mt-1">
                  <Button
                    label="Approve"
                    variant="success"
                    size="sm"
                    className="flex-1"
                    onPress={() => bookingStatusMutation.mutate({ id: b.id, status: 'approved' })}
                  />
                  <Button
                    label="Reject"
                    variant="destructive"
                    size="sm"
                    className="flex-1"
                    onPress={() => bookingStatusMutation.mutate({ id: b.id, status: 'rejected' })}
                  />
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'helpdesk' &&
          list.map((t) => (
            <Card key={t.id} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">{t.subject}</Text>
                <Badge label={t.status} variant={t.status === 'resolved' || t.status === 'closed' ? 'success' : 'warning'} />
              </View>
              <CardDescription>
                {t.ticket_number} • {t.category} • {t.priority}
              </CardDescription>
              {(t.status === 'open' || t.status === 'in_progress') && (user?.is_admin || user?.role === 'office_admin' || user?.role === 'principal' || user?.role === 'vice_principal') ? (
                <View className="flex-row gap-2 mt-1">
                  <Button
                    label="Resolve"
                    variant="success"
                    size="sm"
                    className="flex-1"
                    onPress={() => ticketStatusMutation.mutate({ id: t.id, status: 'resolved' })}
                  />
                  <Button
                    label="Close"
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    onPress={() => ticketStatusMutation.mutate({ id: t.id, status: 'closed' })}
                  />
                </View>
              ) : null}
            </Card>
          ))}

        {view === 'delegations' &&
          list.map((d) => (
            <Card key={d.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">
                  {d.from_name} → {d.to_name}
                </Text>
                <Badge label={d.is_active ? 'Active' : 'Inactive'} variant={d.is_active ? 'success' : 'secondary'} />
              </View>
              <CardDescription>
                {d.department_name || 'Department'} • {d.starts_on} to {d.ends_on}
              </CardDescription>
            </Card>
          ))}

        {view === 'payroll' &&
          list.map((p) => (
            <Card key={p.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <CardTitle>{p.month_label || p.month}</CardTitle>
                <Badge label={p.status} variant={p.status === 'paid' ? 'success' : 'warning'} />
              </View>
              <CardDescription>
                Staff: {p.employee_count} • Working Days: {p.working_days}
                {'\n'}Net Total: ₹{Number(p.total_net || 0).toLocaleString()}
              </CardDescription>
            </Card>
          ))}

        {view === 'audit_logs' &&
          list.map((log) => (
            <Card key={log.id} className="gap-1">
              <CardTitle>{log.action}</CardTitle>
              <CardDescription>
                {log.emp_id || 'system'} • {log.ip_address || '—'}
                {'\n'}{log.details}
              </CardDescription>
            </Card>
          ))}

        {view === 'login_attempts' &&
          list.map((a) => (
            <Card key={a.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <CardTitle>{a.emp_id}</CardTitle>
                <Badge label={a.success ? 'Success' : 'Failed'} variant={a.success ? 'success' : 'danger'} />
              </View>
              <CardDescription>
                {a.ip_address || '—'} • {a.attempted_at ? new Date(a.attempted_at).toLocaleString() : ''}
              </CardDescription>
            </Card>
          ))}

        {view === 'research_fdp' && raw && !activeQuery.isLoading ? (
          <View className="gap-2.5">
            <Text className="text-xs font-bold uppercase tracking-wider text-muted">
              Research ({(raw.research || []).length})
            </Text>
            {(raw.research || []).map((r: any) => (
              <Card key={`r-${r.id}`} className="gap-1">
                <CardTitle>{r.title}</CardTitle>
                <CardDescription>
                  {r.record_type} • {r.indexing || '—'} • {r.status || 'submitted'}
                </CardDescription>
              </Card>
            ))}
            <Text className="text-xs font-bold uppercase tracking-wider text-muted mt-2">
              FDP Events ({(raw.fdps || []).length})
            </Text>
            {(raw.fdps || []).map((f: any) => (
              <Card key={`f-${f.id}`} className="gap-1">
                <CardTitle>{f.title}</CardTitle>
                <CardDescription>
                  {f.event_type} • {f.duration_days}d • {f.organizer || '—'}
                </CardDescription>
              </Card>
            ))}
          </View>
        ) : null}

        {view === 'feedback' &&
          list.map((c) => (
            <Card key={c.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">{c.title}</Text>
                <Badge label={`${c.responses_count} resp.`} variant={c.is_active ? 'success' : 'secondary'} />
              </View>
              <CardDescription>
                {c.class_name || 'Class'} • {c.subject_name || 'Subject'} • {c.academic_year || ''}
              </CardDescription>
            </Card>
          ))}

        {view === 'obe' && raw && !activeQuery.isLoading ? (
          <View className="gap-2">
            <Card className="gap-1">
              <CardTitle>Course Outcomes ({(raw.course_outcomes || []).length})</CardTitle>
              <CardDescription>
                {(raw.course_outcomes || []).slice(0, 6).map((co: any) => `${co.code}: ${co.subject_code || ''}`).join(' • ') || 'None'}
              </CardDescription>
            </Card>
            <Card className="gap-1">
              <CardTitle>Program Outcomes ({(raw.program_outcomes || []).length})</CardTitle>
              <CardDescription>
                {(raw.program_outcomes || []).slice(0, 6).map((po: any) => `${po.code} (${po.outcome_type})`).join(' • ') || 'None'}
              </CardDescription>
            </Card>
          </View>
        ) : null}

        {view === 'syllabus_progress' &&
          list.map((s, idx) => (
            <Card key={`${s.subject_code}-${idx}`} className="gap-1.5">
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">
                  {s.subject_name} ({s.class_name})
                </Text>
                <Badge label={`${s.percent}%`} variant={s.percent >= 75 ? 'success' : 'warning'} />
              </View>
              <View className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <View className="h-full rounded-full bg-brand" style={{ width: `${Math.min(100, s.percent)}%` }} />
              </View>
              <CardDescription>
                {s.completed_plans}/{s.total_plans} plans completed
              </CardDescription>
            </Card>
          ))}

        {view === 'appraisal' && raw?.metrics && !activeQuery.isLoading ? (
          <View className="gap-2.5">
            <Card className="gap-1">
              <CardTitle>{raw.employee_name}</CardTitle>
              <CardDescription>ID: {raw.emp_id}</CardDescription>
            </Card>
            <Card className="gap-1">
              <CardTitle>Annual Snapshot</CardTitle>
              <CardDescription>
                Research Records: {raw.metrics.research_records}
                {'\n'}FDP Events: {raw.metrics.fdp_events}
                {'\n'}Lesson Plans: {raw.metrics.lesson_plans_completed}/{raw.metrics.lesson_plans_total} ({raw.metrics.completion_rate}%)
              </CardDescription>
            </Card>
          </View>
        ) : null}

        {view === 'notifications' &&
          list.map((n) => (
            <Card key={n.id} className={!n.is_read ? 'border-l-4 border-l-brand gap-1' : 'gap-1'}>
              <View className="flex-row justify-between items-center">
                <Text className="text-sm font-bold text-ink flex-1">{n.title}</Text>
                {!n.is_read ? <Badge label="New" variant="default" /> : null}
              </View>
              <CardDescription>{n.message}</CardDescription>
            </Card>
          ))}

        {view === 'compensations' &&
          list.map((c) => (
            <Card key={c.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <CardTitle>
                  P{c.period_no} • {c.class_name || 'Class'}
                </CardTitle>
                <Badge label={c.status || 'pending'} variant={c.status === 'completed' ? 'success' : 'warning'} />
              </View>
              <CardDescription>
                Leave: {c.leave_date} • Comp: {c.compensation_date || 'Pending'}
                {'\n'}{c.original_name || '—'} → {c.substitute_name || '—'}
              </CardDescription>
            </Card>
          ))}

        {view === 'earned_leaves' && raw && !activeQuery.isLoading ? (
          <View className="gap-2">
            <Card className="gap-1">
              <CardTitle>Earned Leave Balance</CardTitle>
              <CardDescription>
                Availed: {raw.availed} / {raw.limit} days
              </CardDescription>
            </Card>
            {(raw.credits || []).map((el: any) => (
              <Card key={el.id} className="gap-1">
                <CardTitle>{el.credit_date}</CardTitle>
                <CardDescription>Consecutive days: {el.consecutive_days}</CardDescription>
              </Card>
            ))}
          </View>
        ) : null}

        {view === 'quick_search' && raw && !activeQuery.isLoading ? (
          <View className="gap-2.5">
            {(['employees', 'subjects', 'classes', 'notices'] as const).map((group) => {
              const rows: any[] = raw[group] || [];
              if (!rows.length) return null;
              return (
                <View key={group} className="gap-1.5">
                  <Text className="text-xs font-bold uppercase tracking-wider text-muted">{group}</Text>
                  {rows.map((r) => (
                    <Card key={`${group}-${r.id}`} className="gap-0.5">
                      <CardTitle>{r.title}</CardTitle>
                      <CardDescription>{r.subtitle}</CardDescription>
                    </Card>
                  ))}
                </View>
              );
            })}
          </View>
        ) : null}

        {view === 'free_rooms' && raw && !activeQuery.isLoading ? (
          <View className="gap-2.5">
            <Card className="gap-1">
              <CardTitle>Free Rooms Now (Period {raw.period})</CardTitle>
              <CardDescription>
                {(raw.free_rooms || []).length} of {raw.total_rooms} rooms available
              </CardDescription>
            </Card>
            <View className="flex-row flex-wrap gap-2">
              {(raw.free_rooms || []).map((room: string) => (
                <Badge key={room} label={room} variant="success" />
              ))}
            </View>
          </View>
        ) : null}

        {view === 'workload' &&
          list.map((w) => (
            <Card key={w.id} className="flex-row items-center justify-between">
              <View className="flex-1">
                <CardTitle>{w.name}</CardTitle>
                <CardDescription>
                  {w.emp_id} • {w.department_name || 'College'}
                </CardDescription>
              </View>
              <Badge label={`${w.periods_per_week} / wk`} variant="default" />
            </Card>
          ))}

        {view === 'my_exam_duties' &&
          list.map((d) => (
            <Card key={d.id} className="gap-1">
              <View className="flex-row justify-between items-center">
                <CardTitle>{d.exam_name || 'Exam Duty'}</CardTitle>
                <Badge label={d.status || 'assigned'} variant="default" />
              </View>
              <CardDescription>
                {d.exam_date} ({d.session}) • Room {d.room_no || 'TBA'}
                {'\n'}{d.subject_name || 'Subject'} • {d.class_name || 'Class'}
              </CardDescription>
            </Card>
          ))}

        {view !== 'system_health' && view !== 'research_fdp' && view !== 'obe' && view !== 'appraisal' && view !== 'earned_leaves' && view !== 'quick_search' && view !== 'free_rooms' && !activeQuery.isLoading && list.length === 0 ? (
          <Card className="items-center py-6">
            <CardDescription>No records found.</CardDescription>
          </Card>
        ) : null}
      </ScrollView>

      <BottomSheetModal
        ref={createSheetRef}
        snapPoints={snapPoints}
        enablePanDownToClose
        onChange={(index) => setCreateSheetOpen(index >= 0)}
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
            {view === 'bookings' ? 'New Resource Booking' : 'New Support Ticket'}
          </Text>
          {formError ? (
            <View className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3">
              <Text className="text-xs text-red-600 dark:text-red-400">{formError}</Text>
            </View>
          ) : null}

          {view === 'bookings' ? (
            <>
              <Controller
                control={bookingForm.control}
                name="purpose"
                render={({ field: { onChange, value } }) => (
                  <SheetInput
                    label="Purpose"
                    placeholder="e.g. Seminar Hall for Workshop"
                    value={value}
                    onChangeText={onChange}
                    error={bookingForm.formState.errors.purpose?.message}
                  />
                )}
              />
              <Controller
                control={bookingForm.control}
                name="description"
                render={({ field: { onChange, value } }) => (
                  <SheetInput
                    label="Details (optional)"
                    multiline
                    value={value || ''}
                    onChangeText={onChange}
                  />
                )}
              />
              <Button
                label="Submit Booking"
                size="lg"
                loading={createBookingMutation.isPending}
                onPress={() => {
                  bookingForm.handleSubmit((v) => createBookingMutation.mutate(v))();
                }}
              />
            </>
          ) : (
            <>
              <Controller
                control={helpdeskForm.control}
                name="subject"
                render={({ field: { onChange, value } }) => (
                  <SheetInput
                    label="Subject"
                    placeholder="e.g. Projector issue in Room 204"
                    value={value}
                    onChangeText={onChange}
                    error={helpdeskForm.formState.errors.subject?.message}
                  />
                )}
              />
              <Controller
                control={helpdeskForm.control}
                name="location"
                render={({ field: { onChange, value } }) => (
                  <SheetInput
                    label="Location (optional)"
                    placeholder="e.g. Block A - 204"
                    value={value || ''}
                    onChangeText={onChange}
                  />
                )}
              />
              <Controller
                control={helpdeskForm.control}
                name="description"
                render={({ field: { onChange, value } }) => (
                  <SheetInput
                    label="Description"
                    multiline
                    value={value}
                    onChangeText={onChange}
                    error={helpdeskForm.formState.errors.description?.message}
                  />
                )}
              />
              <Button
                label="Create Ticket"
                size="lg"
                loading={createTicketMutation.isPending}
                onPress={() => {
                  helpdeskForm.handleSubmit((v) => createTicketMutation.mutate(v))();
                }}
              />
            </>
          )}
        </BottomSheetScrollView>
      </BottomSheetModal>

      {crudModule ? (
        <AdminCrudSheet
          visible={crudOpen}
          title={`${crudEditId ? 'Edit' : 'New'} ${ADMIN_CRUD_CONFIG[crudModule].singular}`}
          submitLabel={crudEditId ? 'Save Changes' : `Create ${ADMIN_CRUD_CONFIG[crudModule].singular}`}
          fields={ADMIN_CRUD_CONFIG[crudModule].fields}
          initialValues={crudInitial}
          loading={crudSaveMutation.isPending}
          error={crudError}
          onClose={() => setCrudOpen(false)}
          onSubmit={(vals) => crudSaveMutation.mutate(vals)}
        />
      ) : null}
    </View>
    );
  }

  const isExecutive = Boolean(
    user?.is_admin || user?.role === 'principal' || user?.role === 'vice_principal'
  );
  const canManageStaff = Boolean(isExecutive || user?.acts_as_hod);

  const dailyModules: { key: SubView; label: string; desc: string; icon: React.ReactNode; show: boolean }[] = [
    { key: 'notifications', label: 'Notifications', desc: 'Inbox & alerts', icon: <Activity size={20} color="#2563eb" />, show: true },
    { key: 'live_pulse', label: 'Live Pulse', desc: 'Live campus board', icon: <Activity size={20} color="#16a34a" />, show: Boolean(user?.is_admin) && moduleEnabled('module_live_pulse_enabled') },
    { key: 'free_rooms', label: 'Free Rooms', desc: 'Live availability', icon: <Building2 size={20} color="#14b8a6" />, show: moduleEnabled('module_room_heatmap_enabled') && can('room_heatmap') },
    { key: 'workload', label: 'Workload', desc: 'Weekly periods', icon: <Activity size={20} color="#2563eb" />, show: moduleEnabled('module_workload_enabled') && can('workload') },
    { key: 'my_exam_duties', label: 'My Exam Duties', desc: 'Invigilations', icon: <FileText size={20} color="#dc2626" />, show: moduleEnabled('module_exams_enabled') && can('exams') },
    { key: 'substitutions', label: 'Substitutions', desc: 'Respond to duties', icon: <Clock size={20} color="#4f46e5" />, show: moduleEnabled('module_substitution_enabled') && can('substitution') },
    { key: 'compensations', label: 'Compensation', desc: 'Comp duties', icon: <Clock size={20} color="#14b8a6" />, show: moduleEnabled('module_leave_enabled') && can('compensations') },
    { key: 'earned_leaves', label: 'Earned Leave', desc: 'EL credits', icon: <CalendarCheck size={20} color="#0284c7" />, show: moduleEnabled('module_earned_leave_enabled') && can('earned_leave') },
    { key: 'attendance', label: 'Attendance', desc: 'Biometric logs', icon: <Fingerprint size={20} color="#16a34a" />, show: moduleEnabled('module_attendance_enabled') && can('attendance') },
    { key: 'calendar', label: 'Calendar', desc: 'Day orders', icon: <CalendarCheck size={20} color="#d97706" />, show: moduleEnabled('module_academic_calendar_enabled') && can('academic_calendar') },
    { key: 'directory', label: 'Directory', desc: 'Staff contacts', icon: <Users size={20} color="#0ea5e9" />, show: moduleEnabled('module_directory_enabled') && can('directory') },
  ];

  const managementModules: { key: SubView; label: string; desc: string; icon: React.ReactNode; show: boolean }[] = [
    { key: 'employees', label: 'Staff Admin', desc: 'Status & access', icon: <UserCog size={20} color="#4f46e5" />, show: moduleEnabled('module_employees_enabled') && canManageStaff && can('employees') },
    { key: 'departments', label: 'Departments', desc: 'Units & HODs', icon: <Building2 size={20} color="#0284c7" />, show: moduleEnabled('module_departments_enabled') && can('departments') },
    { key: 'classes', label: 'Classes', desc: 'Batches & sections', icon: <GraduationCap size={20} color="#7c3aed" />, show: moduleEnabled('module_classes_enabled') && can('classes') },
    { key: 'subjects', label: 'Subjects', desc: 'Course catalog', icon: <BookOpen size={20} color="#0d9488" />, show: moduleEnabled('module_subjects_enabled') && can('subjects') },
    { key: 'exams', label: 'Exams', desc: 'Schedules & duties', icon: <FileText size={20} color="#dc2626" />, show: moduleEnabled('module_exams_enabled') && can('exams') },
    { key: 'lesson_plans', label: 'Lesson Plans', desc: 'Delivery tracking', icon: <BookOpen size={20} color="#2563eb" />, show: moduleEnabled('module_lesson_plans_enabled') && can('lesson_plans') },
    { key: 'meetings', label: 'Meetings', desc: 'Agenda & actions', icon: <Users size={20} color="#4f46e5" />, show: moduleEnabled('module_meetings_enabled') && can('meetings') },
    { key: 'bookings', label: 'Bookings', desc: 'Campus resources', icon: <CalendarCheck size={20} color="#d97706" />, show: moduleEnabled('module_resource_booking_enabled') && can('resource_booking') },
    { key: 'helpdesk', label: 'Helpdesk', desc: 'Support tickets', icon: <HelpCircle size={20} color="#059669" />, show: moduleEnabled('module_helpdesk_enabled') && can('helpdesk') },
    { key: 'delegations', label: 'Delegations', desc: 'Acting HODs', icon: <UserCog size={20} color="#ea580c" />, show: moduleEnabled('module_delegations_enabled') && isExecutive && can('delegations') },
    { key: 'payroll', label: 'Payroll', desc: 'Monthly runs', icon: <Wallet size={20} color="#16a34a" />, show: moduleEnabled('payroll_enabled') && Boolean(user?.is_admin || user?.role === 'principal') && can('payroll') },
  ];

  const governanceModules: { key: SubView; label: string; desc: string; icon: React.ReactNode; show: boolean }[] = [
    { key: 'system_health', label: 'System Health', desc: 'DB & devices', icon: <Activity size={20} color="#16a34a" />, show: Boolean(user?.is_admin) && moduleEnabled('module_system_health_enabled') && can('system_health') },
    { key: 'audit_logs', label: 'Audit Logs', desc: 'Security trail', icon: <ShieldAlert size={20} color="#dc2626" />, show: Boolean(user?.is_admin) && moduleEnabled('module_audit_log_enabled') && can('audit_log') },
    { key: 'login_attempts', label: 'Login Attempts', desc: 'Sign-in history', icon: <KeyRound size={20} color="#d97706" />, show: Boolean(user?.is_admin) && moduleEnabled('module_login_attempts_enabled') && can('login_attempts') },
  ];

  const insightsModules: { key: SubView; label: string; desc: string; icon: React.ReactNode; show: boolean }[] = [
    { key: 'syllabus_progress', label: 'Syllabus', desc: 'Completion bars', icon: <BookOpen size={20} color="#4f46e5" />, show: moduleEnabled('module_syllabus_progress_enabled') && can('syllabus_progress') },
    { key: 'research_fdp', label: 'Research & FDP', desc: 'Publications', icon: <GraduationCap size={20} color="#7c3aed" />, show: moduleEnabled('module_research_fdp_enabled') && can('research_fdp') },
    { key: 'feedback', label: 'Feedback', desc: 'Campaigns', icon: <FileText size={20} color="#0284c7" />, show: moduleEnabled('module_feedback_enabled') && can('student_feedback') },
    { key: 'obe', label: 'OBE Mapping', desc: 'CO / PO list', icon: <Activity size={20} color="#0d9488" />, show: moduleEnabled('module_obe_enabled') && can('obe_mapping') },
    { key: 'appraisal', label: 'Appraisal', desc: 'KPI snapshot', icon: <UserCog size={20} color="#16a34a" />, show: moduleEnabled('module_appraisal_enabled') && can('appraisal') },
  ];

  const renderGrid = (title: string, items: typeof dailyModules) => {
    const visible = items.filter((m) => m.show);
    if (!visible.length) return null;
    return (
      <View className="gap-2">
        <Text className="text-xs font-bold uppercase tracking-wider text-muted">{title}</Text>
        <View className="flex-row flex-wrap gap-2.5">
          {visible.map((m) => (
            <Pressable
              key={m.key}
              onPress={() => {
                if (m.key === 'lesson_plans') {
                  router.push('/lesson-plans');
                } else if (m.key === 'live_pulse') {
                  router.push('/live-pulse');
                } else if (m.key === 'bookings') {
                  router.push('/bookings');
                } else {
                  setView(m.key);
                }
              }}
              className="w-[48%]"
            >
              <Card className="gap-1.5">
                {m.icon}
                <Text className="text-sm font-bold text-ink mt-1">{m.label}</Text>
                <CardDescription>{m.desc}</CardDescription>
              </Card>
            </Pressable>
          ))}
        </View>
      </View>
    );
  };

  return (
    <ScrollView className="flex-1 bg-surface" contentContainerStyle={{ padding: 16, gap: 16 }}>
      {renderGrid('Daily Tools', dailyModules)}
      {renderGrid('Quality & Insights', insightsModules)}
      {renderGrid('Academic & Management', managementModules)}
      {renderGrid('Admin Governance', governanceModules)}

      <Card className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-brand-light">
            <QrCode size={20} color="#4f46e5" />
          </View>
          <View className="flex-1">
            <CardTitle>QR Code Scanner</CardTitle>
            <CardDescription>Verify employee IDs & issued documents</CardDescription>
          </View>
        </View>
        <Button label="Scan" size="sm" onPress={() => router.push('/qr-scanner')} />
      </Card>

      {bioSupported ? (
        <Card className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-3 flex-1">
            <View className="h-10 w-10 items-center justify-center rounded-xl bg-emerald-50">
              <Fingerprint size={20} color="#16a34a" />
            </View>
            <View className="flex-1">
              <CardTitle>Biometric App Lock</CardTitle>
              <CardDescription>Require Face ID / Fingerprint on open</CardDescription>
            </View>
          </View>
          <Switch value={bioEnabled} onValueChange={handleToggleBiometrics} />
        </Card>
      ) : null}

      <Card className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-3 flex-1">
          <View className="h-10 w-10 items-center justify-center rounded-xl bg-slate-100">
            <Moon size={20} color="#0f172a" />
          </View>
          <View className="flex-1">
            <CardTitle>Dark Mode</CardTitle>
            <CardDescription>Default is Light; toggle anytime</CardDescription>
          </View>
        </View>
        <Switch
          value={themeMode === 'dark'}
          onValueChange={(dark) => setThemeMode(dark ? 'dark' : 'light')}
        />
      </Card>

      <Card className="gap-1">
        <CardTitle>Account</CardTitle>
        <CardDescription>
          {user?.name} ({user?.emp_id})
          {'\n'}Role: {(user?.role || 'staff').replace(/_/g, ' ')}
          {'\n'}Department: {user?.department_name || 'N/A'}
        </CardDescription>
      </Card>

      <Button
        label="Sign Out"
        variant="destructive"
        size="lg"
        icon={<LogOut size={16} color="#dc2626" />}
        onPress={() => setLogoutConfirmOpen(true)}
      />

      <ConfirmationDialog
        visible={logoutConfirmOpen}
        title="Sign out?"
        description="Your offline timetable cache will be cleared from this device for security."
        confirmLabel="Sign Out"
        destructive
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </ScrollView>
  );
}
