import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ConfigProvider } from '@arco-design/web-react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? _key,
  }),
}));

vi.mock('bot-avatars', async () => {
  const ReactModule = await import('react');
  const botTypes = ['clover', 'droid'] as const;
  const MockBotAvatar = ReactModule.forwardRef<HTMLCanvasElement, { type: string; 'aria-hidden'?: boolean }>(
    (props, ref) => <canvas ref={ref} data-bot-type={props.type} aria-hidden={props['aria-hidden']} />
  );

  return {
    BotAvatar: MockBotAvatar,
    botAvatarTypes: botTypes,
  };
});

import BotAvatarGallery from '@/renderer/components/agent/BotAvatarGallery';

describe('BotAvatarGallery', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders every catalog character and stores the selected animation token', () => {
    const onSelect = vi.fn();

    render(
      <ConfigProvider>
        <BotAvatarGallery onSelect={onSelect} />
      </ConfigProvider>
    );

    expect(screen.getByRole('button', { name: 'Clover' })).toBeTruthy();
    const droid = screen.getByRole('button', { name: 'Droid' });
    expect(droid.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(droid);

    expect(onSelect).toHaveBeenCalledWith('bot:droid');
  });

  it('does not mark an unknown bot token as selected', () => {
    const onSelect = vi.fn();

    render(
      <ConfigProvider>
        <BotAvatarGallery value='bot:unknown' onSelect={onSelect} />
      </ConfigProvider>
    );

    expect(screen.getByRole('button', { name: 'Clover' }).getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByRole('button', { name: 'Droid' }).getAttribute('aria-pressed')).toBe('false');
  });
});
