// The Home widget's foot on a running computer: "Programs: N running" is the link, and the "need a look" pill stands
// beside it, outside the link. Where the Programs page is not shown there is nothing to open: neither the link nor the
// pill shows (the pill never stands alone).
import { chooseComputer, fixtureWorld } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import strings from './strings.en.json';
import page from './page';

const hidden = vi.hoisted(() => new Set<string>());
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => (hidden.has(id) ? null : (kit.usePageLink as (id: string) => unknown)(id)) };
});
afterEach(() => hidden.clear());

const host = { ...page, load: () => import('./widget') };
const atlas = () => fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const attention = /need(s)? a look/;

describe('computers widget: the programs foot', () => {
  it('the link is the programs count; the pill stands outside it', async () => {
    await renderPage(host, {});
    await act(async () => { chooseComputer(atlas()); });
    const link = await screen.findByRole('link', { name: /^Programs: \d+ running$/ }, { timeout: 8000 });
    const pill = await screen.findByText(attention, undefined, { timeout: 8000 });
    expect(link.contains(pill)).toBe(false);
  }, 30000);

  it('a stopped computer: its programs are not read (its daemon answers nothing)', async () => {
    const fjord = fixtureWorld.computers.find((c) => c.name === 'fjord')!;
    const r = await renderPage(host, {});
    await act(async () => { chooseComputer(fjord); });
    await screen.findAllByText(fjord.name, undefined, { timeout: 8000 });
    await act(async () => { await new Promise((res) => setTimeout(res, 500)); });
    const read = r.queryClient.getQueryCache().getAll().filter((q) => {
      const k = JSON.stringify(q.queryKey);
      return k.includes('programs') && k.includes(fjord.id) && (q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle');
    });
    expect(read).toEqual([]);
  }, 30000);

  it('with the Programs page not shown, neither the link nor the pill shows', async () => {
    hidden.add('programs');
    const r = await renderPage(host, {});
    await act(async () => { chooseComputer(atlas()); });
    // The programs were read (the foot would show them now) before the foot is looked at.
    await waitFor(() => {
      expect(r.queryClient.getQueryCache().getAll().some((q) => JSON.stringify(q.queryKey).includes('programs') && q.state.dataUpdatedAt > 0)).toBe(true);
    }, { timeout: 8000 });
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.queryByRole('link', { name: /^Programs: / })).toBeNull();
    expect(screen.queryByText(attention)).toBeNull();
    expect(screen.queryByText(strings['widget.programsUnread'])).toBeNull();
  }, 30000);
});
