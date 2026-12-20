/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useState } from 'react';

/**
 * Team view mode, remembered per team in localStorage.
 * - single: Grok Bot-style collaboration conversation (default).
 * - parallel: all member conversations side by side.
 * - board: existing read-only mailbox and task board.
 */
export type TeamViewMode = 'single' | 'parallel' | 'board';

const storageKey = (team_id: string): string => `team-view-mode-${team_id}`;

const readViewMode = (team_id: string): TeamViewMode => {
  try {
    const stored = localStorage.getItem(storageKey(team_id));
    if (stored === 'parallel') return 'parallel';
    if (stored === 'board' || stored === 'flow') return 'board'; // migrate legacy 'flow'
    return 'single';
  } catch {
    return 'single';
  }
};

export function useTeamViewMode(team_id: string): [TeamViewMode, (mode: TeamViewMode) => void] {
  const [viewMode, setViewModeState] = useState<TeamViewMode>(() => readViewMode(team_id));

  const setViewMode = useCallback(
    (mode: TeamViewMode) => {
      setViewModeState(mode);
      try {
        localStorage.setItem(storageKey(team_id), mode);
      } catch {
        // storage unavailable — 视图仍在内存生效
      }
    },
    [team_id]
  );

  return [viewMode, setViewMode];
}
