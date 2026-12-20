/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ITeamRunAck, ITeamTaskItem, TeamAssistant, TTeam } from '@/common/types/team/teamTypes';
import type { CollaborationConversationMessage } from '@/renderer/pages/team/Collaboration/collaborationModel';

const {
  sendMessageMock,
  messageErrorMock,
  feedState,
  conversationState,
  refreshMessagesMock,
  statusMap,
  leader,
  member,
  team,
} = vi.hoisted(() => {
  const leaderAssistant: TeamAssistant = {
    slot_id: 'leader-slot',
    conversation_id: 'leader-conversation',
    role: 'leader',
    assistant_backend: 'claude',
    assistant_name: 'Claude Code',
    status: 'idle',
    context_reset: { supported: false, availability: 'leader_not_targetable' },
  };
  const memberAssistant: TeamAssistant = {
    slot_id: 'member-slot',
    conversation_id: 'member-conversation',
    role: 'teammate',
    assistant_backend: 'codex',
    assistant_name: 'Codex',
    status: 'active',
    context_reset: { supported: true, availability: 'ready' },
  };
  const testTeam: TTeam = {
    id: 'team-1',
    user_id: 'user-1',
    name: 'Product Team',
    workspace: '/tmp/team',
    workspace_mode: 'shared',
    leader_assistant_id: leaderAssistant.slot_id,
    created_at: 1,
    updated_at: 1,
    assistants: [leaderAssistant, memberAssistant],
  };
  return {
    sendMessageMock: vi.fn(),
    messageErrorMock: vi.fn(),
    feedState: {
      tasks: [] as ITeamTaskItem[],
      isLoading: false,
      isLoadingMore: false,
      hasMore: false,
      loadMore: vi.fn(),
      error: null as unknown,
    },
    conversationState: {
      messages: [] as CollaborationConversationMessage[],
      isLoading: false,
      error: null as unknown,
    },
    refreshMessagesMock: vi.fn(),
    statusMap: new Map([
      [leaderAssistant.slot_id, { slot_id: leaderAssistant.slot_id, status: 'idle' as const }],
      [memberAssistant.slot_id, { slot_id: memberAssistant.slot_id, status: 'active' as const }],
    ]),
    leader: leaderAssistant,
    member: memberAssistant,
    team: testTeam,
  };
});

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@arco-design/web-react', async () => {
  const actual = await vi.importActual<typeof import('@arco-design/web-react')>('@arco-design/web-react');
  return {
    ...actual,
    Message: {
      ...actual.Message,
      error: messageErrorMock,
    },
  };
});

vi.mock('@/common', () => ({
  ipcBridge: {
    team: {
      sendMessage: { invoke: sendMessageMock },
    },
  },
}));

vi.mock('@/renderer/pages/team/activity/useTeamActivityFeed', () => ({
  useTeamActivityFeed: () => feedState,
}));

vi.mock('@/renderer/pages/team/Collaboration/useCollaborationMessages', () => ({
  useCollaborationMessages: () => ({
    ...conversationState,
    refresh: refreshMessagesMock,
  }),
}));

vi.mock('@/renderer/utils/model/agentLogo', () => ({
  useAgentLogos: () => ({}),
  resolveAgentAvatar: () => ({ kind: 'fallback', value: null }),
}));

vi.mock('@/renderer/components/Markdown', () => ({
  default: ({ children }: { children: string }) => <div>{children}</div>,
}));

vi.mock('@/renderer/pages/team/hooks/TeamTabsContext', () => ({
  useTeamTabs: () => ({
    assistants: [leader, member],
    statusMap,
    colorOf: (slotId: string | undefined) => (slotId === member.slot_id ? '#128b83' : '#4d6bf5'),
  }),
}));

import TeamCollaborationView from '@/renderer/pages/team/Collaboration';

const message = (overrides: Partial<CollaborationConversationMessage> = {}): CollaborationConversationMessage => ({
  id: 'm1',
  conversationId: leader.conversation_id,
  authorId: leader.slot_id,
  text: 'Codex is implementing the settings page.',
  createdAt: 1000,
  status: 'finish',
  ...overrides,
});

const task = (overrides: Partial<ITeamTaskItem> = {}): ITeamTaskItem => ({
  id: 'task-1',
  team_id: 'team-1',
  subject: 'Build the settings page',
  status: 'in_progress',
  owner: member.slot_id,
  blocked_by: [],
  blocks: [],
  created_at: 2000,
  updated_at: 2000,
  ...overrides,
});

const configureViewport = (viewport: HTMLElement, scrollTop: number) => {
  Object.defineProperties(viewport, {
    clientHeight: { configurable: true, value: 400 },
    scrollHeight: { configurable: true, value: 1200 },
  });
  viewport.scrollTop = scrollTop;
  fireEvent.scroll(viewport);
};

beforeEach(() => {
  vi.clearAllMocks();
  sendMessageMock.mockResolvedValue({} as ITeamRunAck);
  refreshMessagesMock.mockResolvedValue(undefined);
  conversationState.messages = [];
  conversationState.isLoading = false;
  conversationState.error = null;
  feedState.tasks = [];
  feedState.isLoading = false;
  feedState.isLoadingMore = false;
  feedState.hasMore = false;
  feedState.error = null;
});

afterEach(() => cleanup());

describe('TeamCollaborationView', () => {
  it('renders team messages and tasks as one conversation', () => {
    conversationState.messages = [message()];
    feedState.tasks = [task()];

    render(<TeamCollaborationView team={team} />);

    expect(screen.getByText('Codex is implementing the settings page.')).toBeInTheDocument();
    expect(screen.getByText('Build the settings page')).toBeInTheDocument();
    expect(screen.getByLabelText('team.collaboration.working_one')).toBeInTheDocument();
  });

  it('shows a focused empty state before the team has any activity', () => {
    render(<TeamCollaborationView team={team} />);

    expect(screen.getByTestId('team-collaboration-empty')).toHaveTextContent('team.collaboration.emptyDescription');
    expect(screen.getByPlaceholderText('team.collaboration.placeholder')).toBeInTheDocument();
  });

  it('keeps existing messages mounted while a refresh is loading', () => {
    conversationState.messages = [message()];
    const view = render(<TeamCollaborationView team={team} />);

    conversationState.isLoading = true;
    view.rerender(<TeamCollaborationView team={team} />);

    expect(screen.getByText('Codex is implementing the settings page.')).toBeInTheDocument();
  });

  it('returns to the bottom when the user sends a prompt from higher in history', async () => {
    const user = userEvent.setup();
    conversationState.messages = [message()];
    render(<TeamCollaborationView team={team} />);

    const viewport = screen.getByTestId('team-collaboration-scroll');
    configureViewport(viewport, 100);
    await user.type(screen.getByPlaceholderText('team.collaboration.placeholder'), 'Add a compact mode');
    await user.click(screen.getByRole('button', { name: 'team.collaboration.send' }));

    expect(viewport.scrollTop).toBe(1200);
  });

  it('does not pull the user down for a new message while they are reading history', () => {
    conversationState.messages = [message()];
    const view = render(<TeamCollaborationView team={team} />);
    const viewport = screen.getByTestId('team-collaboration-scroll');
    configureViewport(viewport, 100);

    conversationState.messages = [message(), message({ id: 'm2', text: 'A newer reply', createdAt: 4000 })];
    view.rerender(<TeamCollaborationView team={team} />);

    expect(viewport.scrollTop).toBe(100);
  });

  it('sends to the Leader and refreshes the real conversation timeline', async () => {
    const user = userEvent.setup();
    const onAck = vi.fn();
    refreshMessagesMock.mockImplementationOnce(async () => {
      conversationState.messages = [
        message({
          id: 'user-1',
          authorId: 'user',
          text: 'Add a compact mode',
          createdAt: 3000,
        }),
      ];
    });
    const view = render(<TeamCollaborationView team={team} onTeamRunAck={onAck} />);

    await user.type(screen.getByPlaceholderText('team.collaboration.placeholder'), 'Add a compact mode');
    await user.click(screen.getByRole('button', { name: 'team.collaboration.send' }));

    await waitFor(() => {
      expect(sendMessageMock).toHaveBeenCalledWith({
        team_id: team.id,
        input: 'Add a compact mode',
        files: [],
      });
    });
    expect(onAck).toHaveBeenCalled();
    expect(refreshMessagesMock).toHaveBeenCalled();
    view.rerender(<TeamCollaborationView team={team} onTeamRunAck={onAck} />);
    expect(screen.getByText('Add a compact mode')).toBeInTheDocument();
  });

  it('keeps the draft and reports an error when sending fails', async () => {
    const user = userEvent.setup();
    sendMessageMock.mockRejectedValueOnce(new Error('offline'));
    render(<TeamCollaborationView team={team} />);

    const input = screen.getByPlaceholderText('team.collaboration.placeholder');
    await user.type(input, 'Retry this request');
    await user.click(screen.getByRole('button', { name: 'team.collaboration.send' }));

    await waitFor(() => expect(messageErrorMock).toHaveBeenCalledWith('team.collaboration.sendFailed'));
    expect(input).toHaveValue('Retry this request');
  });
});
