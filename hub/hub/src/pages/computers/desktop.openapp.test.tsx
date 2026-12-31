// Open an app in the Desktop tab's menu: the launcher lives on the Programs page, which acts on the current computer, so
// the computer whose desktop this is becomes current first. With the Programs page hidden there is nowhere to go.
// drawn: the press in the drawn menu has to change the current computer and the address together, in that order
import * as coreModule from '@core';
import type * as kitModule from '@kit';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { launchSearch } from '../apps/links';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import { resetDesktopSlotsForTests } from './parts/desktopSlots';
import strings from './strings.en.json';

const hidden = new Set<string>();
vi.mock('@kit', async (importOriginal) => {
  const orig = await importOriginal<typeof kitModule>();
  return {
    ...orig,
    usePageVisible: (id: string) => !hidden.has(id),
    usePageLink: (id: string) => (hidden.has(id) ? null : orig.usePageLink(id)),
  };
});
afterEach(() => {
  hidden.clear();
  resetDesktopSlotsForTests();
});

const PATH = '/computers?sel=atlas.00a1&tab=desktop';
const T = { timeout: 20000 };
const openMenu = async () => {
  const name = new RegExp(`^${strings['desktop.more'].replace('{{n}}', '\\d+')}`);
  await userEvent.click(await within(await findOpenedPlace(T)).findByRole('button', { name }, T));
};

describe('computers: Open an app from the Desktop tab', () => {
  it('makes this computer current, then opens the launcher', async () => {
    const r = await renderPage(page, { path: PATH, computer: false });
    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['prog.launchApp'] }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/programs'));
    // "Run a program", the one window that starts something on a computer (pages/apps/links.pure.ts), and nothing typed yet.
    expect(r.router.state.location.search).toEqual(launchSearch());
    expect(coreModule.rememberedComputerId()).toBe(coreModule.fixtureWorld.current.id);
  }, 40000);

  it('is not offered while this load hides the Programs page; Stop desktop stays', async () => {
    hidden.add('programs');
    await renderPage(page, { path: PATH });
    await openMenu();
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['desktop.stop']}`) })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: strings['prog.launchApp'] })).toBeNull();
  }, 40000);
});
