import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { createThinkingOrb } from './thinkingOrbEngine';
import type { ThinkingOrbController, ThinkingOrbProps } from './types';

/**
 * Lightweight agent-status orb.
 *
 * The canvas is decorative: adjacent event text carries the accessible state,
 * so the orb stays out of the accessibility tree.
 */
const ThinkingOrb: React.FC<ThinkingOrbProps> = ({
  state = 'idle',
  size = 16,
  dots = 48,
  dotSize,
  level,
  interactive = false,
  reducedMotion,
  className,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controllerRef = useRef<ThinkingOrbController | null>(null);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const controller = createThinkingOrb(canvas, {
      state,
      size,
      dots,
      dotSize,
      level,
      interactive,
      reducedMotion,
    });
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
    // The engine is created once; option changes are forwarded by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    controllerRef.current?.update({
      state,
      size,
      dots,
      dotSize,
      level,
      interactive,
      reducedMotion,
    });
  }, [state, size, dots, dotSize, level, interactive, reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      aria-hidden='true'
      style={{ display: 'block', flexShrink: 0, width: size, height: size }}
    />
  );
};

export type { ThinkingOrbOptions, ThinkingOrbProps, ThinkingOrbState } from './types';
export default ThinkingOrb;
