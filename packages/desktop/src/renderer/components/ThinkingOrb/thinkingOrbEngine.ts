/*!
 * Adapted from dissolve-ui@0.0.6 ThinkingOrb
 * MIT License
 *
 * Copyright (c) 2026 Rayan Selmi
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

import type { ThinkingOrbController, ThinkingOrbLevel, ThinkingOrbOptions, ThinkingOrbState } from './types';

type Rgb = [number, number, number];

type ResolvedOptions = {
  state: ThinkingOrbState;
  size: number;
  dots: number;
  dotSize: number | undefined;
  level: ThinkingOrbLevel | undefined;
  interactive: boolean;
  reducedMotion: boolean | undefined;
};

type Tween = {
  value: number;
  from: number;
  to: number;
  start: number;
  duration: number;
};

type Palette = {
  foreground: Rgb;
  success: Rgb;
  danger: Rgb;
};

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const MORPH_MS = 600;
const STAGGER_MS = 1.5;
const FALL_MS = 900;
const FLEE_DISTANCE = 40;
const RING_SPEEDS = [21e-4, -16e-4, 12e-4];
const RING_TILTS = [0, 1.05, -1.05];
const CHECK_POINTS: ReadonlyArray<readonly [number, number]> = [
  [-0.52, 0.02],
  [-0.16, 0.38],
  [0.56, -0.36],
];

const DEFAULT_SIZE = 16;
const DEFAULT_DOTS = 48;
const MIN_SIZE = 8;
const MAX_SIZE = 512;
const MAX_DOTS = 400;
const MIN_DOT_RADIUS = 0.5;
const REDUCED_MOTION_MS = 160;

function clamp(value: number, min = 0, max = 1): number {
  return value < min ? min : value > max ? max : value;
}

function positiveOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback;
}

function resolveOptions(raw: ThinkingOrbOptions): ResolvedOptions {
  const dotSize =
    typeof raw.dotSize === 'number' && Number.isFinite(raw.dotSize) && raw.dotSize > 0 ? raw.dotSize : undefined;

  return {
    state: raw.state ?? 'idle',
    size: clamp(positiveOr(raw.size, DEFAULT_SIZE), MIN_SIZE, MAX_SIZE),
    dots: Math.round(clamp(positiveOr(raw.dots, DEFAULT_DOTS), 1, MAX_DOTS)),
    dotSize,
    level: raw.level,
    interactive: raw.interactive ?? false,
    reducedMotion: raw.reducedMotion,
  };
}

function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const X = (t: number): number => ((ax * t + bx) * t + cx) * t;
  const dX = (t: number): number => (3 * ax * t + 2 * bx) * t + cx;
  const Y = (t: number): number => ((ay * t + by) * t + cy) * t;

  return (x: number): number => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const error = X(t) - x;
      const derivative = dX(t);
      if (Math.abs(error) < 1e-6 || Math.abs(derivative) < 1e-6) break;
      t -= error / derivative;
    }
    if (t < 0 || t > 1 || Math.abs(X(t) - x) > 1e-4) {
      let low = 0;
      let high = 1;
      t = x;
      for (let i = 0; i < 40; i++) {
        if (X(t) < x) low = t;
        else high = t;
        t = (low + high) / 2;
      }
    }
    return Y(t);
  };
}

const CALM = bezier(0.32, 0.72, 0, 1);

function createTween(value: number): Tween {
  return { value, from: value, to: value, start: 0, duration: 0 };
}

function sampleTween(tween: Tween, now: number): number {
  const progress = tween.duration <= 0 ? 1 : clamp((now - tween.start) / tween.duration);
  tween.value = tween.from + (tween.to - tween.from) * CALM(progress);
  return tween.value;
}

function tweenTo(tween: Tween, target: number, now: number, duration: number): void {
  tween.from = sampleTween(tween, now);
  tween.to = target;
  tween.start = now;
  tween.duration = duration;
}

function parseHexColor(digits: string): Rgb | null {
  const expanded =
    digits.length === 3 || digits.length === 4 ? [...digits].map((digit) => `${digit}${digit}`).join('') : digits;

  if (expanded.length !== 6 && expanded.length !== 8) return null;
  const red = Number.parseInt(expanded.slice(0, 2), 16);
  const green = Number.parseInt(expanded.slice(2, 4), 16);
  const blue = Number.parseInt(expanded.slice(4, 6), 16);
  if ([red, green, blue].some((channel) => Number.isNaN(channel))) return null;
  return [red / 255, green / 255, blue / 255];
}

function parseCssColor(raw: string): Rgb | null {
  const value = raw.trim();
  if (!value) return null;

  const hex = /^#([0-9a-f]{3,8})$/i.exec(value);
  if (hex) return parseHexColor(hex[1]);

  const rgb =
    /^rgba?\(\s*([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*,\s*|\s+)([\d.]+)(?:\s*(?:,|[/])\s*[\d.]+%?)?\s*\)$/i.exec(value);
  if (!rgb) return null;

  return [clamp(Number(rgb[1]) / 255), clamp(Number(rgb[2]) / 255), clamp(Number(rgb[3]) / 255)];
}

function readPalette(host: HTMLElement): Palette | null {
  const style = getComputedStyle(host);
  const foreground = parseCssColor(style.color);
  if (!foreground) return null;

  return {
    foreground,
    success: parseCssColor(style.getPropertyValue('--success')) ?? foreground,
    danger: parseCssColor(style.getPropertyValue('--danger')) ?? foreground,
  };
}

function lerpRgb(from: Rgb, to: Rgb, progress: number): Rgb {
  return [
    from[0] + (to[0] - from[0]) * progress,
    from[1] + (to[1] - from[1]) * progress,
    from[2] + (to[2] - from[2]) * progress,
  ];
}

function rgbString(color: Rgb): string {
  return `rgb(${color.map((channel) => Math.round(clamp(channel) * 255)).join(',')})`;
}

/**
 * Mounts the lean particle engine on an existing canvas.
 *
 * The engine owns drawing, animation scheduling, theme color refreshes and
 * cleanup. It returns a no-op controller when the canvas has no 2D context.
 */
export function createThinkingOrb(host: HTMLCanvasElement, initial: ThinkingOrbOptions = {}): ThinkingOrbController {
  let context: CanvasRenderingContext2D | null = null;
  try {
    context = host.getContext('2d', { alpha: true });
  } catch {
    context = null;
  }

  if (!context) {
    return { update: () => {}, destroy: () => {} };
  }

  const ctx = context;
  let rawOptions: ThinkingOrbOptions = { ...initial };
  let settings = resolveOptions(rawOptions);

  host.setAttribute('aria-hidden', 'true');

  let dpr = Math.min(2, window.devicePixelRatio || 1);
  let size = 0;
  let radius = 0;
  let dotRadius = 0;
  let count = 0;

  let randomA = new Float32Array(0);
  let randomB = new Float32Array(0);
  let fibonacci = new Float32Array(0);
  let checkShape = new Float32Array(0);
  let current = new Float32Array(0);
  let from = new Float32Array(0);
  let velocity = new Float32Array(0);
  let offset = new Float32Array(0);
  let offsetVelocity = new Float32Array(0);
  const targetPoint = new Float32Array(4);

  let shape: ThinkingOrbState = settings.state;
  let morphStart = -Infinity;
  let fallUntil = 0;
  let level = 0;
  let lastFrame = performance.now();
  const epoch = lastFrame;

  let pointer: { x: number; y: number } | null = null;
  let frame = 0;
  let destroyed = false;
  let onScreen = true;
  let colorsDirty = true;
  let palette: Palette | null = null;
  const okTween = createTween(shape === 'done' ? 1 : 0);
  const badTween = createTween(0);

  const motionQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  let mediaReduced = motionQuery?.matches ?? false;
  const prefersReduced = (options: ResolvedOptions): boolean => options.reducedMotion ?? mediaReduced;
  let reduced = prefersReduced(settings);

  const settledMorphStart = (): number => performance.now() - MORPH_MS - Math.max(0, count - 1) * STAGGER_MS;

  function layout(): void {
    size = settings.size;
    radius = size * 0.4;
    dotRadius = settings.dotSize !== undefined ? settings.dotSize / 2 : Math.max(MIN_DOT_RADIUS, size * 0.019);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    host.width = Math.max(1, Math.round(size * dpr));
    host.height = Math.max(1, Math.round(size * dpr));
    host.style.width = `${size}px`;
    host.style.height = `${size}px`;
  }

  function seed(): void {
    count = Math.max(1, Math.round(settings.dots));
    randomA = new Float32Array(count);
    randomB = new Float32Array(count);
    fibonacci = new Float32Array(count * 3);
    checkShape = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      randomA[i] = Math.random();
      randomB[i] = Math.random();
      const y = 1 - ((i + 0.5) / count) * 2;
      const ringRadius = Math.sqrt(1 - y * y);
      const theta = i * GOLDEN_ANGLE;
      fibonacci[i * 3] = Math.cos(theta) * ringRadius;
      fibonacci[i * 3 + 1] = y;
      fibonacci[i * 3 + 2] = Math.sin(theta) * ringRadius;
    }

    const segments: Array<{ ax: number; ay: number; bx: number; by: number; length: number }> = [];
    let totalLength = 0;
    for (let k = 0; k < CHECK_POINTS.length - 1; k++) {
      const [ax, ay] = CHECK_POINTS[k];
      const [bx, by] = CHECK_POINTS[k + 1];
      const length = Math.hypot(bx - ax, by - ay);
      segments.push({ ax, ay, bx, by, length });
      totalLength += length;
    }

    for (let i = 0; i < count; i++) {
      let distance = ((i + 0.5) / count) * totalLength;
      let segmentIndex = 0;
      while (segmentIndex < segments.length - 1 && distance > segments[segmentIndex].length) {
        distance -= segments[segmentIndex].length;
        segmentIndex++;
      }
      const segment = segments[segmentIndex];
      const progress = distance / segment.length;
      const normalX = -(segment.by - segment.ay) / segment.length;
      const normalY = (segment.bx - segment.ax) / segment.length;
      const jitter = (randomA[i] - 0.5) * 0.11;
      checkShape[i * 3] = segment.ax + (segment.bx - segment.ax) * progress + normalX * jitter;
      checkShape[i * 3 + 1] = segment.ay + (segment.by - segment.ay) * progress + normalY * jitter;
      checkShape[i * 3 + 2] = (randomB[i] - 0.5) * 0.5;
    }

    current = new Float32Array(count * 4);
    from = new Float32Array(count * 4);
    velocity = new Float32Array(count * 2);
    offset = new Float32Array(count * 2);
    offsetVelocity = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      current[i * 4] = fibonacci[i * 3];
      current[i * 4 + 1] = fibonacci[i * 3 + 1];
      current[i * 4 + 2] = fibonacci[i * 3 + 2];
      current[i * 4 + 3] = 1;
    }
    from.set(current);
  }

  function inputLevel(time: number): number {
    const raw = settings.level;
    if (raw === undefined) {
      return clamp(
        0.3 + 0.35 * Math.sin(time * 47e-4) * Math.sin(time * 13e-4 + 1) + 0.3 * Math.abs(Math.sin(time * 0.011))
      );
    }
    return clamp(typeof raw === 'number' ? raw : raw.value);
  }

  function target(state: ThinkingOrbState, index: number, time: number, out: Float32Array): void {
    let x: number;
    let y: number;
    let z: number;
    let alpha = 1;

    if (state === 'thinking') {
      const ring = index % 3;
      const angle = (((index / 3) | 0) / (count / 3)) * TAU + time * RING_SPEEDS[ring];
      const x0 = Math.cos(angle) * 0.95;
      const z0 = Math.sin(angle) * 0.95;
      const y1 = -z0 * Math.sin(0.45);
      const z1 = z0 * Math.cos(0.45);
      const tiltCos = Math.cos(RING_TILTS[ring]);
      const tiltSin = Math.sin(RING_TILTS[ring]);
      x = x0 * tiltCos - y1 * tiltSin;
      y = x0 * tiltSin + y1 * tiltCos;
      z = z1;
    } else if (state === 'searching') {
      const spreadRadius = 0.95 * Math.sqrt((index + 0.5) / count);
      const theta = index * GOLDEN_ANGLE;
      x = Math.cos(theta) * spreadRadius;
      y = Math.sin(theta) * spreadRadius;
      let delta = ((time / 1000) * TAU - theta) % TAU;
      if (delta < 0) delta += TAU;
      alpha = 0.3 + 0.7 * Math.exp(-delta * 1.4);
      z = alpha * 0.6 - 0.3;
    } else if (state === 'done') {
      x = checkShape[index * 3];
      y = checkShape[index * 3 + 1];
      z = checkShape[index * 3 + 2];
    } else {
      x = fibonacci[index * 3];
      y = fibonacci[index * 3 + 1];
      z = fibonacci[index * 3 + 2];
      let scale = 0.98 + 0.02 * Math.sin((time / 2400) * TAU);
      if (state === 'listening') {
        scale = (0.84 + level * 0.2) * (1 + 0.06 * level * Math.sin(y * 5 - time * 0.012));
      }
      x *= scale;
      y *= scale;
      z *= scale;
    }

    if (state !== 'done' && state !== 'searching' && state !== 'thinking') {
      const rotation = time * 4e-4;
      const cosRotation = Math.cos(rotation);
      const sinRotation = Math.sin(rotation);
      const rotatedX = x * cosRotation + z * sinRotation;
      const rotatedZ = -x * sinRotation + z * cosRotation;
      const cosTilt = Math.cos(0.3);
      const sinTilt = Math.sin(0.3);
      x = rotatedX;
      z = y * sinTilt + rotatedZ * cosTilt;
      y = y * cosTilt - rotatedZ * sinTilt;
    }

    out[0] = x;
    out[1] = y;
    out[2] = z;
    out[3] = alpha;
  }

  function transitionEnd(): number {
    if (reduced) return morphStart + REDUCED_MOTION_MS;
    return morphStart + MORPH_MS + Math.max(0, count - 1) * STAGGER_MS + 32;
  }

  function needsMoreFrames(now: number): boolean {
    if (shape === 'done') return now < transitionEnd();
    if (shape === 'error') return !reduced || now < transitionEnd();
    if (reduced) return now < morphStart + REDUCED_MOTION_MS;
    return true;
  }

  function go(next: ThinkingOrbState, now: number): void {
    if (next === shape && next !== 'error') return;
    from.set(current);
    shape = next;
    morphStart = now;
    tweenTo(okTween, next === 'done' ? 1 : 0, now, 600);

    if (next === 'error') {
      tweenTo(badTween, 1, now, 150);
      for (let i = 0; i < count; i++) {
        velocity[i * 2] = (randomA[i] - 0.5) * 0.7;
        velocity[i * 2 + 1] = -randomB[i] * 0.6;
      }
      fallUntil = now + (reduced ? 0 : FALL_MS);
    } else {
      tweenTo(badTween, 0, now, 500);
      fallUntil = 0;
    }
    kick();
  }

  function draw(now: number): void {
    const delta = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const time = reduced ? 0 : now - epoch;
    level += (inputLevel(time) - level) * (reduced ? 1 : 0.15);

    if (shape === 'error' && fallUntil !== 0 && (reduced || now >= fallUntil)) {
      fallUntil = 0;
      go('idle', now);
    }

    if (colorsDirty || !palette) {
      palette = readPalette(host);
      colorsDirty = false;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size, size);
    if (!palette) return;

    const ok = sampleTween(okTween, now);
    const bad = sampleTween(badTween, now);
    const color = lerpRgb(lerpRgb(palette.foreground, palette.success, ok), palette.danger, bad);
    ctx.fillStyle = rgbString(color);

    const falling = shape === 'error' && fallUntil !== 0;
    const flee = settings.interactive && !reduced ? pointer : null;
    const duration = reduced ? 150 : MORPH_MS;
    const stagger = reduced ? 0 : STAGGER_MS;

    for (let i = 0; i < count; i++) {
      const index = i * 4;
      if (falling) {
        velocity[i * 2 + 1] += 4.2 * delta;
        current[index] += velocity[i * 2] * delta;
        current[index + 1] += velocity[i * 2 + 1] * delta;
        if (current[index + 1] > 1.05) {
          current[index + 1] = 1.05;
          velocity[i * 2 + 1] *= -0.28;
          velocity[i * 2] *= 0.7;
        }
      } else {
        target(shape, i, time, targetPoint);
        const progress = CALM(clamp((now - morphStart - i * stagger) / duration));
        for (let channel = 0; channel < 4; channel++) {
          current[index + channel] = from[index + channel] + (targetPoint[channel] - from[index + channel]) * progress;
        }
      }

      let px = size / 2 + current[index] * radius;
      let py = size / 2 + current[index + 1] * radius;
      let forceX = 0;
      let forceY = 0;

      if (flee) {
        const dx = px - flee.x;
        const dy = py - flee.y;
        const distance = Math.hypot(dx, dy);
        if (distance < FLEE_DISTANCE && distance > 0.01) {
          const strength = (FLEE_DISTANCE - distance) * 0.8;
          forceX = (dx / distance) * strength;
          forceY = (dy / distance) * strength;
        }
      }

      if (settings.interactive) {
        for (let channel = 0; channel < 2; channel++) {
          const offsetIndex = i * 2 + channel;
          const force = channel === 0 ? forceX : forceY;
          if (reduced) {
            offsetVelocity[offsetIndex] = 0;
            offset[offsetIndex] = 0;
          } else {
            offsetVelocity[offsetIndex] +=
              (260 * (force - offset[offsetIndex]) - 22 * offsetVelocity[offsetIndex]) * delta;
            offset[offsetIndex] += offsetVelocity[offsetIndex] * delta;
          }
        }
      }

      px += offset[i * 2];
      py += offset[i * 2 + 1];

      const depth = clamp((current[index + 2] + 1) / 2);
      ctx.globalAlpha = (0.38 + 0.62 * depth) * current[index + 3];
      ctx.beginPath();
      ctx.arc(px, py, dotRadius * (0.8 + 0.4 * depth), 0, TAU);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }

  function tick(now: number): void {
    frame = 0;
    if (destroyed || !onScreen) return;

    const nextDpr = Math.min(2, window.devicePixelRatio || 1);
    if (nextDpr !== dpr) layout();

    draw(now);
    if (needsMoreFrames(now) && frame === 0) {
      frame = requestAnimationFrame(tick);
    }
  }

  function kick(): void {
    if (destroyed || frame !== 0 || !onScreen) return;
    frame = requestAnimationFrame(tick);
  }

  function stop(): void {
    if (frame !== 0) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function localPoint(event: PointerEvent): { x: number; y: number } {
    const rect = host.getBoundingClientRect();
    const scale = rect.width / size || 1;
    return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
  }

  const onPointerMove = (event: PointerEvent): void => {
    if (!settings.interactive) return;
    pointer = localPoint(event);
    kick();
  };
  const onPointerLeave = (): void => {
    pointer = null;
    kick();
  };
  const onPointerUp = (event: PointerEvent): void => {
    if (event.pointerType !== 'mouse') onPointerLeave();
  };

  host.addEventListener('pointermove', onPointerMove);
  host.addEventListener('pointerdown', onPointerMove);
  host.addEventListener('pointerleave', onPointerLeave);
  host.addEventListener('pointerup', onPointerUp);
  host.addEventListener('pointercancel', onPointerLeave);

  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(([entry]) => {
      onScreen = entry?.isIntersecting ?? true;
      if (onScreen) kick();
      else stop();
    });
    intersectionObserver.observe(host);
  }

  let themeObserver: MutationObserver | null = null;
  if (typeof MutationObserver !== 'undefined' && typeof document !== 'undefined') {
    themeObserver = new MutationObserver(() => {
      colorsDirty = true;
      kick();
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-theme', 'style'],
    });
  }

  const schemeQuery =
    typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  const onSchemeChange = (): void => {
    colorsDirty = true;
    kick();
  };
  schemeQuery?.addEventListener?.('change', onSchemeChange);

  const onMotionChange = (): void => {
    const next = prefersReduced(settings);
    if (next === reduced) return;
    reduced = next;
    if (reduced) morphStart = performance.now();
    kick();
  };
  motionQuery?.addEventListener?.('change', onMotionChange);

  layout();
  seed();
  shape = settings.state === 'error' ? 'idle' : settings.state;
  morphStart = settledMorphStart();
  if (shape === 'done') {
    okTween.value = 1;
    okTween.from = 1;
    okTween.to = 1;
  }
  const start = performance.now();
  draw(start);
  if (settings.state === 'error') go('error', start);
  // A completed orb mounts already settled and stays static; state updates to
  // `done` still animate because `go()` schedules the morph itself.
  if (shape !== 'done' && needsMoreFrames(performance.now())) kick();

  return {
    update(next: ThinkingOrbOptions): void {
      if (destroyed) return;

      const previous = settings;
      rawOptions = { ...rawOptions, ...next };
      settings = resolveOptions(rawOptions);

      if (previous.size !== settings.size || previous.dotSize !== settings.dotSize) layout();
      if (previous.dots !== settings.dots) {
        seed();
        morphStart = settledMorphStart();
      }
      if (previous.interactive && !settings.interactive) {
        pointer = null;
        offset.fill(0);
        offsetVelocity.fill(0);
      }
      if (previous.reducedMotion !== settings.reducedMotion) {
        reduced = prefersReduced(settings);
      }
      if (previous.state !== settings.state) {
        go(settings.state, performance.now());
      }
      const changed =
        previous.state !== settings.state ||
        previous.size !== settings.size ||
        previous.dots !== settings.dots ||
        previous.dotSize !== settings.dotSize ||
        previous.interactive !== settings.interactive ||
        previous.reducedMotion !== settings.reducedMotion;
      if (changed) {
        colorsDirty = true;
        kick();
      }
    },
    destroy(): void {
      if (destroyed) return;
      destroyed = true;
      stop();
      intersectionObserver?.disconnect();
      themeObserver?.disconnect();
      schemeQuery?.removeEventListener?.('change', onSchemeChange);
      motionQuery?.removeEventListener?.('change', onMotionChange);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerdown', onPointerMove);
      host.removeEventListener('pointerleave', onPointerLeave);
      host.removeEventListener('pointerup', onPointerUp);
      host.removeEventListener('pointercancel', onPointerLeave);
    },
  };
}
