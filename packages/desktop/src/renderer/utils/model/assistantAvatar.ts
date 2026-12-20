/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { resolveBackendAssetUrl } from '@/renderer/utils/platform';
import type { BotAvatarType } from 'bot-avatars';

export type AssistantAvatar =
  | { kind: 'bot'; value: BotAvatarType }
  | { kind: 'image'; value: string }
  | { kind: 'emoji'; value: string }
  | { kind: 'fallback' };

const BOT_AVATAR_PREFIX = 'bot:';
const BOT_AVATAR_TYPES = new Set<BotAvatarType>([
  'clover',
  'flower',
  'triangle',
  'square',
  'blob',
  'ghost',
  'circle',
  'drop',
  'star',
  'droid',
  'mech',
  'alien',
  'hexagon',
  'cat',
  'cloud',
  'pill',
  'pebble',
  'puddle',
]);

export function createBotAvatarValue(type: BotAvatarType): string {
  return `${BOT_AVATAR_PREFIX}${type}`;
}

export function parseBotAvatarValue(value: string | undefined): BotAvatarType | null {
  const normalized = value?.trim();
  if (!normalized?.startsWith(BOT_AVATAR_PREFIX)) return null;
  const type = normalized.slice(BOT_AVATAR_PREFIX.length) as BotAvatarType;
  return BOT_AVATAR_TYPES.has(type) ? type : null;
}

const EXCLUDED_BUILTIN_AVATAR_IDS = new Set(['bb-assistant']);
const BUILTIN_AVATAR_OVERRIDES: Record<string, BotAvatarType> = {
  'bb-assistant': 'droid',
};

/**
 * Built-in image gallery entries come from catalog assistants that ship an
 * image avatar. BBUI Butler is intentionally excluded because its slot is
 * replaced by the independent Bot Avatar gallery.
 */
export function isBuiltinAvatarGalleryOption(assistant: { id: string; source: string; avatar?: string }): boolean {
  return (
    assistant.source === 'builtin' &&
    !EXCLUDED_BUILTIN_AVATAR_IDS.has(assistant.id) &&
    Boolean(assistant.avatar?.startsWith('/api/assistants/'))
  );
}

export function isBackendRelativeAssetPath(value: string): boolean {
  return value.startsWith('/api/') || value.startsWith('/assets/');
}

export function isLikelyLocalFilePath(value: string): boolean {
  if (value.startsWith('file://')) return true;
  if (/^[A-Za-z]:[\\/]/.test(value)) return true;
  if (/^\/[A-Za-z]:[\\/]/.test(value)) return true;

  const unixLocalPathPrefixes = ['/Users/', '/home/', '/var/', '/tmp/', '/private/', '/Volumes/', '/mnt/'];
  return unixLocalPathPrefixes.some((prefix) => value.startsWith(prefix));
}

export function resolveAssistantAvatar(avatar: string | undefined): AssistantAvatar {
  const value = avatar?.trim();
  if (!value) return { kind: 'fallback' };

  const botAvatarType = parseBotAvatarValue(value);
  if (botAvatarType) {
    return { kind: 'bot', value: botAvatarType };
  }

  const builtinAvatarMatch = value.match(/^\/api\/assistants\/([^/?#]+)\/avatar(?:[?#]|$)/);
  const override = builtinAvatarMatch ? BUILTIN_AVATAR_OVERRIDES[builtinAvatarMatch[1]] : undefined;
  if (override) {
    return { kind: 'bot', value: override };
  }

  if (isLikelyLocalFilePath(value)) {
    return { kind: 'fallback' };
  }
  if (value.startsWith('/') && !isBackendRelativeAssetPath(value)) {
    return { kind: 'fallback' };
  }

  const resolved = resolveBackendAssetUrl(value) ?? value;
  const isImage = /\.(svg|png|jpe?g|webp|gif)$/i.test(resolved) || /^(https?:|data:|\/)/i.test(resolved);
  if (isImage) {
    return { kind: 'image', value: resolved };
  }

  return { kind: 'emoji', value };
}
