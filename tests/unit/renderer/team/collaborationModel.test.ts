/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import type { ITeamTaskItem } from '@/common/types/team/teamTypes';
import {
  buildCollaborationTimeline,
  groupCollaborationTimeline,
  isInternalTeamMessageText,
  type CollaborationConversationMessage,
} from '@/renderer/pages/team/Collaboration/collaborationModel';

const message = (overrides: Partial<CollaborationConversationMessage> = {}): CollaborationConversationMessage => ({
  id: 'm1',
  conversationId: 'conversation-1',
  authorId: 'leader',
  text: 'Working on it',
  createdAt: 1000,
  status: 'finish',
  ...overrides,
});

const task = (overrides: Partial<ITeamTaskItem> = {}): ITeamTaskItem => ({
  id: 'task-1',
  team_id: 'team-1',
  subject: 'Build the settings page',
  status: 'in_progress',
  owner: 'member',
  blocked_by: [],
  blocks: [],
  created_at: 2000,
  updated_at: 2000,
  ...overrides,
});

describe('buildCollaborationTimeline', () => {
  it('merges conversation messages and tasks into chronological order', () => {
    const items = buildCollaborationTimeline(
      [message({ id: 'later', createdAt: 3000 }), message({ id: 'first', createdAt: 1000 })],
      [task({ id: 'middle', created_at: 2000 })]
    );

    expect(items.map((item) => item.id)).toEqual(['first', 'middle', 'later']);
  });

  it('drops blank messages, internal setup prompts, and deleted tasks', () => {
    const items = buildCollaborationTimeline(
      [
        message({ id: 'blank', text: '   ' }),
        message({
          id: 'setup',
          text: 'You were manually added to this team. Read your mailbox and wait for instructions.',
        }),
        message({ id: 'visible', text: 'The settings page is ready for review.' }),
      ],
      [task({ id: 'gone', status: 'deleted' }), task({ id: 'done', status: 'completed' })]
    );

    expect(items.map((item) => item.id)).toEqual(['visible', 'done']);
  });

  it('returns an empty timeline when there is no conversation or task data', () => {
    expect(buildCollaborationTimeline([], [])).toEqual([]);
  });
});

describe('groupCollaborationTimeline', () => {
  it('groups consecutive messages from the same author inside five minutes', () => {
    const grouped = groupCollaborationTimeline(
      buildCollaborationTimeline(
        [message({ id: 'first', createdAt: 1000 }), message({ id: 'second', createdAt: 2000 })],
        []
      )
    );

    expect(grouped).toHaveLength(1);
    expect(grouped[0]?.kind === 'message-group' && grouped[0].messages.map((item) => item.id)).toEqual([
      'first',
      'second',
    ]);
  });

  it('starts a new group after five minutes or when the author changes', () => {
    const grouped = groupCollaborationTimeline(
      buildCollaborationTimeline(
        [
          message({ id: 'first', createdAt: 1000 }),
          message({ id: 'late', createdAt: 1000 + 5 * 60_000 }),
          message({
            id: 'other',
            createdAt: 1000 + 5 * 60_000 + 1,
            authorId: 'member',
          }),
        ],
        []
      )
    );

    expect(grouped).toHaveLength(3);
  });
});

describe('isInternalTeamMessageText', () => {
  it('keeps ordinary replies visible while filtering orchestration text', () => {
    expect(isInternalTeamMessageText('Implemented the settings page.')).toBe(false);
    expect(isInternalTeamMessageText('Ready, no task yet — standing by. Send me an assignment.')).toBe(true);
    expect(isInternalTeamMessageText('Call team_members to get the latest roster.')).toBe(true);
  });
});
