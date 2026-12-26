import React from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Search, X } from 'lucide-react-native';

export function SearchBar({
  value,
  onChangeText,
  onSubmitEditing,
  placeholder = 'Search...',
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSubmitEditing?: () => void;
  placeholder?: string;
}) {
  return (
    <View className="flex-row items-center gap-2 rounded-2xl border border-border bg-card px-3.5 py-2.5">
      <Search size={16} color="#64748b" />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmitEditing}
        placeholder={placeholder}
        placeholderTextColor="#94a3b8"
        returnKeyType="search"
        className="flex-1 p-0 text-sm text-ink"
      />
      {value.length > 0 ? (
        <Pressable
          hitSlop={8}
          accessibilityLabel="Clear search"
          onPress={() => onChangeText('')}
        >
          <X size={16} color="#64748b" />
        </Pressable>
      ) : null}
    </View>
  );
}
