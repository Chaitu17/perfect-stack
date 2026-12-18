import type { ModeId } from '@/engine/types';

export interface ModeConfig {
  id: ModeId;
  name: string;
  description: string;
  /** Horizontal block speed at score 0, in px/second. */
  baseSpeed: number;
  /** Speed added per successful placement, in px/second. */
  speedPerPlacement: number;
  /** Hard cap so the game never becomes literally impossible. */
  maxSpeed: number;
  /** px the block regrows on a perfect placement (skillful forgiveness). */
  perfectRecovery: number;
  /** If false, a complete miss does not end the run (relaxed play). */
  canDie: boolean;
}

export const MODES: Record<ModeId, ModeConfig> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    description: 'Escalating speed. Chase your best.',
    baseSpeed: 220,
    speedPerPlacement: 6,
    maxSpeed: 620,
    perfectRecovery: 6,
    canDie: true,
  },
  zen: {
    id: 'zen',
    name: 'Zen',
    description: 'No fail. Just stack and relax.',
    baseSpeed: 170,
    speedPerPlacement: 0,
    maxSpeed: 170,
    perfectRecovery: 10,
    canDie: false,
  },
};

/** Absolute perfect-drop tolerance in px. Slightly generous so it feels fair. */
export const PERFECT_TOLERANCE = 8;
