// Vitest: the Link tab's At a glance block, the link's four facts said once: its state, its keys
// "N of max" with a meter, its call limits and whether other websites may call it. Keys not read whole say "Can't
// tell", never a count; the facts the old Limits section and fact strip repeated are gone from the rest of the tab.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { KEYS_MAX, linkBand } from './logic';
import page from './page';
import rowWords from './parts/TabRow.strings.en.json';
import linkWords from './parts/link/Link.strings.en.json';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const glance = async (state?: string) => {
  await renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
  const head = await screen.findByRole('heading', { name: strings['linkGlance.title'] });
  return within(head.closest('section') as HTMLElement);
};
/** The Keys section, whose head says how many keys there are of the most a link holds. */
const keys = () => within(document.getElementById('bot-link-keys') as HTMLElement);
/** The drawer behind Limits and websites: the calls a minute per key and in all, as its fields hold them. */
const minuteLimits = async (g: ReturnType<typeof within>) => {
  await userEvent.click(g.getByRole('button', { name: strings['addr.limits'] }));
  const d = await screen.findByRole('dialog');
  return within(d).getAllByRole('textbox').slice(0, 2).map((x) => (x as HTMLInputElement).value);
};

describe('the Link tab at a glance', () => {
  it('says the link state and the keys of the most it holds; the limits stand behind their button', async () => {
    const g = await glance();
    expect(g.getByText(linkWords.on)).toBeInTheDocument();
    // The one working key is limited to an IP range: not "anyone with a key" (link.steps.test.tsx).
    expect(g.queryByText(rowWords.anyoneWithKey)).toBeNull();
    // All is set up: no step is left to say.
    expect(g.queryByRole('list', { name: linkWords.steps })).toBeNull();
    // Every key counts toward the most a link holds, an expired one too (the fixture's third key): 3 of 20.
    expect(keys().getByText(`3 of ${KEYS_MAX} keys`)).toBeInTheDocument();
    expect(screen.queryByText(strings['linkGlance.cors'])).toBeNull();
    expect(await minuteLimits(g)).toEqual(['60', '120']);
  });

  it('the Keys table runs to the edges of its card, as the link\'s own card does (it once sat inset)', async () => {
    await glance();
    const body = (id: string) => document.querySelector(`#${id} [class*="panelBody"]`)?.className ?? '';
    expect(body('bot-link-glance')).toMatch(/flush/);
    expect(body('bot-link-keys')).toMatch(/flush/);
  });

  it('says the link\'s own limits, not the defaults', async () => {
    expect(await minuteLimits(await glance('linkLimits'))).toEqual(['30', '90']);
  });

  it('a full link says so in the Keys head, and New key says why it is off', async () => {
    await glance('keysFull');
    expect(keys().getByText(linkWords.keysFullNote.replace('{{count}}', String(KEYS_MAX)).replace('{{max}}', String(KEYS_MAX)))).toBeInTheDocument();
    const newKey = screen.getByRole('button', { name: strings['keys.new'] });
    expect(newKey).toHaveAttribute('aria-disabled', 'true');
  });

  it('keys not read: said so in the Keys card, no count, no keys table and no "No keys yet"', async () => {
    await glance('keysUnknown');
    expect(await screen.findByText(strings['keys.unknown'])).toBeInTheDocument();
    expect(keys().queryByText(new RegExp(`of ${KEYS_MAX}`))).toBeNull();
    expect(screen.queryByText(strings['keys.empty'])).toBeNull();
    expect(screen.queryByRole('table', { name: /keys?$/ })).toBeNull();
  });

  it('a link turned off says Link off in the glance', async () => {
    const g = await glance('linkOff');
    expect(g.getByText(linkWords.off)).toBeInTheDocument();
    // The server's own word for it never reaches the page.
    expect(document.body.textContent).not.toMatch(/owner_disabled/);
  });

  it('a link the server switched off says so in a sentence, for a reason the page does not know too', () => {
    expect(['suspended', 'host_off', 'global_off'].map((statusReason) => linkBand({ status: 'disabled', statusReason }))).toEqual(['link.off.suspended', 'link.off.host', 'link.off.global']);
    for (const statusReason of ['made_up_reason', 'toString']) expect(linkBand({ status: 'disabled', statusReason })).toBe('link.door.off');
    expect(linkBand({ status: 'disabled', statusReason: 'owner_disabled' })).toBeNull();
    expect(linkBand({ status: 'active', statusReason: null })).toBeNull();
    expect(linkBand({ status: 'frozen', statusReason: 'The account has an unpaid balance.' })).toBeNull();
    expect(linkBand({ status: 'unknown', statusReason: 'made_up_reason' })).toBe('link.unknownStatus');
  });

  it('a frozen link says Frozen in the glance and puts the reason with Support at the top, said once', async () => {
    const g = await glance('linkFrozen');
    // Under the address, once: a frozen link leaves nothing for the person to do in steps.
    expect(g.getAllByText(strings['link.status.frozen'], { exact: true })).toHaveLength(1);
    expect(g.queryByRole('list', { name: linkWords.steps })).toBeNull();
    expect(g.getByText(`The account has an unpaid balance. ${strings['linkGlance.frozenNext']}`)).toBeInTheDocument();
    expect(screen.getAllByText(/The account has an unpaid balance\./)).toHaveLength(1);
  });

  it('a change still going out is said in the glance, once', async () => {
    const g = await glance('linkPropagating');
    expect(g.getByText(strings['linkGlance.change'], { exact: true }).nextElementSibling).toHaveTextContent('Applying: 1 of 3 computers done');
    expect(screen.getAllByText('Applying: 1 of 3 computers done')).toHaveLength(1);
  });

  it('a link that is not frozen has no such fact', async () => {
    const g = await glance('linkOff');
    expect(g.queryByText(strings['linkGlance.frozenWhy'])).toBeNull();
  });

  it('each fact shows once: no second state, limits or websites line, and no "Answers from" (the header names the computer)', async () => {
    await glance();
    expect(screen.queryByText('60 / min per key, 120 / min in all')).toBeNull();
    expect(screen.getAllByText(linkWords.on)).toHaveLength(1);
    expect(screen.queryByText('Answers from')).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByText('Limits and allowed websites')).toBeNull();
  });
});

describe('the Link tab sections and their head actions', () => {
  it('reads Access by link, then Keys, and has no second list of addresses', async () => {
    await glance();
    const titles = screen.getAllByRole('heading').map((h) => h.textContent);
    const at = (s: string) => titles.indexOf(s);
    expect(at(strings['linkGlance.title'])).toBeGreaterThanOrEqual(0);
    expect(at(strings['linkGlance.title'])).toBeLessThan(at(strings['keys.heading']));
    expect(at(strings['addr.title'])).toBe(-1);
  });

  it('the link controls are in the Addresses head: Limits and websites, then Re-point, Turn link off and Panic (last, red) in its menu', async () => {
    await glance();
    const head = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('header') as HTMLElement);
    expect(head.getByRole('button', { name: strings['addr.limits'] })).toBeInTheDocument();
    await userEvent.click(head.getByRole('button', { name: 'More actions' }));
    const items = (await screen.findAllByRole('menuitem')).map((i) => i.textContent ?? '');
    expect(items[0]).toMatch(new RegExp(`^${strings['link.repoint'].replace('…', '')}`));
    expect(items[1]).toMatch(new RegExp(`^${strings['addr.turnOff']}`));
    expect(items[items.length - 1]).toMatch(new RegExp(`^${strings['panic.button']}`));
    // Red only here, in the menu: the Panic item carries the danger tone, the others do not.
    expect(screen.getByRole('menuitem', { name: new RegExp(`^${strings['panic.button']}`) }).className).toMatch(/danger/);
    expect(screen.getByRole('menuitem', { name: new RegExp(`^${strings['link.repoint'].replace('…', '')}`) }).className).not.toMatch(/danger/);
  });

  it('a link that is off offers Turn link on in the menu, with no confirmation', async () => {
    await glance('linkOff');
    const head = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('header') as HTMLElement);
    await userEvent.click(head.getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: new RegExp(`^${strings['addr.turnOff']}`) })).toBeNull();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['addr.turnOn'] }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('Panic from the Addresses menu asks first and says what stops', async () => {
    await glance();
    const head = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('header') as HTMLElement);
    await userEvent.click(head.getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['panic.button']}`) }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['panic.confirmTitle'] });
    expect(within(dialog).getByRole('button', { name: strings['panic.confirm'] })).toBeInTheDocument();
  });

  it('a key row puts Edit, Pause, Rotate and Revoke in its menu, Revoke last', async () => {
    await glance();
    const table = screen.getByRole('table', { name: /^\d+ keys?$/ });
    const row = within(table).getByRole('row', { name: /my-app chat/ });
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    const items = (await screen.findAllByRole('menuitem')).map((i) => i.textContent ?? '');
    expect(items[0]).toMatch(new RegExp(`^${strings['key.edit']}`));
    expect(items[1]).toMatch(new RegExp(`^${strings['key.pause']}`));
    expect(items[items.length - 1]).toMatch(new RegExp(`^${strings['key.revoke']}`));
  });
});
