import type { ThemeName } from '@/engine/types';

export interface ThemePalette {
  blocks: string[];
  windows: string[];
  trim: string;
  windowGlow: boolean;
}

export const THEMES: Record<ThemeName, ThemePalette> = {
  dystopian: {
    blocks: ['#1a0a2e', '#2d1b4e', '#3d2060', '#1e0a3c', '#150826'],
    windows: ['#00ffff', '#ff00cc', '#ff6600', '#00ff88'],
    trim: '#ff00cc',
    windowGlow: true,
  },
  ancient: {
    blocks: ['#5c3d1e', '#7a4f2a', '#8b5e35', '#6b4423', '#4a2f15'],
    windows: ['#f1c40f', '#e67e22', '#ffd700', '#ffaa00'],
    trim: '#e67e22',
    windowGlow: false,
  },
  deserted: {
    blocks: ['#c0392b', '#e74c3c', '#922b21', '#d35400', '#a93226'],
    windows: ['#ecf0f1', '#f39c12', '#ffe0b2', '#fff9c4'],
    trim: '#f39c12',
    windowGlow: false,
  },
};

export const THEME_NAMES: ThemeName[] = ['dystopian', 'ancient', 'deserted'];

export function isThemeName(v: string): v is ThemeName {
  return (THEME_NAMES as string[]).includes(v);
}
