export type ThinkingOrbState = 'idle' | 'thinking' | 'searching' | 'listening' | 'done' | 'error';

export type ThinkingOrbLevel = number | { value: number };

export type ThinkingOrbOptions = {
  /** Visual state of the orb. Defaults to `idle`. */
  state?: ThinkingOrbState;
  /** Rendered edge length in CSS pixels. Defaults to `16`. */
  size?: number;
  /** Particle count. Defaults to `48` (tuned for 16-24px icons). */
  dots?: number;
  /** Particle diameter in CSS pixels. Derived from `size` when omitted. */
  dotSize?: number;
  /** Audio input level from `0` to `1`, used by the `listening` state. */
  level?: ThinkingOrbLevel;
  /** Push particles away from the pointer. Defaults to `false`. */
  interactive?: boolean;
  /** Overrides the OS reduced-motion preference. */
  reducedMotion?: boolean;
};

export type ThinkingOrbProps = ThinkingOrbOptions & {
  className?: string;
};

export type ThinkingOrbController = {
  update(options: ThinkingOrbOptions): void;
  destroy(): void;
};
