import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigProvider } from '@arco-design/web-react';
import EmojiPicker from '@/renderer/components/chat/EmojiPicker';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? key,
  }),
}));

vi.mock('@/renderer/components/agent/BotAvatarGallery', () => ({
  default: ({ onSelect }: { onSelect: (avatar: string) => void }) => (
    <button type='button' onClick={() => onSelect('bot:droid')}>
      Pick bot avatar
    </button>
  ),
}));

describe('EmojiPicker', () => {
  it('keeps builtin images first and returns the selected builtin avatar route', async () => {
    const onChange = vi.fn();

    render(
      <ConfigProvider>
        <EmojiPicker
          builtinAvatars={[
            {
              id: 'dashboard-creator',
              label: 'Dashboard Creator',
              src: '/api/assistants/dashboard-creator/avatar',
            },
          ]}
          onChange={onChange}
        >
          <button type='button'>Open picker</button>
        </EmojiPicker>
      </ConfigProvider>
    );

    fireEvent.click(screen.getByText('Open picker'));
    const tabs = screen.getAllByRole('tab');
    const tabTitles = tabs.map((tab) => tab.textContent);
    expect(tabTitles).toEqual(['👤 Built-in', 'Bot avatars', '🙂 Emoji']);

    fireEvent.click(tabs[0]!);
    fireEvent.click(screen.getByAltText('Dashboard Creator'));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('/api/assistants/dashboard-creator/avatar');
    });
  });

  it('selects an avatar from the independent bot gallery', async () => {
    const onChange = vi.fn();

    render(
      <ConfigProvider>
        <EmojiPicker onChange={onChange}>
          <button type='button'>Open picker</button>
        </EmojiPicker>
      </ConfigProvider>
    );

    fireEvent.click(screen.getByText('Open picker'));
    fireEvent.click(screen.getByText('Pick bot avatar'));

    await waitFor(() => {
      expect(onChange).toHaveBeenCalledWith('bot:droid');
    });
  });
});
