// Your computer under a theme's footprint: at xs and s the compact form (the computer and its state, then its
// main action), from the same reads. xs: a running computer's Terminal alone; s: each program, one line; a stopped one
// its Start. No footprint, or m: the full card (the launch strip and its foot).
import { chooseComputer, fixtureWorld } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderPage, screen } from '@app/testing';
import type { CardFootprint } from '@kit';
import strings from './strings.en.json';
import page from './page';

const fx = vi.hoisted(() => ({ fp: undefined as CardFootprint | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, useCardFootprint: () => fx.fp };
});
afterEach(() => {
  fx.fp = undefined;
});

const host = { ...page, load: () => import('./widget') };
const atlas = () => fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const fjord = () => fixtureWorld.computers.find((c) => c.name === 'fjord')!;
const WAIT = { timeout: 8000 };
const launchButtons = () => screen.queryAllByRole('button').filter((b) => ['program.terminal', 'program.screen', 'program.files', 'program.browser'].some((k) => b.textContent === strings[k as keyof typeof strings]));

describe('Your computer: the compact switch', () => {
  it('xs, running: name, state and Terminal alone; no launch strip, no foot', async () => {
    fx.fp = 'xs';
    await renderPage(host, {});
    await act(async () => { chooseComputer(atlas()); });
    await screen.findByRole('button', { name: strings['program.terminal'] }, WAIT);
    expect(document.querySelector('[data-compact="xs"]')).not.toBeNull();
    expect(launchButtons().map((b) => b.textContent)).toEqual([strings['program.terminal']]);
    expect(screen.queryByRole('link', { name: /^Programs: / })).toBeNull();
  }, 30000);

  it('s, running: each program, one line', async () => {
    fx.fp = 's';
    await renderPage(host, {});
    await act(async () => { chooseComputer(atlas()); });
    await screen.findByRole('button', { name: strings['program.terminal'] }, WAIT);
    expect(document.querySelector('[data-compact="s"]')).not.toBeNull();
    expect(launchButtons()).toHaveLength(4);
  }, 30000);

  it('xs, stopped: its Start (the main action), no program', async () => {
    fx.fp = 'xs';
    await renderPage(host, {});
    await act(async () => { chooseComputer(fjord()); });
    await screen.findAllByText(fjord().name, undefined, WAIT);
    expect(await screen.findByRole('button', { name: new RegExp(`^(${strings['menu.start']}|${strings['menu.resume']})$`) }, WAIT)).toBeTruthy();
    expect(launchButtons()).toHaveLength(0);
  }, 30000);

  it('no footprint, and m: the full card', async () => {
    for (const fp of [undefined, 'm'] as const) {
      fx.fp = fp;
      await renderPage(host, {});
      await act(async () => { chooseComputer(atlas()); });
      await screen.findByRole('link', { name: /^Programs: \d+ running$/ }, WAIT);
      expect(document.querySelector('[data-compact]')).toBeNull();
      cleanup();
    }
  }, 60000);
});
