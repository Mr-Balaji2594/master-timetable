import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { TimetableSlotItem } from './TimetableCard';

const DAYS = [
  { key: 1, label: 'Mon' },
  { key: 2, label: 'Tue' },
  { key: 3, label: 'Wed' },
  { key: 4, label: 'Thu' },
  { key: 5, label: 'Fri' },
  { key: 6, label: 'Sat' },
];

export function WeeklyGrid({
  slots,
  onSelectSlot,
}: {
  slots: TimetableSlotItem[];
  onSelectSlot: (slot: TimetableSlotItem) => void;
}) {
  const maxPeriod = Math.max(6, ...slots.map((s) => s.period_no));
  const periods = Array.from({ length: maxPeriod }, (_, i) => i + 1);
  const today = new Date().getDay();

  const findSlot = (day: number, period: number) =>
    slots.find((s) => s.day_of_week === day && s.period_no === period);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View className="rounded-2xl border border-border bg-card overflow-hidden">
        <View className="flex-row border-b border-border bg-brand-light">
          <View className="w-12 items-center justify-center py-2.5 border-r border-border">
            <Text className="text-[11px] font-bold text-ink">P</Text>
          </View>
          {DAYS.map((d) => (
            <View
              key={d.key}
              className={
                d.key === today
                  ? 'w-24 items-center justify-center py-2.5 border-r border-border bg-brand'
                  : 'w-24 items-center justify-center py-2.5 border-r border-border'
              }
            >
              <Text
                className={
                  d.key === today
                    ? 'text-xs font-bold text-white'
                    : 'text-xs font-bold text-ink'
                }
              >
                {d.label}
              </Text>
            </View>
          ))}
        </View>

        {periods.map((period) => (
          <View key={period} className="flex-row border-b border-border">
            <View className="w-12 items-center justify-center py-3 border-r border-border bg-surface">
              <Text className="text-xs font-extrabold text-brand">P{period}</Text>
            </View>
            {DAYS.map((d) => {
              const slot = findSlot(d.key, period);
              return (
                <View key={d.key} className="w-24 p-1.5 border-r border-border justify-center">
                  {slot ? (
                    <Pressable
                      onPress={() => onSelectSlot(slot)}
                      className="rounded-xl bg-brand-light p-2 active:opacity-80"
                    >
                      <Text className="text-[11px] font-bold text-ink" numberOfLines={1}>
                        {slot.subject_code || slot.subject_name || 'Class'}
                      </Text>
                      <Text className="text-[10px] text-muted" numberOfLines={1}>
                        {slot.class_name || slot.room_no || ''}
                      </Text>
                    </Pressable>
                  ) : (
                    <View className="items-center py-2">
                      <Text className="text-[10px] text-muted/60">—</Text>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
