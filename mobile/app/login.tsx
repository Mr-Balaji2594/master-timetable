import React, { useMemo, useRef, useState } from "react";
import {
    Image,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    Text,
    TextInput,
    View,
} from "react-native";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery } from "@tanstack/react-query";
import Animated, {
    FadeInDown,
    FadeInUp,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withTiming,
} from "react-native-reanimated";
import {
    BottomSheetBackdrop,
    BottomSheetFlatList,
    BottomSheetModal,
} from "@gorhom/bottom-sheet";
import { SheetTextInput } from "@/components/ui/sheet-input";
import {
    AlertCircle,
    BadgeCheck,
    Building2,
    Check,
    ChevronDown,
    Eye,
    EyeOff,
    Lock,
    Search,
    UserRound,
} from "lucide-react-native";
import Constants from "expo-constants";
import { useAuth } from "@/context/AuthContext";
import { api, extractApiError } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { useAppStore } from "@/store/useAppStore";
import { useBackHandlerSheet } from "@/hooks/useBackHandlerSheet";
import { DepartmentOption } from "@/types/auth";

const COLLEGE_LOGO = require("../assets/college-logo.png");

const loginSchema = z.object({
    department_id: z.number({ message: "Please select your department." }),
    emp_id: z.string().trim().min(1, "Employee ID is required."),
    password: z.string().min(1, "Password is required."),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export default function LoginRoute() {
    const { login, authNotice, clearAuthNotice } = useAuth();
    const { themeMode } = useAppStore();
    const isDark = themeMode === "dark";
    const [serverError, setServerError] = useState<string | null>(null);
    const [showPassword, setShowPassword] = useState(false);
    const [deptSearch, setDeptSearch] = useState("");
    const [focusedField, setFocusedField] = useState<
        "emp_id" | "password" | null
    >(null);

    const passwordInputRef = useRef<React.ElementRef<typeof TextInput>>(null);
    const scrollViewRef = useRef<React.ElementRef<typeof ScrollView>>(null);
    const sheetRef = useRef<BottomSheetModal>(null);
    const snapPoints = useMemo(() => ["55%", "82%"], []);
    const [deptSheetOpen, setDeptSheetOpen] = useState(false);
    useBackHandlerSheet(deptSheetOpen, () => sheetRef.current?.dismiss());
    const shakeX = useSharedValue(0);

    const departmentsQuery = useQuery({
        queryKey: ["departments"],
        queryFn: async () => {
            const res = await api.get<{
                success: boolean;
                data: DepartmentOption[];
            }>("/departments");
            return res.data.data || [];
        },
    });

    const filteredDepartments = useMemo(() => {
        const list = departmentsQuery.data || [];
        const q = deptSearch.trim().toLowerCase();
        if (!q) return list;
        return list.filter((d) => d.name.toLowerCase().includes(q));
    }, [departmentsQuery.data, deptSearch]);

    const {
        control,
        handleSubmit,
        setValue,
        watch,
        formState: { errors, isSubmitting },
    } = useForm<LoginFormValues>({
        resolver: zodResolver(loginSchema),
        defaultValues: {
            emp_id: "",
            password: "",
        },
    });

    const selectedDeptId = watch("department_id");
    const selectedDept =
        departmentsQuery.data?.find((d) => d.id === selectedDeptId) || null;

    const triggerShake = () => {
        shakeX.value = withSequence(
            withTiming(-8, { duration: 55 }),
            withTiming(8, { duration: 55 }),
            withTiming(-6, { duration: 55 }),
            withTiming(6, { duration: 55 }),
            withTiming(0, { duration: 55 }),
        );
    };

    const cardAnimatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: shakeX.value }],
    }));

    const onSubmit = async (values: LoginFormValues) => {
        clearAuthNotice();
        setServerError(null);
        try {
            await login(values.emp_id, values.department_id, values.password);
        } catch (err) {
            setServerError(extractApiError(err));
            triggerShake();
        }
    };

    const displayError =
        serverError ||
        authNotice ||
        (departmentsQuery.error
            ? extractApiError(departmentsQuery.error)
            : null);

    return (
        <KeyboardAvoidingView
            className="flex-1 bg-surface"
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
        >
            <View className="absolute -top-24 -right-24 h-72 w-72 rounded-full bg-indigo-100/80 dark:bg-indigo-950/50" />
            <View className="absolute top-48 -left-28 h-64 w-64 rounded-full bg-brand-light" />

            <ScrollView
                ref={scrollViewRef}
                contentContainerStyle={{
                    flexGrow: 1,
                    justifyContent: "center",
                    padding: 20,
                    paddingBottom: focusedField ? 160 : 28,
                }}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                showsVerticalScrollIndicator={false}
            >
                <Animated.View
                    entering={FadeInDown.duration(420)}
                    className="items-center mb-6"
                >
                    <View className="mb-3 h-20 w-20 items-center justify-center rounded-2xl bg-white p-1.5 shadow-md border border-slate-200/80">
                        <Image
                            source={COLLEGE_LOGO}
                            style={{ width: 66, height: 66 }}
                            resizeMode="contain"
                            accessibilityLabel="College logo"
                        />
                    </View>
                    <Text className="text-3xl font-extrabold tracking-tight text-ink">
                        Master Timetable
                    </Text>
                    <Text className="mt-1.5 text-sm text-muted text-center">
                        Sign in to access schedules, leave & campus tools
                    </Text>
                    <View className="mt-3 flex-row items-center gap-1.5 rounded-full border border-indigo-200 dark:border-indigo-800 bg-brand-light px-3 py-1">
                        <BadgeCheck size={13} color="#6366f1" />
                        <Text className="text-[11px] font-semibold text-brand">
                            Faculty • HOD • Administration
                        </Text>
                    </View>
                </Animated.View>

                <Animated.View style={cardAnimatedStyle}>
                    <Animated.View
                        entering={FadeInUp.delay(110).duration(440)}
                        className="rounded-3xl border border-border bg-card p-6 gap-4 shadow-sm"
                    >
                        <View>
                            <Text className="text-xl font-bold text-ink">
                                Welcome back
                            </Text>
                            <Text className="text-xs text-muted mt-0.5">
                                Enter your department credentials to continue
                            </Text>
                        </View>

                        {displayError ? (
                            <View className="flex-row items-start gap-2.5 rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3.5">
                                <AlertCircle
                                    size={17}
                                    color="#dc2626"
                                    style={{ marginTop: 1 }}
                                />
                                <Text className="flex-1 text-xs leading-5 font-medium text-red-700 dark:text-red-400">
                                    {displayError}
                                </Text>
                            </View>
                        ) : null}

                        {/* Department Selector */}
                        <View className="gap-1.5">
                            <Text className="text-xs font-semibold text-ink">
                                Department
                            </Text>
                            <Pressable
                                accessibilityLabel="Select department"
                                onPress={() => {
                                    setDeptSearch("");
                                    sheetRef.current?.present();
                                }}
                                className={
                                    errors.department_id
                                        ? "flex-row items-center justify-between rounded-2xl border border-red-400 bg-red-50/40 px-4 py-3.5"
                                        : "flex-row items-center justify-between rounded-2xl border border-border bg-surface px-4 py-3.5 active:bg-slate-100"
                                }
                            >
                                <View className="flex-row items-center gap-2.5 flex-1">
                                    <Building2
                                        size={18}
                                        color={
                                            selectedDept ? "#4f46e5" : "#64748b"
                                        }
                                    />
                                    <Text
                                        className={
                                            selectedDept
                                                ? "text-sm font-medium text-ink flex-1"
                                                : "text-sm text-muted flex-1"
                                        }
                                        numberOfLines={1}
                                    >
                                        {departmentsQuery.isLoading
                                            ? "Loading departments..."
                                            : selectedDept?.name ||
                                              "Choose your department"}
                                    </Text>
                                </View>
                                <ChevronDown size={18} color="#64748b" />
                            </Pressable>
                            {errors.department_id ? (
                                <Text className="text-xs text-red-600">
                                    {errors.department_id.message}
                                </Text>
                            ) : null}
                        </View>

                        {/* Employee ID */}
                        <Controller
                            control={control}
                            name="emp_id"
                            render={({ field: { onChange, value } }) => (
                                <View className="gap-1.5">
                                    <Text className="text-xs font-semibold text-ink">
                                        Employee ID
                                    </Text>
                                    <View
                                        className={
                                            errors.emp_id
                                                ? "flex-row items-center gap-2.5 rounded-2xl border border-red-400 bg-red-50/40 dark:bg-red-950/30 px-4 py-3"
                                                : focusedField === "emp_id"
                                                  ? "flex-row items-center gap-2.5 rounded-2xl border-2 border-brand bg-card px-4 py-3"
                                                  : "flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-4 py-3"
                                        }
                                    >
                                        <UserRound
                                            size={18}
                                            color={
                                                focusedField === "emp_id"
                                                    ? "#4f46e5"
                                                    : "#64748b"
                                            }
                                        />
                                        <TextInput
                                            className="flex-1 text-sm text-ink p-0"
                                            placeholder="e.g. EMP001"
                                            placeholderTextColor="#94a3b8"
                                            autoCapitalize="characters"
                                            autoCorrect={false}
                                            returnKeyType="next"
                                            accessibilityLabel="Employee ID"
                                            onFocus={() =>
                                                setFocusedField("emp_id")
                                            }
                                            onBlur={() => setFocusedField(null)}
                                            onSubmitEditing={() =>
                                                passwordInputRef.current?.focus()
                                            }
                                            value={value}
                                            onChangeText={(text) => {
                                                if (serverError)
                                                    setServerError(null);
                                                onChange(text);
                                            }}
                                        />
                                    </View>
                                    {errors.emp_id ? (
                                        <Text className="text-xs text-red-600">
                                            {errors.emp_id.message}
                                        </Text>
                                    ) : null}
                                </View>
                            )}
                        />

                        {/* Password */}
                        <Controller
                            control={control}
                            name="password"
                            render={({ field: { onChange, value } }) => (
                                <View className="gap-1.5">
                                    <Text className="text-xs font-semibold text-ink">
                                        Password
                                    </Text>
                                    <View
                                        className={
                                            errors.password
                                                ? "flex-row items-center gap-2.5 rounded-2xl border border-red-400 bg-red-50/40 dark:bg-red-950/30 px-4 py-3"
                                                : focusedField === "password"
                                                  ? "flex-row items-center gap-2.5 rounded-2xl border-2 border-brand bg-card px-4 py-3"
                                                  : "flex-row items-center gap-2.5 rounded-2xl border border-border bg-surface px-4 py-3"
                                        }
                                    >
                                        <Lock
                                            size={18}
                                            color={
                                                focusedField === "password"
                                                    ? "#4f46e5"
                                                    : "#64748b"
                                            }
                                        />
                                        <TextInput
                                            ref={passwordInputRef}
                                            className="flex-1 text-sm text-ink p-0"
                                            placeholder="Enter your password"
                                            placeholderTextColor="#94a3b8"
                                            secureTextEntry={!showPassword}
                                            returnKeyType="done"
                                            accessibilityLabel="Password"
                                            onFocus={() => {
                                                setFocusedField("password");
                                                setTimeout(() => {
                                                    scrollViewRef.current?.scrollToEnd(
                                                        { animated: true },
                                                    );
                                                }, 120);
                                            }}
                                            onBlur={() => setFocusedField(null)}
                                            onSubmitEditing={() => {
                                                handleSubmit(
                                                    onSubmit,
                                                    triggerShake,
                                                )();
                                            }}
                                            value={value}
                                            onChangeText={(text) => {
                                                if (serverError)
                                                    setServerError(null);
                                                onChange(text);
                                            }}
                                        />
                                        <Pressable
                                            accessibilityLabel={
                                                showPassword
                                                    ? "Hide password"
                                                    : "Show password"
                                            }
                                            hitSlop={10}
                                            onPress={() =>
                                                setShowPassword((prev) => !prev)
                                            }
                                        >
                                            {showPassword ? (
                                                <EyeOff
                                                    size={18}
                                                    color="#64748b"
                                                />
                                            ) : (
                                                <Eye
                                                    size={18}
                                                    color="#64748b"
                                                />
                                            )}
                                        </Pressable>
                                    </View>
                                    {errors.password ? (
                                        <Text className="text-xs text-red-600">
                                            {errors.password.message}
                                        </Text>
                                    ) : null}
                                </View>
                            )}
                        />

                        <Button
                            label="Sign In"
                            size="lg"
                            loading={isSubmitting}
                            onPress={() => {
                                handleSubmit(onSubmit, triggerShake)();
                            }}
                            className="mt-1 rounded-2xl py-4"
                        />

                        <Text className="pt-1 text-center text-[11px] font-medium text-slate-400">
                            Version {Constants.expoConfig?.version || "1.0.0"}
                        </Text>
                    </Animated.View>
                </Animated.View>

                <Text className="mt-5 text-center text-[11px] text-muted">
                    Need help signing in? Contact your college administrator.
                </Text>
            </ScrollView>

            <BottomSheetModal
                ref={sheetRef}
                snapPoints={snapPoints}
                enablePanDownToClose
                onChange={(index) => setDeptSheetOpen(index >= 0)}
                backgroundStyle={{
                    backgroundColor: isDark ? "#131e33" : "#ffffff",
                }}
                handleIndicatorStyle={{
                    backgroundColor: isDark ? "#475569" : "#cbd5e1",
                }}
                keyboardBehavior="extend"
                keyboardBlurBehavior="restore"
                android_keyboardInputMode="adjustResize"
                backdropComponent={(props) => (
                    <BottomSheetBackdrop
                        {...props}
                        disappearsOnIndex={-1}
                        appearsOnIndex={0}
                    />
                )}
            >
                <View className="px-5 pb-3 gap-3">
                    <Text className="text-lg font-bold text-ink">
                        Select Department
                    </Text>
                    <View className="flex-row items-center gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5">
                        <Search size={16} color="#64748b" />
                        <SheetTextInput
                            style={{
                                flex: 1,
                                fontSize: 14,
                                color: isDark ? "#f8fafc" : "#172033",
                                padding: 0,
                            }}
                            placeholder="Search department..."
                            placeholderTextColor="#94a3b8"
                            value={deptSearch}
                            onChangeText={setDeptSearch}
                        />
                    </View>
                </View>
                <BottomSheetFlatList
                    data={filteredDepartments}
                    keyExtractor={(item: DepartmentOption) => String(item.id)}
                    contentContainerStyle={{
                        paddingHorizontal: 16,
                        paddingBottom: 28,
                    }}
                    ListEmptyComponent={
                        <Text className="py-8 text-center text-sm text-muted">
                            No departments found.
                        </Text>
                    }
                    renderItem={({ item }: { item: DepartmentOption }) => {
                        const active = item.id === selectedDeptId;
                        return (
                            <Pressable
                                onPress={() => {
                                    setValue("department_id", item.id, {
                                        shouldValidate: true,
                                    });
                                    setServerError(null);
                                    sheetRef.current?.dismiss();
                                }}
                                className={
                                    active
                                        ? "mb-1.5 flex-row items-center justify-between rounded-xl bg-brand-light px-4 py-3.5"
                                        : "mb-1.5 flex-row items-center justify-between rounded-xl px-4 py-3.5 active:bg-slate-100 dark:active:bg-slate-800"
                                }
                            >
                                <Text
                                    className={
                                        active
                                            ? "flex-1 text-sm font-bold text-brand"
                                            : "flex-1 text-sm text-ink"
                                    }
                                >
                                    {item.name}
                                </Text>
                                {active ? (
                                    <Check size={17} color="#4f46e5" />
                                ) : null}
                            </Pressable>
                        );
                    }}
                />
            </BottomSheetModal>
        </KeyboardAvoidingView>
    );
}
