import './style.css';

import { Game } from '@/engine/Game';
import { Renderer } from '@/engine/Renderer';
import { UI } from '@/ui/UI';
import { AudioController } from '@/systems/Audio';
import { Storage } from '@/systems/Storage';
import type { ModeId } from '@/engine/types';

function boot(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) throw new Error('Missing #game-canvas');

  const renderer = new Renderer(canvas);
  const audio = new AudioController();

  // Respect the OS "reduce motion" preference on first run.
  if (
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    !Storage.settings.reducedMotion
  ) {
    Storage.updateSettings({ reducedMotion: true });
  }

  let lastMode: ModeId = 'classic';

  // eslint-disable-next-line prefer-const
  let ui: UI;

  const game = new Game(renderer, audio, canvas, {
    onScore: (score, combo) => ui.setScore(score, combo),
    onPerfect: (x, y, combo) => ui.showPerfect(x, y, combo),
    onStateChange: (state) => ui.showState(state),
    onGameOver: (result) => ui.showGameOver(result),
  });

  ui = new UI({
    onStart: (mode) => {
      lastMode = mode;
      audio.resume();
      game.start(mode);
    },
    onRestart: () => {
      audio.resume();
      game.start(lastMode);
    },
    onHome: () => game.home(),
    onResume: () => game.resume(),
    onPause: () => game.pause(),
    onThemeChange: (theme) => Storage.updateSettings({ theme }),
    onVolume: (v) => {
      Storage.updateSettings({ volume: v, muted: v === 0 ? Storage.settings.muted : false });
      audio.applyVolume();
    },
    onToggleMute: () => {
      Storage.updateSettings({ muted: !Storage.settings.muted });
      audio.applyVolume();
    },
    onToggleReducedMotion: () =>
      Storage.updateSettings({ reducedMotion: !Storage.settings.reducedMotion }),
    onToggleHaptics: () => Storage.updateSettings({ haptics: !Storage.settings.haptics }),
    onResetData: () => {
      Storage.reset();
      audio.applyVolume();
    },
  });

  // Show the home screen initially.
  ui.showState('idle');

  // Register the service worker for offline / instant repeat loads.
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        /* offline support is best-effort */
      });
    });
  }
}

boot();
