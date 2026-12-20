/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import type { ITeamTaskItem } from '@/common/types/team/teamTypes';

const MESSAGE_GROUP_WINDOW_MS = 5 * 60_000;
const INTERNAL_TEAM_MESSAGE_PATTERNS = [
  /you were manually added to this team/i,
  /read your mailbox and wait for instructions/i,
  /call team_members to get the latest roster/i,
  /ready,\s*no task yet/i,
  /standing by\.\s*send me an assignment/i,
] as const;

export type CollaborationConversationMessage = {
  id: string;
  conversationId: string;
  authorId: string;
  text: string;
  createdAt: number;
  status?: 'finish' | 'pending' | 'error' | 'work';
};

export type CollaborationMessageGroup = {
  kind: 'message-group';
  id: string;
  authorId: string;
  messages: CollaborationConversationMessage[];
};

export type CollaborationTaskEntry = {
  kind: 'task';
  id: string;
  task: ITeamTaskItem;
};

export type CollaborationTimelineEntry = CollaborationMessageGroup | CollaborationTaskEntry;

type CollaborationTimelineSource =
  | { kind: 'message'; id: string; createdAt: number; message: CollaborationConversationMessage }
  | { kind: 'task'; id: string; createdAt: number; task: ITeamTaskItem };

export function isInternalTeamMessageText(text: string): boolean {
  return INTERNAL_TEAM_MESSAGE_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Merge real conversation text messages with team tasks into one timeline.
 * Internal setup handshakes and deleted tasks stay out of the user-facing view.
 */
export function buildCollaborationTimeline(
  messages: readonly CollaborationConversationMessage[],
  tasks: readonly ITeamTaskItem[]
): CollaborationTimelineSource[] {
  const visibleMessages: CollaborationTimelineSource[] = messages
    .filter((message) => message.text.trim().length > 0 && !isInternalTeamMessageText(message.text))
    .map((message) => ({
      kind: 'message',
      id: message.id,
      createdAt: message.createdAt,
      message,
    }));
  const visibleTasks: CollaborationTimelineSource[] = tasks
    .filter((task) => task.status !== 'deleted')
    .map((task) => ({
      kind: 'task',
      id: task.id,
      createdAt: task.created_at,
      task,
    }));

  return [...visibleMessages, ...visibleTasks].toSorted((left, right) => {
    if (left.createdAt !== right.createdAt) return left.createdAt - right.createdAt;
    return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
  });
}

/**
 * Group consecutive messages from one author within a short window while
 * preserving task boundaries and original ordering.
 */
export function groupCollaborationTimeline(
  items: readonly CollaborationTimelineSource[]
): CollaborationTimelineEntry[] {
  const result: CollaborationTimelineEntry[] = [];
  for (const item of items) {
    if (item.kind === 'task') {
      result.push({ kind: 'task', id: item.id, task: item.task });
      continue;
    }

    const previous = result.at(-1);
    const currentMessage = item.message;
    if (
      previous?.kind === 'message-group' &&
      previous.authorId === currentMessage.authorId &&
      currentMessage.createdAt - previous.messages.at(-1)!.createdAt < MESSAGE_GROUP_WINDOW_MS
    ) {
      previous.messages.push(currentMessage);
    } else {
      result.push({
        kind: 'message-group',
        id: item.id,
        authorId: currentMessage.authorId,
        messages: [currentMessage],
      });
    }
  }
  return result;
}
