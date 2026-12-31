// What a computer's page offers that works on the current computer (Run a program, a program's own page, an app on its
// desktop; the terminal's half is overview.agent.term.test.tsx): outside the realm chosen at the top the computer can't become the current one, so the page
// behind the press would open on another computer. There the press is off and says why; in its own realm it opens there.
import { chooseComputer, fixtureWorld, rememberedComputerId } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import { unfoldedRow } from './place.testing';
import place from './parts/inside/programs/strings.en.json';
import { resetDesktopSlotsForTests } from './parts/desktopSlots';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => resetDesktopSlotsForTests());

const borealis = computers.find((c) => c.name === 'borealis')!;
const why = interpolate(strings['goto.elsewhere'], { name: 'borealis' });
const SLOW = { timeout: 20_000 };
const shell = (realmId: string) => ({ realms: [], realmId, computers: [] });
const open = (tab: string, realmId: string, state?: string) => renderPage(page, { path: `/computers?sel=borealis.00b2&tab=${tab}`, shell: shell(realmId), ...(state ? { state } : {}) });
/** A realm none of the computers is in (in the sample every computer is in the first realm too). */
const AWAY = 'f'.repeat(24);
const OWN = borealis.realm_ids![0]!;

/** Off, says why, and a press neither chooses the computer nor leaves its page. */
async function refuses(el: HTMLElement, path: () => string) {
  expect(el).toHaveAttribute('aria-disabled', 'true');
  expect(el).toHaveAccessibleDescription(expect.stringContaining(why));
  await userEvent.click(el);
  expect(rememberedComputerId()).not.toBe(borealis.id);
  expect(path()).toBe('/computers');
}

const run = () => screen.findByRole('button', { name: place.run }, SLOW);
const app = async () => {
  await userEvent.click(await within(await findOpenedPlace(SLOW)).findByRole('button', { name: new RegExp(`^${strings['desktop.more'].replace('{{n}}', '\\d+')}`) }, SLOW));
  return screen.findByRole('menuitem', { name: new RegExp(`^${strings['prog.launchApp']}`) });
};

const onBoard = (what: string | RegExp) => () => screen.findByRole('button', { name: what }, SLOW);

describe('computers: what works on the current computer, for one outside the chosen realm', () => {
  it.each([
    ['Run a program', 'programs', run], ['an app on its desktop', 'desktop', app],
    // A Board belongs to a realm and knows only that realm's computers.
    // Beside "Run a command" on the Overview; the address opens it there.
    ['its terminal on the Board', 'run', onBoard('Put Terminal on Board')], ['its desktop on the Board', 'desktop', onBoard('Put on Board')],
  ] as const)('%s is off and says why', async (_n, tab, find) => {
    const r = await open(tab, AWAY);
    await refuses(await find(), () => r.router.state.location.pathname);
  });

  it.each([['its own realm', OWN], ['All realms', 'all']])('Run a program in %s makes it the current one and opens the launcher', async (_n, realmId) => {
    const r = await open('programs', realmId);
    act(() => { chooseComputer(fixtureWorld.current); });
    const b = await run();
    expect(b).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(b);
    await waitFor(() => expect(r.router.state.location.pathname).not.toBe('/computers'));
    expect(rememberedComputerId()).toBe(borealis.id);
  });

  it("a program's own page: off outside the realm, open in it", async () => {
    const own = async () => within(await unfoldedRow('staging-api')).findByRole('button', { name: place['detail.page'] }, SLOW);
    // In this state every computer is in the first realm too, so the chosen one is a realm none of them is in.
    const away = await open('programs', 'f'.repeat(24), 'world');
    act(() => { chooseComputer(fixtureWorld.current); });
    await refuses(await own(), () => away.router.state.location.pathname);
    away.unmount();
    await open('programs', OWN, 'world');
    expect(await own()).not.toHaveAttribute('aria-disabled', 'true');
  });
});
