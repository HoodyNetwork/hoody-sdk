// New realm explains realms where it asks: what a realm is, what it costs, that a picked computer keeps its other realms; the
// results say a new computer needs a project when Get a computer is offered.
// The claims are written out here, never read from the strings table the page uses, so a wrong sentence fails.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, within } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import { create, formWindow, named, pick, T } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

// Pages this load hides, as the shell's PagesProvider would: useServedPageLink gives none.
const hiddenPages = new Set<string>();
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, useServedPageLink: (id: string) => (hiddenPages.has(id) ? null : (kit.useServedPageLink as (id: string) => unknown)(id)) };
});

const [ATLAS] = fixtureWorld.computers;
if (!ATLAS) throw new Error('fixture computers');

const SAYS = {
  what: 'A separate view of your account, with its own Bots and secrets.',
  cost: 'A realm is free. You pay only for computers.',
  keeps: 'They stay in their other realms too',
  newComputers: 'A new computer needs a project in this realm; New computer offers one.',
};

beforeEach(() => {
  resetRealmsWorld();
  hiddenPages.clear();
});

describe('realms: New realm explains realms', () => {
  it('the window says what a realm is, what it costs, and that computers keep their other realms', async () => {
    await renderPage(page, { path: '/realms/new' });
    const win = within(await formWindow());
    for (const says of [SAYS.what, SAYS.cost, SAYS.keeps]) expect(win.getByText(says)).toBeInTheDocument();
  });

  it('results that offer Get a computer say a new computer needs a project', async () => {
    await renderPage(page, { path: '/realms/new', state: 'computerRefused' });
    await named('Studio');
    await pick(ATLAS.name);
    await create();
    await screen.findByRole('button', { name: strings.get }, { timeout: T });
    expect(screen.getByText(SAYS.newComputers)).toBeInTheDocument();
  });

  it('with Computers not served here, the results offer no new computer', async () => {
    hiddenPages.add('computers');
    await renderPage(page, { path: '/realms/new', state: 'computerRefused' });
    await named('Studio');
    await pick(ATLAS.name);
    await create();
    // The results' recap is up (the same Facts the new-computers note would join).
    expect(await screen.findByText(strings['done.joined'], undefined, { timeout: T })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.get })).toBeNull();
    expect(screen.queryByText(SAYS.newComputers)).toBeNull();
  });
});
