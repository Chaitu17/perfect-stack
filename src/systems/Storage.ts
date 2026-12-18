import type { ModeId, ThemeName } from '@/engine/types';
import { isThemeName } from '@/systems/themes';

const KEY = 'perfectstack';
const CURRENT_VERSION = 1;

export interface SaveData {
  v: number;
  records: Partial<Record<ModeId, number>>;
  stats: {
    gamesPlayed: number;
    totalBlocks: number;
    totalPerfects: number;
    longestCombo: number;
    playtimeMs: number;
  };
  settings: {
    volume: number; // 0..1
    muted: boolean;
    reducedMotion: boolean;
    haptics: boolean;
    theme: ThemeName;
  };
}

function defaults(): SaveData {
  return {
    v: CURRENT_VERSION,
    records: {},
    stats: {
      gamesPlayed: 0,
      totalBlocks: 0,
      totalPerfects: 0,
      longestCombo: 0,
      playtimeMs: 0,
    },
    settings: {
      volume: 0.8,
      muted: false,
      reducedMotion: false,
      haptics: true,
      theme: 'dystopian',
    },
  };
}

/**
 * Sequential migrations. Index i upgrades data from version i to i+1.
 * Add a new function here whenever CURRENT_VERSION is bumped.
 */
const MIGRATIONS: Array<(d: Record<string, unknown>) => Record<string, unknown>> = [
  // v0 -> v1 (nothing yet; placeholder for the pattern)
];

function migrate(raw: Record<string, unknown>): SaveData {
  let data = raw;
  let version = typeof data.v === 'number' ? (data.v as number) : 0;
  while (version < CURRENT_VERSION && MIGRATIONS[version]) {
    data = MIGRATIONS[version](data);
    version += 1;
  }
  return coerce(data);
}

/** Deep-merge stored data over defaults so missing/corrupt fields never break the game. */
function coerce(raw: Record<string, unknown>): SaveData {
  const base = defaults();
  const s = (raw.settings ?? {}) as Record<string, unknown>;
  const st = (raw.stats ?? {}) as Record<string, unknown>;
  const rec = (raw.records ?? {}) as Record<string, unknown>;

  const theme =
    typeof s.theme === 'string' && isThemeName(s.theme) ? s.theme : base.settings.theme;

  const num = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const bool = (v: unknown, fallback: boolean): boolean =>
    typeof v === 'boolean' ? v : fallback;

  const records: Partial<Record<ModeId, number>> = {};
  for (const k of ['classic', 'zen'] as ModeId[]) {
    if (typeof rec[k] === 'number') records[k] = rec[k] as number;
  }

  return {
    v: CURRENT_VERSION,
    records,
    stats: {
      gamesPlayed: num(st.gamesPlayed, 0),
      totalBlocks: num(st.totalBlocks, 0),
      totalPerfects: num(st.totalPerfects, 0),
      longestCombo: num(st.longestCombo, 0),
      playtimeMs: num(st.playtimeMs, 0),
    },
    settings: {
      volume: Math.min(1, Math.max(0, num(s.volume, base.settings.volume))),
      muted: bool(s.muted, base.settings.muted),
      reducedMotion: bool(s.reducedMotion, base.settings.reducedMotion),
      haptics: bool(s.haptics, base.settings.haptics),
      theme,
    },
  };
}

class StorageManager {
  private data: SaveData;
  private saveTimer: number | null = null;

  constructor() {
    this.data = this.load();
  }

  private load(): SaveData {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return defaults();
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      return migrate(parsed);
    } catch {
      // Corrupt blob: never brick the game.
      return defaults();
    }
  }

  /** Debounced persist to avoid writing on every frame. */
  private scheduleSave(): void {
    if (this.saveTimer !== null) return;
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch {
        // Quota or private-mode: ignore, game still works in-memory.
      }
    }, 250);
  }

  get all(): SaveData {
    return this.data;
  }

  get settings(): SaveData['settings'] {
    return this.data.settings;
  }

  get stats(): SaveData['stats'] {
    return this.data.stats;
  }

  getBest(mode: ModeId): number {
    return this.data.records[mode] ?? 0;
  }

  /** Returns true if this is a new record. */
  submitScore(mode: ModeId, score: number): boolean {
    const prev = this.getBest(mode);
    if (score > prev) {
      this.data.records[mode] = score;
      this.scheduleSave();
      return true;
    }
    return false;
  }

  recordRun(blocks: number, perfects: number, combo: number, durationMs: number): void {
    const st = this.data.stats;
    st.gamesPlayed += 1;
    st.totalBlocks += blocks;
    st.totalPerfects += perfects;
    st.longestCombo = Math.max(st.longestCombo, combo);
    st.playtimeMs += durationMs;
    this.scheduleSave();
  }

  updateSettings(patch: Partial<SaveData['settings']>): void {
    this.data.settings = { ...this.data.settings, ...patch };
    this.scheduleSave();
  }

  reset(): void {
    this.data = defaults();
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
  }
}

export const Storage = new StorageManager();
