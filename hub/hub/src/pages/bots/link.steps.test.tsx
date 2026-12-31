// "Access by link" shows its steps while something is still to do. With visitors off no key works, so the next step says so and
// the button for it stands beside the address. The card's head says that anyone with a key can use the Bot only where that is so.
import { act, renderPage, screen, within } from '@app/testing';
import { beforeAll, describe, expect, it, onTestFinished } from 'vitest';
import type { BotLink } from './data';
import fixtures from './fixtures';
import page from './page';
import words from './parts/link/Link.strings.en.json';
import rowWords from './parts/TabRow.strings.en.json';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
beforeAll(async () => { await import('./view'); }, 30000);

const open = async (state?: string) => {
  await renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
  await screen.findByRole('heading', { name: strings['linkGlance.title'] }, { timeout: 20000 });
  await act(async () => { await new Promise((done) => setTimeout(done, 300)); });
};

it('visitors are off: the next step says so, and Turn visitors on stands beside the address', async () => {
  await open('linkPrivate');
  const steps = screen.getByRole('list', { name: words.steps });
  const next = within(steps).getAllByRole('listitem').filter((li) => li.dataset.step === 'next');
  expect(next.map((li) => li.textContent)).toEqual([expect.stringContaining(words.visitorsFirst)]);
  const card = screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('section') as HTMLElement;
  expect(within(card).getByRole('button', { name: strings['addr.visitorsOn'] })).toBeEnabled();
}, 60000);

it('the link is off: Turn link on stands beside the address, with one sentence of what it does; the state is said once', async () => {
  await open('linkOff');
  const card = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('section') as HTMLElement);
  expect(card.getByRole('button', { name: strings['addr.turnOn'] })).toBeEnabled();
  expect(card.getByText(words.offNow)).toBeInTheDocument();
  expect(card.getAllByText(words.off)).toHaveLength(1);
  expect(card.queryByText(words.linkOff)).toBeNull();
  // Nothing answers there yet: Open comes with the link.
  expect(card.queryByRole('button', { name: strings['link.any.open.chat'] })).toBeNull();
}, 60000);

it('a link switched off for them (suspended): blocked, never told to turn it on, and no button for it', async () => {
  const link = (fixtures.states as unknown as Record<string, { link: { data: Record<string, BotLink> } }>).linkOff!.link.data[CHIEF]!;
  const before = { ownerEnabled: link.ownerEnabled, statusReason: link.statusReason };
  onTestFinished(() => { Object.assign(link, before); });
  Object.assign(link, { ownerEnabled: true, statusReason: 'suspended' });
  await open('linkOff');
  expect(screen.getByText(strings['link.off.suspended'])).toBeInTheDocument();
  const card = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('section') as HTMLElement);
  expect(card.queryByText(words.offNow)).toBeNull();
  expect(card.queryByRole('button', { name: strings['addr.turnOn'] })).toBeNull();
  const steps = within(card.getByRole('list', { name: words.steps }));
  expect(steps.getAllByRole('listitem')[0]).toHaveTextContent(words.blocked);
}, 60000);

it('all done: no steps, and no button for a step', async () => {
  await open();
  const card = within(screen.getByRole('heading', { name: strings['linkGlance.title'] }).closest('section') as HTMLElement);
  expect(card.queryByRole('button', { name: strings['addr.turnOn'] })).toBeNull();
  expect(card.queryByRole('button', { name: strings['addr.visitorsOn'] })).toBeNull();
  expect(screen.queryByRole('list', { name: words.steps })).toBeNull();
}, 60000);

describe('"Anyone with a key can use this Bot."', () => {
  // The sample link's one working key is limited to an IP range. Here it works from anywhere, except where the test says otherwise.
  const keyOf = (state: string) => {
    const read = (fixtures.states as unknown as Record<string, { link: { data: Record<string, BotLink> } }>)[state]!;
    return read.link.data[CHIEF]!.keys[0]! as { allowlist: string[] };
  };
  const line = () => screen.queryByText(rowWords.anyoneWithKey);
  const from = async (state: string, ips: string[]) => {
    const key = keyOf(state);
    const before = key.allowlist;
    key.allowlist = ips;
    onTestFinished(() => { key.allowlist = before; });
    await open(state);
  };

  it('a key that works from any IP, the address answers: said', async () => {
    await from('linkAddressWorking', []);
    expect(await screen.findByText(words.working)).toBeInTheDocument();
    expect(line()).toBeInTheDocument();
  }, 60000);

  it('every working key is limited to certain IPs: not said', async () => {
    await from('linkAddressWorking', ['203.0.113.0/24']);
    expect(await screen.findByText(words.working)).toBeInTheDocument();
    expect(line()).toBeNull();
  }, 60000);

  it.each(['linkAddressFailed', 'linkAddressStalled'])('the address does not work (%s): not said', async (state) => {
    await from(state, []);
    expect(await screen.findByText(words.notWorking)).toBeInTheDocument();
    expect(line()).toBeNull();
  }, 60000);
});
