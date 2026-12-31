// The Home widget on a computer made without the Hoody Kit: it has no programs, so the card says that in place of links
// that lead nowhere, in its full and its small form, and reads no programs. An answer without the field hides nothing.
import { answers, chooseComputer, containersRoute, reply, type FixtureRule } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen } from '@app/testing';
import type { CardFootprint } from '@kit';
import { computers } from './fixtures';
import strings from './strings.en.json';
import page from './page';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, useCardFootprint: () => fx.fp };
});

const host = { ...page, load: () => import('./widget') };
const atlas = computers.find((c) => c.name === 'atlas')!;
const WAIT = { timeout: 8000 };
const programButtons = () => screen.queryAllByRole('button').filter((b) => (['program.terminal', 'program.screen', 'program.files', 'program.browser'] as const).some((k) => b.textContent === strings[k]));

/** The list with atlas's own word on the Hoody Kit: false, or no such field. */
const listed = (kit: false | undefined): FixtureRule[] => [reply(containersRoute, () => answers.ok({ data: { computers: computers.map(({ hoody_kit, ...c }) => (c.id === atlas.id ? { ...c, ...(kit === undefined ? {} : { hoody_kit: kit }) } : { ...c, hoody_kit })) } }), { when: (r) => r.query.include_expired !== 'true' })];
afterEach(() => { fx.fp = undefined; });

describe('computers widget: made without the Hoody Kit', () => {
  it.each([undefined, 's', 'xs'] as const)('footprint %s: says why there are no programs, offers none and reads none', async (fp) => {
    fx.fp = fp;
    const r = await renderPage(host, { rules: listed(false) });
    await act(async () => { chooseComputer(atlas); });
    await screen.findByText(strings['widget.noKit'], undefined, WAIT);
    expect(programButtons()).toHaveLength(0);
    expect(screen.queryByRole('link', { name: /^Programs: / })).toBeNull();
    await new Promise((res) => setTimeout(res, 300));
    const ran = r.queryClient.getQueryCache().getAll().filter((q) => JSON.stringify(q.queryKey).includes('programs') && (q.state.dataUpdatedAt > 0 || q.state.errorUpdatedAt > 0 || q.state.fetchStatus !== 'idle'));
    expect(ran).toEqual([]);
  }, 30000);

  it('an answer without the field keeps the programs', async () => {
    await renderPage(host, { rules: listed(undefined) });
    await act(async () => { chooseComputer(atlas); });
    await screen.findByRole('link', { name: /^Programs: \d+ running$/ }, WAIT);
    expect(screen.queryByText(strings['widget.noKit'])).toBeNull();
  }, 30000);
});
