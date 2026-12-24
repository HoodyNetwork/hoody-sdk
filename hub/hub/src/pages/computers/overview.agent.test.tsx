// The Overview's Agent tile starts a conversation in the Hub's own AI page (New chat), never the agent's own page: it
// has no address actions (copy, QR, Put on Board), makes this computer current first when it is not (the AI page talks
// to the current computer's agent), and is left out while this load does not serve the AI page.
import * as coreModule from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as kitModule from '@kit';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { interpolate } from '@kit';
import page from './page';
import strings from './strings.en.json';

const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return { ...orig, usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)) };
});
const chosen: string[] = [];
vi.mock('@core', async (importOriginal) => {
  const orig = await importOriginal<typeof coreModule>();
  return {
    ...orig,
    chooseComputer: (c: Parameters<typeof orig.chooseComputer>[0]) => {
      chosen.push(c.id);
      return orig.chooseComputer(c);
    },
  };
});
afterEach(() => {
  hidden.clear();
  chosen.length = 0;
});

const PATH = '/computers?sel=atlas.00a1';
const atlas = coreModule.fixtureWorld.current;
const AGENT = new RegExp(`^${strings['use.agent.name']}\\s*${strings['use.agent.action']}`);
const terminalGroup = () =>
  screen.findByRole('group', { name: interpolate(strings['use.actions'], { what: strings['use.terminal.name'] }) }, { timeout: 20000 });

describe('computers: the Overview Agent tile', () => {
  it('opens New chat on this computer, made current first; no address actions', async () => {
    const r = await renderPage(page, { path: PATH, computer: false });
    await terminalGroup();
    expect(screen.queryByRole('group', { name: interpolate(strings['use.actions'], { what: strings['use.agent.name'] }) })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: AGENT }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/ai/new'));
    expect(chosen).toEqual([atlas.id]);
  }, 30000);

  it('on the current computer it opens New chat and chooses nothing', async () => {
    const r = await renderPage(page, { path: PATH });
    await terminalGroup();
    await userEvent.click(screen.getByRole('button', { name: AGENT }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/ai/new'));
    expect(chosen).toEqual([]);
  }, 30000);

  it('no Agent tile while this load does not serve the AI page', async () => {
    hidden.add('ai');
    await renderPage(page, { path: PATH });
    await terminalGroup();
    expect(screen.queryByRole('button', { name: AGENT })).toBeNull();
  }, 30000);
});
