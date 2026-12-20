/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ipcBridge } from '@/common';
import type { IMessageText, TMessage } from '@/common/chat/chatLib';
import { mergeTextMessageContent, preferTextMessageVersion, transformMessage } from '@/common/chat/chatLib';
import type { TeamAssistant } from '@/common/types/team/teamTypes';
import { normalizeDbMessage } from '@/renderer/pages/conversation/Messages/hooks';
import { loadLatestConversationMessages } from '@/renderer/utils/chat/messagePagination';
import { ACTIVITY_USER_IDENTITY } from '../activity/activityTypes';
import type { CollaborationConversationMessage } from './collaborationModel';

const HISTORY_LIMIT = 100;

const messageKey = (message: IMessageText): string => (message.msg_id ? `text:${message.msg_id}` : `id:${message.id}`);

const sortMessages = (messages: IMessageText[]): IMessageText[] =>
  messages.toSorted((left, right) => {
    const createdDelta = (left.created_at ?? 0) - (right.created_at ?? 0);
    return createdDelta !== 0 ? createdDelta : left.id.localeCompare(right.id);
  });

/**
 * Merge a historical page into live messages without duplicating rows that
 * share a stable msg_id.
 */
function mergeLoadedMessages(current: IMessageText[], loaded: IMessageText[]): IMessageText[] {
  const byKey = new Map<string, IMessageText>();
  for (const message of current) byKey.set(messageKey(message), message);
  for (const message of loaded) {
    const key = messageKey(message);
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, message);
      continue;
    }
    const preferred = preferTextMessageVersion(existing, message);
    byKey.set(key, {
      ...preferred,
      id: existing.id,
      created_at: existing.created_at ?? message.created_at,
    });
  }
  return sortMessages([...byKey.values()]);
}

function mergeLiveTextMessage(current: IMessageText[], incoming: IMessageText): IMessageText[] {
  if (!incoming.msg_id) return [...current, incoming];
  const index = current.findIndex((message) => message.msg_id === incoming.msg_id);
  if (index === -1) return [...current, incoming];

  const existing = current[index];
  const next = current.slice();
  next[index] = {
    ...existing,
    ...incoming,
    id: existing.id,
    content: mergeTextMessageContent(existing.content, incoming.content),
  };
  return next;
}

function isTextMessage(message: TMessage): message is IMessageText {
  return message.type === 'text' && !message.hidden;
}

export type CollaborationMessageState = {
  messages: CollaborationConversationMessage[];
  isLoading: boolean;
  error: unknown;
  refresh: () => Promise<void>;
};

/**
 * Project a team member's real conversation transcript into the unified team
 * timeline. Historical rows come from the normal message API; streaming updates
 * use the same WebSocket stream as the regular chat surface.
 */
export function useCollaborationMessages(assistants: TeamAssistant[]): CollaborationMessageState {
  const conversationKey = useMemo(
    () =>
      assistants
        .map((assistant) => assistant.conversation_id)
        .filter(Boolean)
        .toSorted()
        .join('|'),
    [assistants]
  );
  const conversationIds = useMemo(() => (conversationKey ? conversationKey.split('|') : []), [conversationKey]);
  const assistantByConversation = useMemo(
    () =>
      new Map(
        assistants
          .filter((assistant) => assistant.conversation_id)
          .map((assistant) => [assistant.conversation_id, assistant] as const)
      ),
    [assistants]
  );
  const activeConversationIds = useMemo(() => new Set(conversationIds), [conversationIds]);
  const [messagesByConversation, setMessagesByConversation] = useState<Record<string, IMessageText[]>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (conversationIds.length === 0) {
      setMessagesByConversation({});
      setError(null);
      return;
    }

    setIsLoading(true);
    const results = await Promise.allSettled(
      conversationIds.map(async (conversationId) => {
        const page = await loadLatestConversationMessages(conversationId, {
          limit: HISTORY_LIMIT,
          contentMode: 'compact',
        });
        return [conversationId, page.items.map(normalizeDbMessage).filter(isTextMessage)] as const;
      })
    );
    if (!mountedRef.current) return;

    const loadedByConversation: Record<string, IMessageText[]> = {};
    let firstError: unknown = null;
    for (const result of results) {
      if (result.status === 'fulfilled') {
        loadedByConversation[result.value[0]] = result.value[1];
      } else if (firstError == null) {
        firstError = result.reason;
      }
    }
    setMessagesByConversation((current) => {
      const next: Record<string, IMessageText[]> = { ...current };
      for (const conversationId of conversationIds) {
        next[conversationId] = mergeLoadedMessages(
          current[conversationId] ?? [],
          loadedByConversation[conversationId] ?? []
        );
      }
      return next;
    });
    setError(firstError);
    setIsLoading(false);
  }, [conversationIds]);

  useEffect(() => {
    setMessagesByConversation({});
    setError(null);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (activeConversationIds.size === 0) return;

    const removeResponseListener = ipcBridge.conversation.responseStream.on((event) => {
      if (
        !activeConversationIds.has(event.conversation_id) ||
        !['text', 'content', 'user_content'].includes(event.type)
      ) {
        return;
      }
      const transformed = transformMessage(event);
      if (!transformed || !isTextMessage(transformed)) return;
      setMessagesByConversation((current) => ({
        ...current,
        [event.conversation_id]: mergeLiveTextMessage(current[event.conversation_id] ?? [], transformed),
      }));
    });

    const removeUserListener = ipcBridge.conversation.userCreated.on((event) => {
      if (!activeConversationIds.has(event.conversation_id) || event.hidden) return;
      const incoming: IMessageText = {
        id: `user-${event.msg_id}`,
        msg_id: event.msg_id,
        conversation_id: event.conversation_id,
        type: 'text',
        position: 'right',
        status: event.status,
        created_at: event.created_at,
        content: { content: event.content },
      };
      setMessagesByConversation((current) => ({
        ...current,
        [event.conversation_id]: mergeLiveTextMessage(current[event.conversation_id] ?? [], incoming),
      }));
    });

    return () => {
      removeResponseListener();
      removeUserListener();
    };
  }, [activeConversationIds]);

  const messages = useMemo(() => {
    const projected: CollaborationConversationMessage[] = [];
    for (const [conversationId, conversationMessages] of Object.entries(messagesByConversation)) {
      const owner = assistantByConversation.get(conversationId);
      for (const message of conversationMessages) {
        const teammateMessage = message.content.teammateMessage === true;
        const senderConversationId = message.content.senderConversationId;
        const senderAssistant =
          (senderConversationId ? assistantByConversation.get(senderConversationId) : undefined) ??
          assistants.find(
            (assistant) =>
              assistant.assistant_name === message.content.senderName ||
              assistant.assistant_backend === message.content.senderAgentType
          );
        const authorId =
          teammateMessage && senderAssistant
            ? senderAssistant.slot_id
            : message.position === 'right'
              ? ACTIVITY_USER_IDENTITY
              : (owner?.slot_id ?? conversationId);
        projected.push({
          id: message.id,
          conversationId,
          authorId,
          text: message.content.content,
          createdAt: message.created_at ?? 0,
          status: message.status,
        });
      }
    }
    return projected;
  }, [assistantByConversation, assistants, messagesByConversation]);

  return { messages, isLoading, error, refresh };
}
