/**
 * @license
 * Copyright 2025 BBUI (bbui.dev)
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ProjectDetailDto } from '@/common/types/project';

const { panelCalls, projectGet, initExplorerRuntime } = vi.hoisted(() => ({
  panelCalls: [] as Array<{
    roots: unknown[];
    searchRoots: unknown[];
    searchPeNames: Record<string, string>;
  }>,
  projectGet: vi.fn(),
  initExplorerRuntime: vi.fn(() => ({})),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/renderer/pages/conversation/Preview', () => ({
  usePreviewContext: () => ({ openPreview: () => {} }),
}));

vi.mock('@/renderer/pages/conversation/explorer/monitorTransport', () => ({
  initExplorerRuntime: () => initExplorerRuntime(),
}));

vi.mock('@/common', () => ({
  ipcBridge: {
    project: {
      get: { invoke: (params: unknown) => projectGet(params) },
    },
  },
}));

vi.mock('@/renderer/pages/conversation/explorer/ExplorerPanel', () => ({
  ExplorerPanel: (props: { roots: unknown[]; searchRoots: unknown[]; searchPeNames: Record<string, string> }) => {
    panelCalls.push({
      roots: props.roots,
      searchRoots: props.searchRoots,
      searchPeNames: props.searchPeNames,
    });
    return <div data-testid='explorer-panel-probe' />;
  },
}));

import { ExplorerContainer } from '@/renderer/pages/conversation/explorer/ExplorerContainer';
import { resetExplorerStoreForTest } from '@/renderer/pages/conversation/explorer/explorerStore';

const detail = (): ProjectDetailDto => ({
  project_id: 'p1',
  name: 'Project',
  explorer: {
    workspace_pe_id: 'pe1',
    entries: [
      {
        pe_id: 'pe1',
        role: 'workspace',
        display_name: 'Project root',
        display_path: '/project',
        order_index: 0,
        runtime_status: 'available',
      },
    ],
  },
});

const createSwrProvider = () => new Map();

beforeEach(() => {
  panelCalls.length = 0;
  resetExplorerStoreForTest();
  localStorage.clear();
  projectGet.mockReset().mockResolvedValue(detail());
});

afterEach(() => cleanup());

describe('ExplorerContainer derived roots', () => {
  it('keeps roots stable across rerenders so the workspace is not reopened', async () => {
    const provider = createSwrProvider;
    const view = render(
      <SWRConfig value={{ provider, dedupingInterval: 60_000 }}>
        <ExplorerContainer projectId='p1' />
      </SWRConfig>
    );
    await waitFor(() => expect(panelCalls.length).toBeGreaterThan(0));

    const first = panelCalls[0]!;
    view.rerender(
      <SWRConfig value={{ provider, dedupingInterval: 60_000 }}>
        <ExplorerContainer projectId='p1' />
      </SWRConfig>
    );
    await waitFor(() => expect(panelCalls.length).toBeGreaterThan(1));

    const second = panelCalls[1]!;
    expect(second.roots).toBe(first.roots);
    expect(second.searchRoots).toBe(first.searchRoots);
    expect(second.searchPeNames).toBe(first.searchPeNames);
  });
});
