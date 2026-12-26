import React, { forwardRef, useMemo } from 'react';
import { Text, View } from 'react-native';
import { BottomSheetBackdrop, BottomSheetModal, BottomSheetView } from '@gorhom/bottom-sheet';
import { BookOpen, GraduationCap, Hash, MapPin, UserRound } from 'lucide-react-native';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { TimetableSlotItem } from './TimetableCard';

const DAY_NAMES = ['', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const TimetableDetailSheet = forwardRef<
  BottomSheetModal,
  {
    slot: TimetableSlotItem | null;
    canApprove?: boolean;
    approveLabel?: string;
    loadingAction?: boolean;
    onApprove?: (slotId: number) => void;
    onReject?: (slotId: number) => void;
    onClose: () => void;
  }
>(function TimetableDetailSheet(
  {
    slot,
    canApprove = false,
    approveLabel = 'Approve',
    loadingAction = false,
    onApprove,
    onReject,
    onClose,
  },
  ref
) {
  const snapPoints = useMemo(() => [canApprove ? '60%' : '50%'], [canApprove]);

  return (
    <BottomSheetModal
      ref={ref}
      snapPoints={snapPoints}
      backdropComponent={(props) => (
        <BottomSheetBackdrop {...props} disappearsOnIndex={-1} appearsOnIndex={0} />
      )}
    >
      <BottomSheetView style={{ padding: 20, gap: 14 }}>
        {slot ? (
          <>
            <View className="flex-row items-start justify-between gap-3">
              <View className="flex-1 gap-1">
                <Text className="text-lg font-extrabold text-ink">
                  {slot.subject_name || 'Subject Details'}
                </Text>
                <Text className="text-xs font-medium text-muted">
                  {DAY_NAMES[slot.day_of_week] || `Day ${slot.day_of_week}`} • Period {slot.period_no}
                </Text>
              </View>
              {slot.status ? (
                <Badge
                  label={slot.status.replace(/_/g, ' ')}
                  variant={
                    slot.status === 'approved'
                      ? 'success'
                      : slot.status === 'rejected'
                      ? 'danger'
                      : 'warning'
                  }
                />
              ) : null}
            </View>

            <View className="rounded-2xl border border-border bg-surface p-4 gap-3">
              <DetailRow
                icon={<Hash size={16} color="#2563eb" />}
                label="Subject Code"
                value={slot.subject_code || '—'}
              />
              <DetailRow
                icon={<GraduationCap size={16} color="#142b4a" />}
                label="Class"
                value={slot.class_name || '—'}
              />
              <DetailRow
                icon={<MapPin size={16} color="#14b8a6" />}
                label="Room"
                value={slot.room_no || 'Not assigned'}
              />
              <DetailRow
                icon={<UserRound size={16} color="#2563eb" />}
                label="Faculty"
                value={slot.employee_name || '—'}
              />
              <DetailRow
                icon={<BookOpen size={16} color="#64748b" />}
                label="Semester"
                value={slot.semester ? `Semester ${slot.semester}` : '—'}
              />
            </View>

            {canApprove && slot.status !== 'approved' && onApprove && onReject ? (
              <View className="flex-row gap-2.5">
                <Button
                  label={approveLabel}
                  variant="success"
                  className="flex-1"
                  loading={loadingAction}
                  onPress={() => onApprove(slot.id)}
                />
                <Button
                  label="Reject"
                  variant="destructive"
                  className="flex-1"
                  loading={loadingAction}
                  onPress={() => onReject(slot.id)}
                />
              </View>
            ) : null}

            <Button label="Close" variant="secondary" onPress={onClose} />
          </>
        ) : null}
      </BottomSheetView>
    </BottomSheetModal>
  );
});

function DetailRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <View className="flex-row items-center justify-between gap-3">
      <View className="flex-row items-center gap-2">
        {icon}
        <Text className="text-xs font-semibold text-muted">{label}</Text>
      </View>
      <Text className="text-xs font-bold text-ink">{value}</Text>
    </View>
  );
}
