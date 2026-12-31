// Vitest: in Add a tile, each program's card has a picture of its own (Shot.tsx), and no two are the same.
import { bootFixtureCore, CoreQueryProvider } from '@core';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from '../computers';
import { Picker } from './Picker';
import strings from '../strings.en.json';

// A running computer's step also draws the apps launcher, which reads the page's router. These tests render the
// Picker alone and are about its own rows: the launcher never loads here (its place shows the loading rows).
vi.mock('../../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));

const S = strings as Record<string, string>;
const pc = (id: string, name: string) => ({ id, name, project_id: 'p1', server_name: 'n12', status: 'running' }) as BoardComputer;

const kitRows = async () => {
  render(
    <CoreQueryProvider>
      <Picker computers={[pc('c1', 'atlas')]} failed={false} onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} />
    </CoreQueryProvider>,
  );
  await userEvent.setup().click(screen.getByRole('row', { name: /atlas/ }));
  // The Hoody Kit card's tiles (its grid is named after the card).
  return within(screen.getByRole('grid', { name: S['picker.kit'] })).getAllByRole('row');
};

beforeEach(() => { bootFixtureCore({ rules: [] }); });
afterEach(() => { cleanup(); });

describe('Add a program: Kit tile icons', () => {
  it('every program has a picture of its own, no two the same', async () => {
    const rows = await kitRows();
    const svgs = rows.map((row) => row.querySelector('svg[viewBox="0 0 176 88"]')?.outerHTML ?? '');
    expect(svgs.length).toBeGreaterThan(6);
    expect(svgs.every((x) => x.includes('<path'))).toBe(true);
    expect(new Set(svgs).size).toBe(svgs.length);
  });
});
