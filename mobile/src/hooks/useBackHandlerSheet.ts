import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Intercepts the Android hardware back button / gesture back when a modal
 * bottom sheet is open so it dismisses the sheet instead of leaving the screen.
 */
export function useBackHandlerSheet(isOpen: boolean, onClose: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !isOpen) return;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });

    return () => sub.remove();
  }, [isOpen, onClose]);
}
