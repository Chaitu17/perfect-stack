import type { GameState, ModeId, RunResult, ThemeName } from '@/engine/types';
import { MODES } from '@/config/modes';
import { Storage } from '@/systems/Storage';
import { THEME_NAMES } from '@/systems/themes';

export interface UIHandlers {
  onStart(mode: ModeId): void;
  onRestart(): void;
  onHome(): void;
  onResume(): void;
  onPause(): void;
  onThemeChange(theme: ThemeName): void;
  onVolume(v: number): void;
  onToggleMute(): void;
  onToggleReducedMotion(): void;
  onToggleHaptics(): void;
  onResetData(): void;
}

function el<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

/** Owns every DOM screen, the HUD, and settings controls. */
export class UI {
  private readonly container = el<HTMLDivElement>('game-container');
  private readonly score = el<HTMLDivElement>('score-container');
  private readonly combo = el<HTMLDivElement>('combo-indicator');
  private readonly perfectMsg = el<HTMLDivElement>('perfect-message');
  private readonly pauseBtn = el<HTMLButtonElement>('pause-btn');

  private readonly startScreen = el<HTMLDivElement>('start-screen');
  private readonly pauseScreen = el<HTMLDivElement>('pause-screen');
  private readonly gameOverScreen = el<HTMLDivElement>('game-over-screen');
  private readonly settingsScreen = el<HTMLDivElement>('settings-screen');

  private readonly startBest = el<HTMLDivElement>('start-best');
  private readonly finalScore = el<HTMLParagraphElement>('final-score');
  private readonly finalBest = el<HTMLParagraphElement>('final-best');
  private readonly newBestTag = el<HTMLDivElement>('new-best-tag');
  private readonly nearMiss = el<HTMLParagraphElement>('near-miss');

  private perfectTimer = 0;

  constructor(private readonly h: UIHandlers) {
    this.wire();
    this.applyTheme(Storage.settings.theme);
    this.applyReducedMotion();
    this.syncSettings();
    this.refreshBest();
  }

  private wire(): void {
    // Mode buttons launch the run.
    document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        btn.blur();
        const mode = btn.dataset.mode as ModeId;
        if (MODES[mode]) this.h.onStart(mode);
      });
    });

    el<HTMLButtonElement>('restart-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLButtonElement).blur();
      this.h.onRestart();
    });

    for (const id of ['home-btn', 'pause-home-btn']) {
      el<HTMLButtonElement>(id).addEventListener('click', (e) => {
        e.stopPropagation();
        (e.currentTarget as HTMLButtonElement).blur();
        this.h.onHome();
      });
    }

    el<HTMLButtonElement>('resume-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLButtonElement).blur();
      this.h.onResume();
    });
    el<HTMLButtonElement>('pause-restart-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      (e.currentTarget as HTMLButtonElement).blur();
      this.h.onRestart();
    });
    this.pauseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.pauseBtn.blur();
      this.h.onPause();
    });

    // Theme pills (present on multiple screens).
    document.querySelectorAll<HTMLButtonElement>('.theme-pill').forEach((pill) => {
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        pill.blur();
        const theme = pill.dataset.theme as ThemeName;
        if (THEME_NAMES.includes(theme)) {
          this.h.onThemeChange(theme);
          this.applyTheme(theme);
        }
      });
    });

    // Settings open/close.
    el<HTMLButtonElement>('settings-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.settingsScreen.classList.add('active');
    });
    el<HTMLButtonElement>('settings-close-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.settingsScreen.classList.remove('active');
    });

    // Settings controls.
    const vol = el<HTMLInputElement>('volume-slider');
    vol.addEventListener('input', () => this.h.onVolume(Number(vol.value) / 100));

    el<HTMLInputElement>('mute-toggle').addEventListener('change', () => {
      this.h.onToggleMute();
      this.syncSettings();
    });
    el<HTMLInputElement>('reduced-motion-toggle').addEventListener('change', () => {
      this.h.onToggleReducedMotion();
      this.applyReducedMotion();
    });
    el<HTMLInputElement>('haptics-toggle').addEventListener('change', () => {
      this.h.onToggleHaptics();
    });
    el<HTMLButtonElement>('reset-data-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      if (window.confirm('Reset all progress, scores and settings? This cannot be undone.')) {
        this.h.onResetData();
        this.syncSettings();
        this.applyTheme(Storage.settings.theme);
        this.applyReducedMotion();
        this.refreshBest();
      }
    });
  }

  // ── State-driven screen visibility ───────────────────────────

  showState(state: GameState): void {
    this.startScreen.classList.toggle('active', state === 'idle');
    this.pauseScreen.classList.toggle('active', state === 'paused');
    this.gameOverScreen.classList.toggle('active', state === 'gameover');

    const playing = state === 'playing';
    this.pauseBtn.hidden = !playing;
    this.score.classList.toggle('hud-visible', playing);
    this.combo.classList.toggle('hud-visible', playing && this.combo.textContent !== '');

    if (state === 'idle') {
      this.settingsScreen.classList.remove('active');
      this.refreshBest();
    }
  }

  setScore(score: number, combo: number): void {
    this.score.textContent = String(score);
    this.score.classList.remove('bump');
    // Force reflow so the animation retriggers.
    void this.score.offsetWidth;
    this.score.classList.add('bump');

    if (combo >= 2) {
      this.combo.textContent = `PERFECT ×${combo}`;
      this.combo.classList.add('hud-visible', 'pop');
      void this.combo.offsetWidth;
      this.combo.classList.remove('pop');
      void this.combo.offsetWidth;
      this.combo.classList.add('pop');
    } else {
      this.combo.textContent = '';
      this.combo.classList.remove('hud-visible');
    }
  }

  showPerfect(x: number, y: number, combo: number): void {
    this.perfectMsg.textContent = combo >= 2 ? `PERFECT ×${combo}! ✨` : 'PERFECT! ✨';
    this.perfectMsg.style.left = `${x}px`;
    this.perfectMsg.style.top = `${Math.max(60, y - 40)}px`;
    this.perfectMsg.classList.add('show');
    window.clearTimeout(this.perfectTimer);
    this.perfectTimer = window.setTimeout(() => {
      this.perfectMsg.classList.remove('show');
    }, 700);
  }

  showGameOver(result: RunResult): void {
    this.finalScore.textContent = `Score: ${result.score}`;
    this.finalBest.textContent = `Best: ${result.best}`;
    this.newBestTag.hidden = !result.isNewBest;

    if (result.closestMiss !== null && result.closestMiss > 0) {
      this.nearMiss.hidden = false;
      this.nearMiss.textContent = `Your closest miss was just ${Math.round(
        result.closestMiss,
      )}px from perfect!`;
    } else {
      this.nearMiss.hidden = true;
    }
  }

  // ── Theme + settings sync ────────────────────────────────────

  applyTheme(theme: ThemeName): void {
    for (const t of THEME_NAMES) document.body.classList.remove(`theme-${t}`);
    document.body.classList.add(`theme-${theme}`);
    this.container.className = `bg-${theme}`;
    document
      .querySelectorAll<HTMLButtonElement>('.theme-pill')
      .forEach((pill) => pill.classList.toggle('active', pill.dataset.theme === theme));
  }

  private applyReducedMotion(): void {
    document.body.classList.toggle('reduced-motion', Storage.settings.reducedMotion);
  }

  private refreshBest(): void {
    const best = Math.max(Storage.getBest('classic'), Storage.getBest('zen'));
    this.startBest.textContent = best > 0 ? `🏆 Best: ${best}` : 'Set your first record!';
  }

  private syncSettings(): void {
    const s = Storage.settings;
    el<HTMLInputElement>('volume-slider').value = String(Math.round(s.volume * 100));
    el<HTMLInputElement>('mute-toggle').checked = s.muted;
    el<HTMLInputElement>('reduced-motion-toggle').checked = s.reducedMotion;
    el<HTMLInputElement>('haptics-toggle').checked = s.haptics;
  }
}
