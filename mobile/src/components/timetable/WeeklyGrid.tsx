import React, { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useAppStore } from '@/store/useAppStore';
import { TimetableSlotItem } from './TimetableCard';

const DAYS = [
  { key: 1, short: 'Day I', label: 'I' },
  { key: 2, short: 'Day II', label: 'II' },
  { key: 3, short: 'Day III', label: 'III' },
  { key: 4, short: 'Day IV', label: 'IV' },
  { key: 5, short: 'Day V', label: 'V' },
  { key: 6, short: 'Day VI', label: 'VI' },
];

const STATUS_DOT: Record<string, string> = {
  pending_hod: '#f59e0b',
  pending_principal: '#3b82f6',
  rejected: '#ef4444',
};

export const WeeklyGrid = React.memo(function WeeklyGrid({
  slots,
  periodsPerDay = 6,
  periodTimings = [],
  showFaculty = false,
  onSelectSlot,
}: {
  slots: TimetableSlotItem[];
  periodsPerDay?: number;
  periodTimings?: string[];
  showFaculty?: boolean;
  onSelectSlot: (slot: TimetableSlotItem) => void;
}) {
  const { themeMode } = useAppStore();
  const isDark = themeMode === 'dark';

  const maxPeriod = useMemo(
    () => Math.max(periodsPerDay, ...slots.map((s) => s.period_no || 0)),
    [periodsPerDay, slots]
  );
  const periods = useMemo(
    () => Array.from({ length: maxPeriod }, (_, i) => i + 1),
    [maxPeriod]
  );
  const today = new Date().getDay();

  // Group all slots by "day|period" so split/multiple dept classes are never dropped.
  const cellMap = useMemo(() => {
    const map = new Map<string, TimetableSlotItem[]>();
    for (const s of slots) {
      const k = `${s.day_of_week}|${s.period_no}`;
      const list = map.get(k);
      if (list) list.push(s);
      else map.set(k, [s]);
    }
    return map;
  }, [slots]);

  const cardBg = isDark ? '#131e33' : '#ffffff';
  const headerBg = isDark ? '#0f172a' : '#f1f5f9';
  const borderCol = isDark ? '#1e2d48' : '#e2e8f0';
  const inkCol = isDark ? '#f8fafc' : '#172033';
  const mutedCol = isDark ? '#94a3b8' : '#64748b';

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View
        style={{
          borderRadius: 18,
          borderWidth: 1,
          borderColor: borderCol,
          backgroundColor: cardBg,
          overflow: 'hidden',
        }}
      >
        {/* Header Row: Day Order + Periods with timings */}
        <View
          style={{
            flexDirection: 'row',
            borderBottomWidth: 1,
            borderBottomColor: borderCol,
            backgroundColor: headerBg,
          }}
        >
          <View
            style={{
              width: 72,
              alignItems: 'center',
              justifyContent: 'center',
              paddingVertical: 10,
              borderRightWidth: 1,
              borderRightColor: borderCol,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: inkCol }}>
              DAY
            </Text>
          </View>

          {periods.map((period) => {
            const timing = periodTimings[period - 1] || '';
            return (
              <View
                key={period}
                style={{
                  width: 128,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 8,
                  paddingHorizontal: 4,
                  borderRightWidth: 1,
                  borderRightColor: borderCol,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: isDark ? '#60a5fa' : '#142b4a',
                  }}
                >
                  Period {period}
                </Text>
                {timing ? (
                  <Text
                    style={{
                      fontSize: 9,
                      color: mutedCol,
                      marginTop: 1,
                    }}
                    numberOfLines={1}
                  >
                    {timing}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>

        {/* Body Rows: Day I – Day VI */}
        {DAYS.map((d) => {
          const isToday = d.key === today;
          return (
            <View
              key={d.key}
              style={{
                flexDirection: 'row',
                borderBottomWidth: d.key === 6 ? 0 : 1,
                borderBottomColor: borderCol,
              }}
            >
              {/* Day Order Cell */}
              <View
                style={{
                  width: 72,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingVertical: 14,
                  borderRightWidth: 1,
                  borderRightColor: borderCol,
                  backgroundColor: isToday
                    ? isDark
                      ? '#1e3a8a'
                      : '#142b4a'
                    : headerBg,
                }}
              >
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: isToday ? '#ffffff' : inkCol,
                  }}
                >
                  {d.short}
                </Text>
                {isToday ? (
                  <Text
                    style={{
                      fontSize: 9,
                      fontWeight: '700',
                      color: '#93c5fd',
                      marginTop: 2,
                      textTransform: 'uppercase',
                    }}
                  >
                    Today
                  </Text>
                ) : null}
              </View>

              {/* Period Cells */}
              {periods.map((period) => {
                const cellSlots = cellMap.get(`${d.key}|${period}`) || [];
                return (
                  <View
                    key={period}
                    style={{
                      width: 128,
                      minHeight: 74,
                      padding: 6,
                      gap: 5,
                      borderRightWidth: 1,
                      borderRightColor: borderCol,
                      justifyContent: 'center',
                      backgroundColor: isToday
                        ? isDark
                          ? 'rgba(37, 99, 235, 0.08)'
                          : 'rgba(239, 246, 255, 0.7)'
                        : cardBg,
                    }}
                  >
                    {cellSlots.length === 0 ? (
                      <Text
                        style={{
                          textAlign: 'center',
                          fontSize: 11,
                          color: isDark ? '#334155' : '#cbd5e1',
                        }}
                      >
                        —
                      </Text>
                    ) : (
                      cellSlots.map((slot) => {
                        const dotColor =
                          slot.status && slot.status !== 'approved'
                            ? STATUS_DOT[slot.status]
                            : null;
                        const accent = isDark ? '#60a5fa' : '#4f46e5';
                        return (
                          <Pressable
                            key={slot.id}
                            onPress={() => onSelectSlot(slot)}
                            style={{
                              borderRadius: 10,
                              borderWidth: 1,
                              borderColor: isDark ? '#1e3a5f' : '#e0e7ff',
                              borderLeftWidth: 3.5,
                              borderLeftColor: accent,
                              backgroundColor: isDark ? '#0f1c32' : '#eef2ff',
                              paddingHorizontal: 7,
                              paddingVertical: 6,
                              gap: 2,
                            }}
                          >
                            <View
                              style={{
                                flexDirection: 'row',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 4,
                              }}
                            >
                              <Text
                                style={{
                                  fontSize: 10,
                                  fontWeight: '800',
                                  color: isDark ? '#93c5fd' : '#3730a3',
                                  flex: 1,
                                }}
                                numberOfLines={1}
                              >
                                {slot.subject_code || 'SUB'}
                              </Text>
                              {dotColor ? (
                                <View
                                  style={{
                                    width: 7,
                                    height: 7,
                                    borderRadius: 4,
                                    backgroundColor: dotColor,
                                  }}
                                />
                              ) : null}
                            </View>

                            <Text
                              style={{
                                fontSize: 10.5,
                                fontWeight: '600',
                                color: inkCol,
                                lineHeight: 13,
                              }}
                              numberOfLines={2}
                            >
                              {slot.subject_name || '—'}
                            </Text>

                            <Text
                              style={{ fontSize: 9.5, color: mutedCol }}
                              numberOfLines={1}
                            >
                              {[
                                slot.class_name,
                                slot.room_no ? `R:${slot.room_no}` : null,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </Text>

                            {showFaculty && slot.employee_name ? (
                              <Text
                                style={{
                                  fontSize: 9,
                                  color: isDark ? '#5eead4' : '#0f766e',
                                  fontWeight: '600',
                                }}
                                numberOfLines={1}
                              >
                                {slot.employee_name}
                              </Text>
                            ) : null}
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                );
              })}
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
});
