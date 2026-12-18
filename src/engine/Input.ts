/**
 * Unifies pointer / touch / keyboard into a single "drop" action, plus a
 * separate "pause" action. Keeps the whole canvas as one big hit target.
 */
export interface InputHandlers {
  onDrop: () => void;
  onPause: () => void;
}

export class Input {
  private readonly cleanups: Array<() => void> = [];

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly handlers: InputHandlers,
  ) {}

  attach(): void {
    const drop = (e: Event) => {
      // Ignore taps that land on real buttons/links layered above the canvas.
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, a, input, select, label')) return;
      e.preventDefault();
      this.handlers.onDrop();
    };

    this.canvas.addEventListener('pointerdown', drop);
    this.cleanups.push(() => this.canvas.removeEventListener('pointerdown', drop));

    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.handlers.onDrop();
      } else if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        this.handlers.onPause();
      }
    };
    window.addEventListener('keydown', onKey);
    this.cleanups.push(() => window.removeEventListener('keydown', onKey));
  }

  detach(): void {
    for (const c of this.cleanups) c();
    this.cleanups.length = 0;
  }
}
