// Vitest: "Belongs to" under All realms, in both forms of the New Bot window, for an agent that does not serve Global (it was
// signed in with a key for some realms). The row and its help say the same: the realm the Bot will really be made in, or, when
// the agent serves several, that one has to be chosen first.
// drawn: the row and its help are put together in the two forms themselves; that they agree shows only in the drawn window.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type * as Place from './botPlace';
import { openMore } from './newbot.testkit';
import page from './page';
import words from './parts/newbot2/strings.en.json';
import { formOf, loadWindow, roomForRows } from './ready/add.testkit';
import strings from './strings.en.json';

const h = vi.hoisted(() => ({ place: { realm: 'global' } as { realm: string; pick?: true } }));
vi.mock('./botPlace', async (real) => ({
  ...(await real<typeof Place>()),
  useBotPlace: () => ({ ...h.place, ask: () => Promise.resolve(h.place) }),
}));

/** The realm of the page's sample computer atlas (fixtures.ts). */
const HOME = { id: 'a1b2c3d4e5f60718293a4b5c', name: 'Acme client' };
const FORMS = [['from nothing', '/bots?drawer=new'], ['a ready-made Bot', formOf()]] as const;

beforeAll(async () => { await loadWindow(); }, 60_000);
beforeEach(() => { roomForRows(); });

/** Opens the form under All realms: what stands beside "Belongs to", its help open. */
async function row(path: string, place: { realm: string; pick?: true }): Promise<string> {
  h.place = place;
  await renderPage(page, { path, realm: 'all' });
  const d = await screen.findByRole('dialog', undefined, { timeout: 8000 });
  await within(d).findByRole('button', { name: words.more }, { timeout: 8000 });
  await openMore(d);
  const label = await within(d).findByText(words['sum.realm']);
  await userEvent.click(label);
  return label.closest('div')?.querySelector('dd')?.textContent ?? '';
}

describe.each(FORMS)('New Bot under All realms, %s', (_n, path) => {
  it('an agent for one realm: the row and its help name that realm, and nothing speaks of a Global Bot', async () => {
    expect(await row(path, { realm: HOME.id })).toBe(HOME.name);
    expect(await screen.findByText(strings['newbot.realm'].replace('{{realm}}', HOME.name))).toBeInTheDocument();
    expect(screen.queryByText(strings['newbot.global'])).toBeNull();
  });

  it('an agent for several realms: a realm has to be chosen, said with the name of the computer', async () => {
    expect(await row(path, { realm: 'global', pick: true })).toBe(words['sum.realm.pick']);
    const [before, after] = words['realm.pick'].split('{{computer}}') as [string, string];
    const help = await screen.findByText((said) => said.startsWith(before) && said.endsWith(after));
    expect(help.textContent!.length).toBeGreaterThan(before.length + after.length);
    expect(screen.queryByText(strings['newbot.global'])).toBeNull();
  });

  it('an agent for everything: Global, as before', async () => {
    expect(await row(path, { realm: 'global' })).toBe(words['sum.realm.all']);
    expect(await screen.findByText(strings['newbot.global'])).toBeInTheDocument();
  });
});
