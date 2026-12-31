// An alias needs nothing running: the Ports & aliases tab's "Aliases and domains" section has its own Add a computer address,
// shown whatever the computer listens on (nothing, still loading, a failed read). It opens Computers' alias drawer with
// no port (links.alias without one: alias=new), where the person types any port. A port row's Add a computer address stays the
// shortcut for a port that listens now. A token without the alias permission gets neither.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { aliasRoutes, answers, computerRuntimeRoute, reply } from '@core';
import type * as Core from '@core';
import page from './page';
import strings from './strings.en.json';

// The tab as a terminal shows it: in the browser ?tab=ports leads to the computer's own place (portsMoved.test.tsx).
vi.mock('./portsMoved', () => ({ portsMoved: () => false }));

const caps = vi.hoisted(() => ({ aliases: true }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (cap: string) => (cap === 'resources.proxy_aliases' ? caps.aliases : core.useCan(cap)) };
});

const PATH = '/programs?tab=ports';
const aliasSection = async () => {
  const h = await screen.findByRole('heading', { name: strings['pa.aliases.title'] });
  return h.closest('section') as HTMLElement;
};
/** The section's own button: named exactly "Add a computer address" (a port row's is "Add a computer address for port N"). */
const sectionCreate = (sec: HTMLElement) => within(sec).queryByRole('button', { name: strings['pa.ports.alias'] });
const rowOffers = () => screen.queryAllByRole('button', { name: /^Add a computer address for port/ });

describe('Programs: Add a computer address without a listening port', () => {
  afterEach(() => {
    caps.aliases = true;
  });

  it('nothing listening and no alias yet: the section offers Add a computer address, and its empty text asks for no running port', async () => {
    const { router } = await renderPage(page, { state: 'ports-empty', path: PATH });
    expect(await screen.findByText(strings['pa.ports.empty'])).toBeInTheDocument();
    const sec = await aliasSection();
    expect(await within(sec).findByText(strings['pa.aliases.emptyBody'])).toBeInTheDocument();
    expect(strings['pa.aliases.emptyBody']).not.toMatch(/port above/);
    expect(rowOffers()).toEqual([]);
    const create = sectionCreate(sec);
    expect(create).not.toBeNull();
    await userEvent.click(create!);
    // Computers' alias drawer for this computer, with no port: the person types one there.
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
    const q = new URLSearchParams(router.state.location.search);
    expect(q.get('alias')).toBe('new');
    expect(String(q.get('sel'))).toMatch(/^[^.]+\.[0-9a-z]{12}$/i);
  });

  it('with ports listening the section button is there too, beside each port row\'s ⋯ menu', async () => {
    await renderPage(page, { path: PATH });
    await screen.findByRole('table', { name: strings['pa.aliases.title'] });
    expect(sectionCreate(await aliasSection())).not.toBeNull();
    const portsTable = await screen.findByRole('table', { name: strings['pa.ports.title'] });
    await userEvent.click(within(portsTable).getAllByRole('button', { name: 'Row actions' })[0]!);
    expect(within(await screen.findByRole('menu')).getByRole('menuitem', { name: /^Add a computer address for port/ })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
  });

  it('the listeners still loading or failed (aliases ready): the section still offers Add a computer address', async () => {
    for (const rule of [
      reply(computerRuntimeRoute, () => new Promise(() => {})),
      reply(computerRuntimeRoute, answers.refused(500, 'INTERNAL')),
    ]) {
      const view = await renderPage(page, { path: PATH, rules: [rule] });
      const sec = await aliasSection();
      await waitFor(() => expect(sectionCreate(sec)).not.toBeNull());
      view.unmount();
    }
  });

  it('the listeners still loading, or both reads failed: the section still offers it', async () => {
    for (const state of ['ports-loading', 'ports-error']) {
      const view = await renderPage(page, { state, path: PATH });
      const sec = await aliasSection();
      await waitFor(() => expect(sectionCreate(sec), state).not.toBeNull());
      view.unmount();
    }
  });

  it('the aliases still loading, or their read failed (listeners ready): the section still offers Add a computer address, enabled', async () => {
    for (const rule of [
      reply(aliasRoutes.list, () => new Promise(() => {})),
      reply(aliasRoutes.list, answers.refused(500, 'INTERNAL')),
    ]) {
      const view = await renderPage(page, { path: PATH, rules: [rule] });
      const sec = await aliasSection();
      await waitFor(() => expect(sectionCreate(sec)).not.toBeNull());
      expect(sectionCreate(sec)).not.toHaveAttribute('aria-disabled', 'true');
      view.unmount();
    }
  });

  it('a token without the alias permission: no Add a computer address anywhere on the tab', async () => {
    caps.aliases = false;
    await renderPage(page, { state: 'ports-empty', path: PATH });
    expect(await screen.findByText(strings['pa.aliases.lacks'])).toBeInTheDocument();
    expect(screen.queryAllByRole('button', { name: /^Add a computer address/ })).toEqual([]);
  });
});
