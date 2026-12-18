export type ThemeName = 'dystopian' | 'ancient' | 'deserted';

export type GameState = 'idle' | 'playing' | 'paused' | 'gameover';

export type ModeId = 'classic' | 'zen';

export interface Block {
  x: number;
  y: number;
  width: number;
}

export interface MovingBlock extends Block {
  vx: number; // px per second (signed)
}

export interface Debris {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  vx: number;
  vy: number;
  rot: number;
  vRot: number;
  life: number;
}

export interface PlacementResult {
  type: 'perfect' | 'trim' | 'miss';
  offset: number; // absolute px offset from a perfect drop
}

export interface RunResult {
  mode: ModeId;
  score: number;
  best: number;
  isNewBest: boolean;
  maxCombo: number;
  perfects: number;
  closestMiss: number | null; // smallest non-perfect offset seen this run (px)
  durationMs: number;
}
