/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { Button, Input, Message, Spin } from '@arco-design/web-react';
import { CheckSmall, Robot, Send } from '@icon-park/react';
import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ipcBridge } from '@/common';
import type { ITeamRunAck, ITeamTaskItem, TeamAssistant, TTeam } from '@/common/types/team/teamTypes';
import ThemedLogo from '@/renderer/components/agent/ThemedLogo';
import { BotAvatarVisual } from '@/renderer/components/agent/BotAvatarGallery';
import MarkdownView from '@/renderer/components/Markdown';
import { resolveAgentAvatar, useAgentLogos } from '@/renderer/utils/model/agentLogo';
import { ACTIVITY_USER_IDENTITY } from '../activity/activityTypes';
import { formatActivityTime } from '../activity/activityTime';
import { useTeamActivityFeed } from '../activity/useTeamActivityFeed';
import { useTeamTabs } from '../hooks/TeamTabsContext';
import {
  buildCollaborationTimeline,
  groupCollaborationTimeline,
  type CollaborationMessageGroup,
} from './collaborationModel';
import styles from './TeamCollaborationView.module.css';
import { useCollaborationMessages } from './useCollaborationMessages';

type Props = {
  team: TTeam;
  onTeamRunAck?: (ack: ITeamRunAck) => void;
};

const FOLLOW_BOTTOM_THRESHOLD_PX = 48;

const MemberAvatar: React.FC<{
  assistant?: TeamAssistant;
  name: string;
  color: string;
  className?: string;
}> = ({ assistant, name, color, className = '' }) => {
  const logos = useAgentLogos();
  const avatar = resolveAgentAvatar(logos, {
    icon: assistant?.icon,
    backend: assistant?.assistant_backend,
  });
  const fullBleed = assistant?.assistant_backend === 'bbrs';
  const isBotAvatar = avatar.kind === 'bot';
  return (
    <span
      className={`${isBotAvatar ? styles.botAvatar : styles.avatar} ${className} grid place-items-center`}
      style={{ '--member-color': color } as React.CSSProperties}
      aria-hidden='true'
      data-avatar-fit={fullBleed ? 'cover' : 'contain'}
    >
      {isBotAvatar ? (
        <BotAvatarVisual type={avatar.value} size={fullBleed ? 44 : 40} />
      ) : avatar.kind === 'image' ? (
        <ThemedLogo
          src={avatar.value}
          alt={name}
          className={
            fullBleed ? 'h-full w-full rounded-full object-cover' : 'h-18px w-18px rounded-full object-contain'
          }
        />
      ) : avatar.kind === 'emoji' ? (
        <span className='text-14px leading-none'>{avatar.value}</span>
      ) : (
        <Robot theme='outline' size='15' fill='currentColor' />
      )}
    </span>
  );
};

const AgentHeader: React.FC<{
  assistant?: TeamAssistant;
  name: string;
  color: string;
  role: string;
}> = ({ assistant, name, color, role }) => (
  <div className={styles.identity}>
    <MemberAvatar assistant={assistant} name={name} color={color} className={styles.identityAvatar} />
    <span className={styles.messageLabel}>
      {name}
      <span className={styles.messageRole}>{role}</span>
    </span>
  </div>
);

const MessageGroup: React.FC<{
  group: CollaborationMessageGroup;
  assistants: TeamAssistant[];
  nameOf: (slot_id: string | undefined) => string;
  colorOf: (slot_id: string | undefined) => string;
  roleOf: (assistant: TeamAssistant | undefined) => string;
}> = ({ group, assistants, nameOf, colorOf, roleOf }) => {
  const mine = group.authorId === ACTIVITY_USER_IDENTITY;
  const assistant = assistants.find((candidate) => candidate.slot_id === group.authorId);
  const authorName = nameOf(group.authorId);
  const color = colorOf(group.authorId);
  const markdown = group.messages.map((message) => message.text).join('\n\n');

  if (mine) {
    return (
      <div
        className={`${styles.messageGroup} ${styles.messageGroupMine}`}
        data-testid='team-collaboration-user-message'
      >
        {group.messages.map((message) => (
          <div key={message.id} className={styles.messageRow}>
            <div className={`${styles.bubble} ${styles.bubbleMine}`}>
              <p className={styles.bubbleText}>{message.text}</p>
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <article className={styles.messageGroup} data-testid='team-collaboration-message'>
      <AgentHeader assistant={assistant} name={authorName} color={color} role={roleOf(assistant)} />
      <div className={styles.agentContent}>
        <div className={styles.bubble}>
          <MarkdownView className={styles.markdown}>{markdown}</MarkdownView>
          <div className={styles.messageMeta}>
            <span>{formatActivityTime(group.messages.at(-1)!.createdAt).label}</span>
          </div>
        </div>
      </div>
    </article>
  );
};

const TaskGroup: React.FC<{
  task: ITeamTaskItem;
  assistants: TeamAssistant[];
  nameOf: (slot_id: string | undefined) => string;
  colorOf: (slot_id: string | undefined) => string;
  roleOf: (assistant: TeamAssistant | undefined) => string;
}> = ({ task, assistants, nameOf, colorOf, roleOf }) => {
  const { t } = useTranslation();
  const owner = assistants.find((assistant) => assistant.slot_id === task.owner);
  const ownerName = nameOf(task.owner);
  const color = colorOf(task.owner);

  return (
    <article className={styles.messageGroup} data-testid='team-collaboration-task'>
      <AgentHeader assistant={owner} name={ownerName} color={color} role={roleOf(owner)} />
      <div className={styles.agentContent}>
        <div className={styles.taskBubble}>
          <div className={styles.taskLine}>
            <CheckSmall theme='outline' size='13' fill='currentColor' />
            <span>{t(`team.activity.status.${task.status}`, { defaultValue: task.status })}</span>
          </div>
          <p className={styles.taskSubject}>{task.subject}</p>
          {task.description?.trim() && <p className={styles.taskDescription}>{task.description}</p>}
          <span className={styles.taskStatus}>{t('team.collaboration.taskAssignedTo', { name: ownerName })}</span>
        </div>
      </div>
    </article>
  );
};

const TeamCollaborationView: React.FC<Props> = ({ team, onTeamRunAck }) => {
  const { t } = useTranslation();
  const { assistants, colorOf, statusMap } = useTeamTabs();
  const {
    messages: conversationMessages,
    isLoading: messagesLoading,
    error: messagesError,
    refresh: refreshMessages,
  } = useCollaborationMessages(assistants);
  const { tasks, isLoading: tasksLoading, error: tasksError } = useTeamActivityFeed(team.id, true, 'desc', 'task');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const forceScrollToBottomRef = useRef(false);

  const timeline = useMemo(
    () => groupCollaborationTimeline(buildCollaborationTimeline(conversationMessages, tasks)),
    [conversationMessages, tasks]
  );
  const assistantBySlot = useMemo(
    () => new Map(assistants.map((assistant) => [assistant.slot_id, assistant])),
    [assistants]
  );
  const nameOf = useCallback(
    (slot_id: string | undefined): string => {
      if (!slot_id) return t('team.activity.fallbackLane');
      if (slot_id === ACTIVITY_USER_IDENTITY) return t('team.activity.userIdentity');
      return assistantBySlot.get(slot_id)?.assistant_name ?? slot_id;
    },
    [assistantBySlot, t]
  );
  const resolveColor = useCallback(
    (slot_id: string | undefined): string =>
      slot_id === ACTIVITY_USER_IDENTITY ? 'var(--text-secondary)' : colorOf(slot_id),
    [colorOf]
  );
  const roleOf = useCallback(
    (assistant: TeamAssistant | undefined): string =>
      assistant?.role === 'leader' ? t('team.collaboration.leaderRole') : t('team.collaboration.memberRole'),
    [t]
  );
  const workingAssistants = useMemo(
    () => assistants.filter((assistant) => (statusMap.get(assistant.slot_id)?.status ?? assistant.status) === 'active'),
    [assistants, statusMap]
  );
  const latestTimelineId = timeline.at(-1)?.id;
  const isLoading = messagesLoading || tasksLoading;
  const error = messagesError ?? tasksError;
  const hasThread = timeline.length > 0;
  const showInitialLoading = isLoading && !hasThread;

  const scrollToBottom = useCallback(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    viewport.scrollTop = viewport.scrollHeight;
    isNearBottomRef.current = true;
  }, []);

  const handleScroll = useCallback(() => {
    const viewport = scrollRef.current;
    if (!viewport) return;
    const distanceFromBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight;
    isNearBottomRef.current = distanceFromBottom <= FOLLOW_BOTTOM_THRESHOLD_PX;
  }, []);

  useLayoutEffect(() => {
    if (isLoading || !hasThread) return;
    if (!forceScrollToBottomRef.current && !isNearBottomRef.current) return;
    scrollToBottom();
    forceScrollToBottomRef.current = false;
  }, [hasThread, isLoading, latestTimelineId, scrollToBottom, workingAssistants.length]);

  const handleSubmit = useCallback(async () => {
    const input = draft.trim();
    if (!input || sending) return;
    forceScrollToBottomRef.current = true;
    scrollToBottom();
    setSending(true);
    try {
      const ack = await ipcBridge.team.sendMessage.invoke({ team_id: team.id, input, files: [] });
      onTeamRunAck?.(ack);
      setDraft('');
      await refreshMessages();
    } catch (sendError) {
      forceScrollToBottomRef.current = false;
      console.error('[TeamCollaborationView] send failed', sendError);
      Message.error(t('team.collaboration.sendFailed'));
    } finally {
      setSending(false);
    }
  }, [draft, onTeamRunAck, refreshMessages, scrollToBottom, sending, t, team.id]);

  return (
    <div className={`${styles.root} flex h-full min-h-0 w-full flex-col`} data-testid='team-collaboration-view'>
      <div className={`${styles.layout} min-h-0`}>
        <section className={styles.chatColumn}>
          <div
            ref={scrollRef}
            data-testid='team-collaboration-scroll'
            className={styles.scrollArea}
            onScroll={handleScroll}
          >
            <div className={styles.thread}>
              {showInitialLoading ? (
                <div className='flex h-260px items-center justify-center'>
                  <Spin />
                </div>
              ) : error && !hasThread ? (
                <div className='flex h-260px items-center justify-center text-13px text-[color:var(--text-secondary)]'>
                  {t('team.collaboration.loadFailed')}
                </div>
              ) : !hasThread ? (
                <div className={styles.empty} data-testid='team-collaboration-empty'>
                  <div className={styles.emptyAvatars}>
                    {assistants.slice(0, 3).map((assistant) => (
                      <MemberAvatar
                        key={assistant.slot_id}
                        assistant={assistant}
                        name={assistant.assistant_name}
                        color={colorOf(assistant.slot_id)}
                      />
                    ))}
                  </div>
                  <p className={styles.emptyText}>{t('team.collaboration.emptyDescription')}</p>
                </div>
              ) : (
                <>
                  {timeline.map((entry) =>
                    entry.kind === 'task' ? (
                      <TaskGroup
                        key={`task-${entry.id}`}
                        task={entry.task}
                        assistants={assistants}
                        nameOf={nameOf}
                        colorOf={resolveColor}
                        roleOf={roleOf}
                      />
                    ) : (
                      <MessageGroup
                        key={`message-${entry.id}`}
                        group={entry}
                        assistants={assistants}
                        nameOf={nameOf}
                        colorOf={resolveColor}
                        roleOf={roleOf}
                      />
                    )
                  )}

                  {workingAssistants.map((assistant) => {
                    const color = colorOf(assistant.slot_id);
                    return (
                      <div key={`working-${assistant.slot_id}`} className={styles.messageGroup}>
                        <AgentHeader
                          assistant={assistant}
                          name={assistant.assistant_name}
                          color={color}
                          role={roleOf(assistant)}
                        />
                        <div className={styles.agentContent}>
                          <div
                            className={`${styles.bubble} ${styles.typingBubble}`}
                            aria-label={t('team.collaboration.working_one', {
                              name: assistant.assistant_name,
                            })}
                          >
                            <span />
                            <span />
                            <span />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>

          <div className={styles.composerWrap}>
            <form
              className={styles.composerForm}
              onSubmit={(event) => {
                event.preventDefault();
                void handleSubmit();
              }}
            >
              <div className={styles.composer}>
                <Input.TextArea
                  className={styles.textarea}
                  value={draft}
                  onChange={setDraft}
                  autoSize={{ minRows: 1, maxRows: 7 }}
                  placeholder={t('team.collaboration.placeholder')}
                  aria-label={t('team.collaboration.placeholder')}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      void handleSubmit();
                    }
                  }}
                />
                <Button
                  className={styles.sendButton}
                  type='primary'
                  shape='circle'
                  htmlType='submit'
                  disabled={!draft.trim()}
                  loading={sending}
                  aria-label={t('team.collaboration.send')}
                  icon={<Send theme='outline' size='16' fill='currentColor' />}
                />
              </div>
            </form>
          </div>
        </section>
      </div>
    </div>
  );
};

export default TeamCollaborationView;
