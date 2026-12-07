/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'vitest';

import { applyDocumentDirection } from '@/renderer/services/i18n/direction';

describe('applyDocumentDirection', () => {
  it('sets the app language on <html>', () => {
    applyDocumentDirection('zh-CN');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('zh-CN');
  });

  it('normalizes unsupported language tags to a shipped language', () => {
    applyDocumentDirection('ja-JP');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en-US');
  });

  it('keeps <html> left-to-right for every shipped language', () => {
    for (const lang of ['en-US', 'zh-CN']) {
      applyDocumentDirection(lang);
      expect(document.documentElement.dir).toBe('ltr');
    }
  });
});
