import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ThinkingOrb from '@/renderer/components/ThinkingOrb';

type FakeContext = {
  setTransform: ReturnType<typeof vi.fn>;
  clearRect: ReturnType<typeof vi.fn>;
  beginPath: ReturnType<typeof vi.fn>;
  arc: ReturnType<typeof vi.fn>;
  fill: ReturnType<typeof vi.fn>;
  fillStyle: string;
  globalAlpha: number;
};

function createFakeContext(): FakeContext {
  return {
    setTransform: vi.fn(),
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillStyle: '',
    globalAlpha: 1,
  };
}

describe('ThinkingOrb', () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;

  let context: FakeContext;
  let getContext: ReturnType<typeof vi.fn>;
  let requestFrame: ReturnType<typeof vi.fn>;
  let cancelFrame: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    context = createFakeContext();
    getContext = vi.fn(() => context);
    HTMLCanvasElement.prototype.getContext = getContext as unknown as typeof originalGetContext;
    requestFrame = vi.fn(() => 1);
    cancelFrame = vi.fn();
    vi.stubGlobal('requestAnimationFrame', requestFrame);
    vi.stubGlobal('cancelAnimationFrame', cancelFrame);
    Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: 2 });
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    vi.unstubAllGlobals();
  });

  it('renders a decorative canvas sized for high-density displays', () => {
    const { container } = render(<ThinkingOrb state='thinking' size={20} dots={12} />);
    const canvas = container.querySelector('canvas');

    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(canvas).toHaveStyle({ width: '20px', height: '20px' });
    expect(canvas).toHaveAttribute('width', '40');
  });

  it('updates size and state without recreating the canvas engine', () => {
    const { container, rerender } = render(<ThinkingOrb state='thinking' size={16} dots={12} />);
    const canvas = container.querySelector('canvas');

    rerender(<ThinkingOrb state='searching' size={24} dots={12} />);

    expect(canvas).toHaveStyle({ width: '24px', height: '24px' });
    expect(canvas).toHaveAttribute('width', '48');
    expect(getContext).toHaveBeenCalledTimes(1);
  });

  it('cancels the animation frame when unmounted', () => {
    const { unmount } = render(<ThinkingOrb state='thinking' dots={12} />);

    unmount();

    expect(requestFrame).toHaveBeenCalledWith(expect.any(Function));
    expect(cancelFrame).toHaveBeenCalledWith(1);
  });

  it('mounts a completed orb without starting an animation loop', () => {
    render(<ThinkingOrb state='done' dots={12} />);

    expect(requestFrame).not.toHaveBeenCalled();
  });

  it('stays still under reduced motion until a state transition needs a short morph', () => {
    const { rerender } = render(<ThinkingOrb state='thinking' dots={12} reducedMotion />);

    expect(requestFrame).not.toHaveBeenCalled();

    rerender(<ThinkingOrb state='searching' dots={12} reducedMotion />);

    expect(requestFrame).toHaveBeenCalledTimes(1);
  });

  it('degrades to a no-op canvas when a 2D context is unavailable', () => {
    HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof originalGetContext;

    const { container } = render(<ThinkingOrb state='thinking' />);

    expect(container.querySelector('canvas')).toBeInTheDocument();
    expect(requestFrame).not.toHaveBeenCalled();
  });
});
