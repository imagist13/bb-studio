/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (_key: string, options?: { defaultValue?: string }) => options?.defaultValue ?? _key,
  }),
}));

import TeamViewToggle from '@/renderer/pages/team/components/TeamViewToggle';

afterEach(() => cleanup());

describe('TeamViewToggle', () => {
  it('promotes focus while keeping parallel and board available', () => {
    render(<TeamViewToggle value='single' onChange={vi.fn()} />);

    expect(screen.getByTestId('team-view-toggle-single')).toHaveAccessibleName('Focus');
    expect(screen.getByTestId('team-view-toggle-single')).toHaveAttribute('data-selected', 'true');
    expect(screen.getByTestId('team-view-toggle-parallel')).toHaveAccessibleName('Parallel');
    expect(screen.getByTestId('team-view-toggle-board')).toHaveAccessibleName('Board');
  });

  it('can still select the unchanged board view', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<TeamViewToggle value='single' onChange={onChange} />);

    await user.click(screen.getByTestId('team-view-toggle-board'));

    expect(onChange).toHaveBeenCalledWith('board');
  });
});
