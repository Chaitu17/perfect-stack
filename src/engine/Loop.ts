/**
 * Fixed-timestep game loop with interpolated rendering.
 *
 * Physics advances in constant `step` increments regardless of display refresh
 * rate, so the game feels identical on 60 Hz, 120 Hz and throttled low-end
 * devices. Rendering happens once per animation frame.
 */
export class Loop {
  private rafId = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  private readonly step: number; // ms

  constructor(
    private readonly update: (stepMs: number) => void,
    private readonly render: (alpha: number) => void,
    hz = 120,
  ) {
    this.step = 1000 / hz;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  get isRunning(): boolean {
    return this.running;
  }

  private frame = (now: number): void => {
    if (!this.running) return;

    let delta = now - this.last;
    this.last = now;
    // Guard against huge deltas after a tab switch to avoid a spiral of death.
    if (delta > 250) delta = 250;

    this.acc += delta;
    let guard = 0;
    while (this.acc >= this.step && guard < 300) {
      this.update(this.step);
      this.acc -= this.step;
      guard += 1;
    }

    this.render(this.acc / this.step);
    this.rafId = requestAnimationFrame(this.frame);
  };
}
