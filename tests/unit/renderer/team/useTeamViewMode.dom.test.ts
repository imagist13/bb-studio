/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */
import { act, renderHook } from '@testing-library/react';
import { beforeEach, expect, test } from 'vitest';
import { useTeamViewMode } from '@/renderer/pages/team/hooks/useTeamViewMode';

beforeEach(() => localStorage.clear());

test('migrates legacy "flow" stored value to "board"', () => {
  localStorage.setItem('team-view-mode-t1', 'flow');
  const { result } = renderHook(() => useTeamViewMode('t1'));
  expect(result.current[0]).toBe('board');
});

test('persists board selection', () => {
  const { result } = renderHook(() => useTeamViewMode('t1'));
  act(() => result.current[1]('board'));
  expect(localStorage.getItem('team-view-mode-t1')).toBe('board');
});

test('defaults to focused while preserving an explicit board selection', () => {
  const fresh = renderHook(() => useTeamViewMode('t1'));
  expect(fresh.result.current[0]).toBe('single');

  localStorage.setItem('team-view-mode-t1', 'board');
  const retained = renderHook(() => useTeamViewMode('t1'));
  expect(retained.result.current[0]).toBe('board');
});

test('keeps an explicit parallel selection as a secondary view', () => {
  localStorage.setItem('team-view-mode-t1', 'parallel');
  const { result } = renderHook(() => useTeamViewMode('t1'));
  expect(result.current[0]).toBe('parallel');
});
