import { Easing } from 'react-native-reanimated';

/**
 * Shared UI-thread motion tokens tuned for high-refresh displays (90/120/144Hz).
 * All curves animate transform/opacity only so frames stay inside the ~6.9ms budget.
 */
export const EASE_OUT_QUINT = Easing.bezier(0.22, 1, 0.36, 1);

export const DURATION = {
  micro: 120,
  fast: 180,
  enter: 260,
  sheet: 300,
} as const;

export const PRESS_SPRING = {
  damping: 20,
  stiffness: 380,
  mass: 0.7,
} as const;

export const SNAPPY_SPRING = {
  damping: 18,
  stiffness: 280,
  mass: 0.85,
} as const;

export const SMOOTH_SPRING = {
  damping: 22,
  stiffness: 210,
  mass: 0.9,
} as const;
