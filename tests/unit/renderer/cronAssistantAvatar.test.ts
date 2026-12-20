/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';
import {
  createBotAvatarValue,
  isBuiltinAvatarGalleryOption,
  parseBotAvatarValue,
  resolveAssistantAvatar,
} from '@/renderer/utils/model/assistantAvatar';

describe('resolveAssistantAvatar', () => {
  it('treats assistant avatar api routes as image sources', () => {
    expect(resolveAssistantAvatar('/api/assistants/custom-1/avatar')).toEqual({
      kind: 'image',
      value: '/api/assistants/custom-1/avatar',
    });
  });

  it('treats data urls as image sources', () => {
    expect(resolveAssistantAvatar('data:image/svg+xml;base64,PHN2Zy8+')).toEqual({
      kind: 'image',
      value: 'data:image/svg+xml;base64,PHN2Zy8+',
    });
  });

  it('does not derive avatar routes from local absolute assistant asset paths', () => {
    expect(resolveAssistantAvatar('/Users/demo/.bb/assistant-avatars/custom-1.jpg')).toEqual({
      kind: 'fallback',
    });
  });

  it('does not expose local absolute paths as image sources without an assistant id', () => {
    expect(resolveAssistantAvatar('/Users/demo/.bb/assistant-avatars/custom-1.jpg')).toEqual({
      kind: 'fallback',
    });
  });

  it('does not expose file urls as image sources without an assistant id', () => {
    expect(resolveAssistantAvatar('file:///Users/demo/.bb/assistant-avatars/custom-1.jpg')).toEqual({
      kind: 'fallback',
    });
  });

  it('keeps emoji avatars as emoji', () => {
    expect(resolveAssistantAvatar('🤖')).toEqual({
      kind: 'emoji',
      value: '🤖',
    });
  });

  it('keeps supported bot avatars as animated bot identities', () => {
    expect(resolveAssistantAvatar('bot:droid')).toEqual({
      kind: 'bot',
      value: 'droid',
    });
  });

  it('replaces the immutable BBUI Butler avatar route with the animated droid', () => {
    expect(resolveAssistantAvatar('/api/assistants/bb-assistant/avatar?v=123')).toEqual({
      kind: 'bot',
      value: 'droid',
    });
  });

  it('leaves the Buckyball builtin avatar unchanged', () => {
    expect(resolveAssistantAvatar('/api/assistants/buckyball/avatar?v=123')).toEqual({
      kind: 'image',
      value: '/api/assistants/buckyball/avatar?v=123',
    });
  });
});

describe('bot avatar values', () => {
  it('round-trips supported bot types', () => {
    expect(parseBotAvatarValue(createBotAvatarValue('ghost'))).toBe('ghost');
  });

  it('rejects unknown bot types', () => {
    expect(parseBotAvatarValue('bot:unknown')).toBeNull();
  });
});

describe('isBuiltinAvatarGalleryOption', () => {
  const imageRoute = '/api/assistants/demo/avatar';

  it('keeps image-backed builtin assistants such as Buckyball', () => {
    expect(
      isBuiltinAvatarGalleryOption({
        id: 'buckyball',
        source: 'builtin',
        avatar: imageRoute,
      })
    ).toBe(true);
  });

  it('excludes the BBUI Butler image from the builtin gallery', () => {
    expect(
      isBuiltinAvatarGalleryOption({
        id: 'bb-assistant',
        source: 'builtin',
        avatar: imageRoute,
      })
    ).toBe(false);
  });

  it('does not add user assistants or emoji avatars', () => {
    expect(
      isBuiltinAvatarGalleryOption({
        id: 'user-assistant',
        source: 'user',
        avatar: imageRoute,
      })
    ).toBe(false);
    expect(
      isBuiltinAvatarGalleryOption({
        id: 'emoji-builtin',
        source: 'builtin',
        avatar: '🤖',
      })
    ).toBe(false);
  });
});
