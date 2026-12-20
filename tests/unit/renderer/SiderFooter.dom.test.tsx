/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => key,
  }),
}));

vi.mock('@arco-design/web-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@arco-design/web-react')>();
  return {
    ...actual,
    Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

import SiderFooter from '@/renderer/components/layout/Sider/SiderFooter';

const renderFooter = (isSettings: boolean) =>
  render(
    <SiderFooter
      isMobile={false}
      isSettings={isSettings}
      theme='light'
      siderTooltipProps={{}}
      onSettingsClick={vi.fn()}
      onThemeToggle={vi.fn()}
    />
  );

afterEach(() => cleanup());

describe('SiderFooter primary action', () => {
  it('keeps the back-to-chat action transparent at rest inside settings', () => {
    renderFooter(true);

    const action = screen.getByTestId('sider-primary-action');
    expect(action).not.toHaveClass('bg-fill-3');
    expect(action).toHaveClass('hover:bg-fill-3', 'active:bg-fill-4');
  });

  it('uses the same feedback treatment on the settings entry outside settings', () => {
    renderFooter(false);

    const action = screen.getByTestId('sider-primary-action');
    expect(action).not.toHaveClass('bg-fill-3');
    expect(action).toHaveClass('hover:bg-fill-3', 'active:bg-fill-4');
  });
});
