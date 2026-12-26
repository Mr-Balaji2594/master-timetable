import React from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { Button } from './button';

export interface ConfirmationDialogProps {
  visible: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmationDialog({
  visible,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmationDialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <Pressable
        onPress={onCancel}
        className="flex-1 items-center justify-center bg-slate-950/55 px-6"
      >
        <Pressable className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 gap-4 shadow-xl">
          <View className="gap-1.5">
            <Text className="text-lg font-bold text-ink">{title}</Text>
            <Text className="text-xs leading-5 text-muted">{description}</Text>
          </View>
          <View className="flex-row gap-2.5">
            <Button
              label={cancelLabel}
              variant="outline"
              className="flex-1"
              onPress={onCancel}
            />
            <Button
              label={confirmLabel}
              variant={destructive ? 'destructive' : 'default'}
              className="flex-1"
              loading={loading}
              onPress={onConfirm}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
