/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { TMessage } from '@/common/chat/chatLib';
import type { TeamAssistant } from '@/common/types/team/teamTypes';

const { loadMessagesMock, responseHandlers, userHandlers } = vi.hoisted(() => ({
  loadMessagesMock: vi.fn(),
  responseHandlers: [] as Array<(event: Record<string, unknown>) => void>,
  userHandlers: [] as Array<(event: Record<string, unknown>) => void>,
}));

vi.mock('@/common', () => ({
  ipcBridge: {
    conversation: {
      responseStream: {
        on: (handler: (event: Record<string, unknown>) => void) => {
          responseHandlers.push(handler);
          return () => {
            const index = responseHandlers.indexOf(handler);
            if (index >= 0) responseHandlers.splice(index, 1);
          };
        },
      },
      userCreated: {
        on: (handler: (event: Record<string, unknown>) => void) => {
          userHandlers.push(handler);
          return () => {
            const index = userHandlers.indexOf(handler);
            if (index >= 0) userHandlers.splice(index, 1);
          };
        },
      },
    },
  },
}));

vi.mock('@/renderer/pages/conversation/Messages/hooks', () => ({
  normalizeDbMessage: (message: TMessage) => message,
}));

vi.mock('@/renderer/utils/chat/messagePagination', () => ({
  loadLatestConversationMessages: loadMessagesMock,
}));

import { useCollaborationMessages } from '@/renderer/pages/team/Collaboration/useCollaborationMessages';

const assistant = (
  slot_id: string,
  conversation_id: string,
  assistant_name: string,
  role: 'leader' | 'teammate'
): TeamAssistant => ({
  slot_id,
  conversation_id,
  role,
  assistant_backend: role === 'leader' ? 'claude' : 'codex',
  assistant_name,
  status: 'idle',
  context_reset:
    role === 'leader'
      ? { supported: false, availability: 'leader_not_targetable' }
      : { supported: true, availability: 'ready' },
});

const assistants = [
  assistant('leader-slot', 'leader-conv', 'Claude Code', 'leader'),
  assistant('member-slot', 'member-conv', 'Codex', 'teammate'),
];

const textMessage = (
  id: string,
  conversation_id: string,
  content: string,
  position: 'left' | 'right',
  created_at: number
): TMessage => ({
  id,
  msg_id: id,
  conversation_id,
  type: 'text',
  position,
  status: 'finish',
  created_at,
  content: { content },
});

beforeEach(() => {
  vi.clearAllMocks();
  responseHandlers.length = 0;
  userHandlers.length = 0;
  loadMessagesMock.mockImplementation(async (conversationId: string) => {
    if (conversationId === 'leader-conv') {
      return {
        items: [
          textMessage('u1', conversationId, 'Build the settings page', 'right', 1000),
          textMessage('a1', conversationId, 'I have assigned the work.', 'left', 2000),
        ],
        has_more_before: false,
        has_more_after: false,
      };
    }
    return {
      items: [textMessage('a2', conversationId, 'The page is ready.', 'left', 3000)],
      has_more_before: false,
      has_more_after: false,
    };
  });
});

describe('useCollaborationMessages', () => {
  it('loads and attributes real messages from every assistant conversation', async () => {
    const { result } = renderHook(() => useCollaborationMessages(assistants));

    await waitFor(() => expect(result.current.messages).toHaveLength(3));

    expect(result.current.messages.map((message) => message.authorId)).toEqual(['user', 'leader-slot', 'member-slot']);
    expect(result.current.messages.map((message) => message.text)).toEqual([
      'Build the settings page',
      'I have assigned the work.',
      'The page is ready.',
    ]);
  });

  it('merges live streaming chunks into one assistant reply', async () => {
    loadMessagesMock.mockResolvedValue({ items: [], has_more_before: false, has_more_after: false });
    const { result } = renderHook(() => useCollaborationMessages(assistants));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      for (const handler of responseHandlers) {
        handler({
          type: 'text',
          data: 'Hel',
          msg_id: 'live-1',
          conversation_id: 'member-conv',
          position: 'left',
          created_at: 4000,
        });
        handler({
          type: 'text',
          data: 'lo',
          msg_id: 'live-1',
          conversation_id: 'member-conv',
          position: 'left',
          created_at: 4000,
        });
      }
    });

    await waitFor(() => expect(result.current.messages).toHaveLength(1));
    expect(result.current.messages[0]).toMatchObject({
      authorId: 'member-slot',
      text: 'Hello',
    });
  });

  it('shows a backend-confirmed user message through the normal userCreated event', async () => {
    loadMessagesMock.mockResolvedValue({ items: [], has_more_before: false, has_more_after: false });
    const { result } = renderHook(() => useCollaborationMessages(assistants));
    await waitFor(() => expect(result.current.isLoading).toBe(false));

    act(() => {
      for (const handler of userHandlers) {
        handler({
          conversation_id: 'leader-conv',
          msg_id: 'user-live-1',
          content: 'Try it again',
          status: 'finish',
          hidden: false,
          created_at: 5000,
        });
      }
    });

    await waitFor(() => expect(result.current.messages).toHaveLength(1));
    expect(result.current.messages[0]).toMatchObject({
      authorId: 'user',
      text: 'Try it again',
    });
  });

  it('keeps successful conversations visible when one conversation fails to load', async () => {
    loadMessagesMock.mockImplementation(async (conversationId: string) => {
      if (conversationId === 'leader-conv') throw new Error('leader unavailable');
      return {
        items: [textMessage('a2', conversationId, 'Still available', 'left', 3000)],
        has_more_before: false,
        has_more_after: false,
      };
    });

    const { result } = renderHook(() => useCollaborationMessages(assistants));

    await waitFor(() => expect(result.current.messages).toHaveLength(1));
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.messages[0]?.text).toBe('Still available');
  });
});
