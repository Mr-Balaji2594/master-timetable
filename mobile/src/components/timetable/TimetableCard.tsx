import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { Clock, MapPin, UserRound } from 'lucide-react-native';
import { DURATION, EASE_OUT_QUINT, PRESS_SPRING } from '@/animations/motion';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';

export interface TimetableSlotItem {
  id: number;
  day_of_week: number;
  period_no: number;
  room_no: string | null;
  semester?: number | null;
  status?: string | null;
  is_split?: boolean;
  class_name: string | null;
  subject_name: string | null;
  subject_code: string | null;
  employee_name?: string | null;
}

const DAY_SHORT = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const TimetableCard = memo(function TimetableCard({
  slot,
  index = 0,
  showFaculty = false,
  isHighlighted = false,
  onPress,
}: {
  slot: TimetableSlotItem;
  index?: number;
  showFaculty?: boolean;
  isHighlighted?: boolean;
  onPress?: () => void;
}) {
  const scale = useSharedValue(1);

  const pressStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const cardBody = (
    <Animated.View style={pressStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          scale.value = withSpring(0.98, PRESS_SPRING);
        }}
        onPressOut={() => {
          scale.value = withSpring(1, PRESS_SPRING);
        }}
      >
        <Card
          className={
            isHighlighted
              ? 'flex-row items-center gap-3.5 border-l-4 border-l-teal bg-card'
              : 'flex-row items-center gap-3.5 border-l-4 border-l-brand bg-card'
          }
        >
          <View className="w-14 items-center justify-center rounded-2xl bg-brand-light py-2.5">
            <Text className="text-sm font-extrabold text-brand">P{slot.period_no}</Text>
            <Text className="text-[10px] font-semibold text-muted">
              {DAY_SHORT[slot.day_of_week] || `D${slot.day_of_week}`}
            </Text>
          </View>

          <View className="flex-1 gap-1">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="text-sm font-bold text-ink flex-1" numberOfLines={1}>
                {slot.subject_name || 'Subject'}
              </Text>
              {isHighlighted ? (
                <Badge label="Today" variant="success" />
              ) : slot.subject_code ? (
                <Badge label={slot.subject_code} variant="default" />
              ) : null}
            </View>

            <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
              <View className="flex-row items-center gap-1">
                <Clock size={12} color="#64748b" />
                <Text className="text-xs text-muted">{slot.class_name || 'Class'}</Text>
              </View>
              {slot.room_no ? (
                <View className="flex-row items-center gap-1">
                  <MapPin size={12} color="#64748b" />
                  <Text className="text-xs text-muted">Room {slot.room_no}</Text>
                </View>
              ) : null}
              {showFaculty && slot.employee_name ? (
                <View className="flex-row items-center gap-1">
                  <UserRound size={12} color="#2563eb" />
                  <Text className="text-xs font-medium text-secondary">
                    {slot.employee_name}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </Card>
      </Pressable>
    </Animated.View>
  );

  if (index >= 6) {
    return cardBody;
  }

  return (
    <Animated.View
      entering={FadeInDown.delay(index * 28)
        .duration(DURATION.enter)
        .easing(EASE_OUT_QUINT)}
    >
      {cardBody}
    </Animated.View>
  );
});
