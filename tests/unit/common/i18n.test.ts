/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, it, expect } from 'vitest';
import { normalizeLanguageCode, DEFAULT_LANGUAGE, SUPPORTED_LANGUAGES } from '@/common/config/i18n';

describe('i18n', () => {
  describe('supported languages', () => {
    it('ships only Chinese and English', () => {
      expect(SUPPORTED_LANGUAGES).toEqual(['zh-CN', 'en-US']);
    });
  });

  describe('normalizeLanguageCode', () => {
    it('passes through exact supported tags', () => {
      expect(normalizeLanguageCode('en-US')).toBe('en-US');
      expect(normalizeLanguageCode('zh-CN')).toBe('zh-CN');
    });

    it('normalizes underscores to hyphens', () => {
      expect(normalizeLanguageCode('en_US')).toBe('en-US');
      expect(normalizeLanguageCode('zh_CN')).toBe('zh-CN');
    });

    it('collapses every Chinese variant to zh-CN', () => {
      expect(normalizeLanguageCode('zh')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-HK')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-MO')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-Hant')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-Hant-HK')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-Hans-SG')).toBe('zh-CN');
      expect(normalizeLanguageCode('zh-TW')).toBe('zh-CN');
    });

    it('falls back to the default language for unsupported codes', () => {
      expect(normalizeLanguageCode('de-DE')).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode('ja')).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode('it')).toBe(DEFAULT_LANGUAGE);
      expect(normalizeLanguageCode('')).toBe(DEFAULT_LANGUAGE);
    });
  });
});
