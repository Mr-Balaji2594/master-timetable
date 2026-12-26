import React from 'react';
import { Text, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { Button } from '@/components/ui/button';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch() {
    // Keep silent in production; user can retry cleanly.
  }

  render() {
    if (this.state.hasError) {
      return (
        <View className="flex-1 items-center justify-center bg-surface px-8 gap-4">
          <View className="h-16 w-16 items-center justify-center rounded-2xl bg-red-50">
            <AlertTriangle size={32} color="#dc2626" />
          </View>
          <Text className="text-xl font-bold text-ink text-center">
            Something went wrong
          </Text>
          <Text className="text-xs text-muted text-center leading-5">
            {this.state.message}
          </Text>
          <Button
            label="Reload Screen"
            size="lg"
            onPress={() => this.setState({ hasError: false, message: '' })}
          />
        </View>
      );
    }

    return this.props.children;
  }
}
