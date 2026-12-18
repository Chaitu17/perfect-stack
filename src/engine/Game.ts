import { Loop } from '@/engine/Loop';
import { Renderer } from '@/engine/Renderer';
import { Input } from '@/engine/Input';
import type {
  Block,
  Debris,
  GameState,
  ModeId,
  MovingBlock,
  RunResult,
} from '@/engine/types';
import { AudioController } from '@/systems/Audio';
import { Storage } from '@/systems/Storage';
import { THEMES } from '@/systems/themes';
import { MODES, PERFECT_TOLERANCE } from '@/config/modes';

export interface GameCallbacks {
  onScore(score: number, combo: number): void;
  onPerfect(screenX: number, screenY: number, combo: number): void;
  onStateChange(state: GameState): void;
  onGameOver(result: RunResult): void;
}

const BLOCK_HEIGHT = 50;
const GRAVITY = 1400; // px/s^2
const DEBRIS_LIFESPAN = 1.6; // seconds
const SHAKE_DECAY = 6; // per second

/**
 * Central orchestrator + state machine. Physics runs on a fixed timestep
 * (frame-rate independent), rendering is DPR-aware, and all progress is
 * persisted through the Storage system.
 */
export class Game {
  private readonly loop: Loop;
  private readonly input: Input;

  private state: GameState = 'idle';
  private mode: ModeId = 'classic';

  private blocks: Block[] = [];
  private moving: MovingBlock | null = null;
  private debris: Debris[] = [];

  private score = 0;
  private combo = 0;
  private maxCombo = 0;
  private perfects = 0;
  private placements = 0;
  private closestMiss: number | null = null;
  private runStart = 0;

  private speed = 0; // px/s magnitude
  private dir = 1; // +1 right, -1 left
  private cameraY = 0;
  private targetCameraY = 0;
  private shake = 0;
  private dying = false; // brief window: block is tumbling off before Game Over

  private baseWidth = 260;

  constructor(
    private readonly renderer: Renderer,
    private readonly audio: AudioController,
    canvas: HTMLCanvasElement,
    private readonly cb: GameCallbacks,
  ) {
    this.loop = new Loop(
      (stepMs) => this.update(stepMs),
      () => this.render(),
    );
    this.input = new Input(canvas, {
      onDrop: () => this.handleDrop(),
      onPause: () => this.togglePause(),
    });
    this.input.attach();

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing' && !this.dying) this.pause();
    });
    this.onResize();
  }

  get currentState(): GameState {
    return this.state;
  }

  private onResize(): void {
    this.renderer.resize();
    this.baseWidth = Math.min(300, this.renderer.width * 0.4);
    // Keep the current frame looking correct while idle/paused.
    if (this.state !== 'playing') this.render();
  }

  private setState(next: GameState): void {
    this.state = next;
    this.cb.onStateChange(next);
  }

  // ── Lifecycle ────────────────────────────────────────────────

  start(mode: ModeId): void {
    this.mode = mode;
    this.reset();
    this.setState('playing');
    this.runStart = performance.now();
    this.spawnBlock();
    this.audio.resume();
    if (!this.loop.isRunning) this.loop.start();
  }

  private reset(): void {
    const cfg = MODES[this.mode];
    this.blocks = [];
    this.debris = [];
    this.moving = null;
    this.score = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.perfects = 0;
    this.placements = 0;
    this.closestMiss = null;
    this.speed = cfg.baseSpeed;
    this.dir = 1;
    this.cameraY = 0;
    this.targetCameraY = 0;
    this.shake = 0;
    this.dying = false;

    const x = (this.renderer.width - this.baseWidth) / 2;
    const y = this.renderer.height - 150;
    this.blocks.push({ x, y, width: this.baseWidth });
    this.cb.onScore(0, 0);
  }

  pause(): void {
    if (this.state !== 'playing' || this.dying) return;
    this.setState('paused');
  }

  resume(): void {
    if (this.state !== 'paused') return;
    this.setState('playing');
  }

  togglePause(): void {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  /** Return to the idle/home screen, clearing the run. */
  home(): void {
    this.reset();
    this.setState('idle');
    this.loop.stop();
    this.render();
  }

  destroy(): void {
    this.loop.stop();
    this.input.detach();
  }

  // ── Input ────────────────────────────────────────────────────

  private handleDrop(): void {
    if (this.state !== 'playing' || this.dying) return;
    if (this.moving) this.placeBlock();
  }

  /**
   * Horizontal travel limits for the moving block. The block must be able to
   * drift far enough to *completely* clear the tower on either side (with a
   * small visible margin) — that's what makes a full miss, and the resulting
   * game over, possible. Falls back to at least the full usable screen width.
   */
  private movementBounds(width: number): { minX: number; maxX: number } {
    const prev = this.blocks[this.blocks.length - 1];
    const margin = 44;
    const minX = Math.min(0, prev.x - width - margin);
    const maxX = Math.max(this.renderer.width - width, prev.x + prev.width + margin);
    return { minX, maxX };
  }

  private spawnBlock(): void {
    const prev = this.blocks[this.blocks.length - 1];
    const y = prev.y - BLOCK_HEIGHT;
    const width = prev.width;
    // Enter from the far side so the block sweeps all the way across the tower.
    const { minX, maxX } = this.movementBounds(width);
    const x = this.dir === 1 ? minX : maxX;
    this.moving = { x, y, width, vx: this.speed * this.dir };
  }

  private placeBlock(): void {
    if (!this.moving) return;
    const prev = this.blocks[this.blocks.length - 1];
    const cur = this.moving;
    const cfg = MODES[this.mode];

    const offset = cur.x - prev.x;
    const absOffset = Math.abs(offset);
    const overlap = cur.width - absOffset; // width still resting on the tower

    if (absOffset <= PERFECT_TOLERANCE) {
      // PERFECT — snap, reward, and regrow width (skillful forgiveness).
      cur.x = prev.x;
      const regrown = Math.min(this.baseWidth, cur.width + cfg.perfectRecovery);
      cur.width = regrown;
      this.combo += 1;
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.perfects += 1;
      this.audio.playPerfect(this.combo);
      this.shake = this.reducedMotion ? 0 : 4;
      const cx = cur.x + cur.width / 2;
      const cy = cur.y + this.cameraY;
      this.cb.onPerfect(cx, cy, this.combo);
      this.commitPlacement(cur);
    } else if (overlap > 0) {
      // TRIM — any overlap survives; shrink to it and drop the overhang.
      this.combo = 0;
      this.closestMiss =
        this.closestMiss === null ? absOffset : Math.min(this.closestMiss, absOffset);
      this.audio.playNote(this.score);

      const newWidth = overlap;
      let debrisX: number;
      if (offset > 0) {
        debrisX = cur.x + newWidth;
        // left edge stays at cur.x
      } else {
        debrisX = cur.x;
        cur.x = prev.x;
      }
      this.addDebris(debrisX, cur.y, absOffset, Math.sign(offset) * 60);
      cur.width = newWidth;
      this.commitPlacement(cur);
    } else {
      // COMPLETE MISS — no overlap at all: the block tumbles off the tower and
      // the run ends immediately (the panic factor).
      this.moving = null;
      this.addDebris(cur.x, cur.y, cur.width, Math.sign(offset || 1) * 160);

      if (cfg.canDie) {
        this.dying = true;
        this.shake = this.reducedMotion ? 0 : 6;
        this.audio.playGameOver();
        // Let the block visibly fall for a beat before the Game Over screen.
        window.setTimeout(() => {
          if (this.dying) this.endRun();
        }, 550);
        return;
      }
      // Relaxed modes: no death — just respawn without scoring.
      this.dir *= -1;
      this.spawnBlock();
      return;
    }

    this.score += 1;
    this.placements += 1;
    this.speed = Math.min(cfg.maxSpeed, cfg.baseSpeed + this.placements * cfg.speedPerPlacement);
    this.cb.onScore(this.score, this.combo);
    this.haptic();

    this.dir *= -1;
    this.spawnBlock();
  }

  private commitPlacement(cur: MovingBlock): void {
    this.blocks.push({ x: cur.x, y: cur.y, width: cur.width });
    const top = this.blocks[this.blocks.length - 1];
    const idealY = this.renderer.height * 0.6;
    if (top.y < idealY) this.targetCameraY = idealY - top.y;
    this.moving = null;
  }

  private addDebris(x: number, y: number, width: number, vx = 0): void {
    const palette = THEMES[Storage.settings.theme];
    const colorIdx = Math.abs(Math.round(y / BLOCK_HEIGHT)) % palette.blocks.length;
    this.debris.push({
      x,
      y,
      width,
      height: BLOCK_HEIGHT,
      color: palette.blocks[colorIdx],
      vx,
      vy: -60,
      rot: 0,
      vRot: (Math.random() - 0.5) * 6,
      life: 1,
    });
  }

  private endRun(): void {
    this.dying = false;
    const durationMs = performance.now() - this.runStart;
    const best = Storage.getBest(this.mode);
    const isNewBest = Storage.submitScore(this.mode, this.score);
    Storage.recordRun(this.placements, this.perfects, this.maxCombo, durationMs);

    const result: RunResult = {
      mode: this.mode,
      score: this.score,
      best: isNewBest ? this.score : best,
      isNewBest,
      maxCombo: this.maxCombo,
      perfects: this.perfects,
      closestMiss: this.closestMiss,
      durationMs,
    };
    this.setState('gameover');
    this.cb.onGameOver(result);
  }

  // ── Simulation ───────────────────────────────────────────────

  private update(stepMs: number): void {
    const dt = stepMs / 1000;

    if (this.state === 'playing' && !this.dying && this.moving) {
      const m = this.moving;
      m.x += m.vx * dt;
      const { minX, maxX } = this.movementBounds(m.width);
      if (m.x <= minX) {
        m.x = minX;
        this.dir = 1;
        m.vx = Math.abs(this.speed);
      } else if (m.x >= maxX) {
        m.x = maxX;
        this.dir = -1;
        m.vx = -Math.abs(this.speed);
      }
    }

    // Smooth camera (frame-rate independent exponential smoothing).
    this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, dt * 8);

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - SHAKE_DECAY * dt);
    }

    for (let i = this.debris.length - 1; i >= 0; i--) {
      const p = this.debris[i];
      p.vy += GRAVITY * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vRot * dt;
      p.life -= dt / DEBRIS_LIFESPAN;
      if (p.life <= 0 || p.y - this.cameraY > this.renderer.height + 200) {
        this.debris.splice(i, 1);
      }
    }
  }

  private render(): void {
    this.renderer.render({
      blocks: this.blocks,
      moving: this.moving,
      debris: this.debris,
      cameraY: this.cameraY,
      blockHeight: BLOCK_HEIGHT,
      palette: THEMES[Storage.settings.theme],
      shake: this.reducedMotion ? 0 : this.shake,
    });
  }

  // ── Helpers ──────────────────────────────────────────────────

  private get reducedMotion(): boolean {
    return Storage.settings.reducedMotion;
  }

  private haptic(): void {
    if (!Storage.settings.haptics) return;
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(8);
      } catch {
        /* ignore */
      }
    }
  }
}
