import type { Block, Debris, MovingBlock } from '@/engine/types';
import type { ThemePalette } from '@/systems/themes';

export interface Scene {
  blocks: Block[];
  moving: MovingBlock | null;
  debris: Debris[];
  cameraY: number;
  blockHeight: number;
  palette: ThemePalette;
  shake: number; // px amplitude, 0 when disabled/idle
}

/**
 * DPR-aware Canvas2D renderer. The backing store is scaled by devicePixelRatio
 * (clamped to 2 for low-end GPUs) while all drawing happens in CSS pixels.
 */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  private cssWidth = 0;
  private cssHeight = 0;
  private dpr = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
  }

  get width(): number {
    return this.cssWidth;
  }
  get height(): number {
    return this.cssHeight;
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);
    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;
    // Draw in CSS pixels.
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  render(scene: Scene): void {
    const { ctx } = this;
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    ctx.save();
    const shakeX = scene.shake ? (Math.random() - 0.5) * scene.shake : 0;
    const shakeY = scene.shake ? (Math.random() - 0.5) * scene.shake : 0;
    ctx.translate(shakeX, scene.cameraY + shakeY);

    for (const block of scene.blocks) {
      if (block.y + scene.cameraY > this.cssHeight + 100) continue; // cull below
      this.drawBlock(block, scene.blockHeight, scene.palette);
    }

    if (scene.moving) {
      this.drawBlock(scene.moving, scene.blockHeight, scene.palette);
    }

    for (const p of scene.debris) {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x + p.width / 2, p.y + p.height / 2);
      ctx.rotate(p.rot);
      ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  private drawBlock(block: Block, bh: number, theme: ThemePalette): void {
    const { ctx } = this;
    const { x: bx, y: by, width: bw } = block;

    const colorIdx = Math.abs(Math.round(by / bh)) % theme.blocks.length;
    const baseColor = theme.blocks[colorIdx];

    ctx.shadowColor = 'rgba(0,0,0,0.35)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = baseColor;
    ctx.fillRect(bx, by, bw, bh);
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    // Floor divider + bottom ledge.
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(bx, by, bw, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(bx, by + bh - 5, bw, 5);

    // Windows.
    const winW = 14;
    const winH = bh * 0.45;
    const winY = by + bh * 0.18;
    const gap = 22;
    const startX = bx + 10;
    const endX = bx + bw - 10 - winW;

    for (let wx = startX; wx <= endX; wx += winW + gap) {
      const winColor = theme.windows[Math.floor((wx - bx) / (winW + gap)) % theme.windows.length];
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(wx - 1, winY - 1, winW + 2, winH + 2);

      ctx.fillStyle = winColor;
      if (theme.windowGlow) {
        ctx.shadowColor = winColor;
        ctx.shadowBlur = 8;
      }
      ctx.globalAlpha = 0.85;
      ctx.fillRect(wx, winY, winW, winH);
      ctx.globalAlpha = 1;
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;

      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillRect(wx + 1, winY + 1, winW * 0.4, winH * 0.3);
    }

    ctx.fillStyle = theme.trim;
    ctx.globalAlpha = 0.35;
    ctx.fillRect(bx, by + bh * 0.88, bw, 3);
    ctx.globalAlpha = 1;
  }
}
