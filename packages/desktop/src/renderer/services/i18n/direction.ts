/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { normalizeLanguageCode } from '@/common/config/i18n';

/**
 * Apply the app language to <html>.
 *
 * Every language BBUI currently ships is left-to-right, but the direction is
 * still applied explicitly from the app language (never the host OS) so
 * direction and language can never disagree.
 *
 * `lang` drives spell-check, CJK glyph selection and assistive technology.
 */
export function applyDocumentDirection(language: string | undefined | null): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dir = 'ltr';
  if (language) {
    document.documentElement.lang = normalizeLanguageCode(language);
  }
}
