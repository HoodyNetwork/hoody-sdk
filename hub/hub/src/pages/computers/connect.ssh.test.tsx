// SSH access on Connect shows one step per state: no key asks for one, a key gives the command, and whatever keeps the
// command from working (stopped, not running, expired, no address, a sign-in that may not change keys) is said with what
// to do next. At most one filled button, and never a control that leads nowhere.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import type * as dataModule from './data';
import { computers } from './fixtures';
import { dateOf, dayText } from './logic';
import page from './page';
import { openSshSection } from './ssh.testing';
import accessStrings from './parts/inside/access/strings.en.json';
import strings from './strings.en.json';
import type { Computer } from './types';

// What this test changes on atlas in the page's own read.
let change: Partial<Record<keyof Computer, unknown>> = {};
vi.mock('./data', async (importOriginal) => {
  const orig = await importOriginal<typeof dataModule>();
  return {
    ...orig,
    useComputers: () => {
      const q = orig.useComputers();
      return q.data ? { ...q, data: q.data.map((c) => (c.name === 'atlas' ? ({ ...c, ...change } as Computer) : c)) } : q;
    },
  };
});
afterEach(() => { change = {}; });

const SLOW = { timeout: 20000 };
const atlas = computers.find((c) => c.name === 'atlas')!;
const say = (key: keyof typeof strings, name = 'atlas') => interpolate(strings[key], { name });

/** The SSH access section of a computer, with `on` changed on atlas. */
async function card(on: typeof change = {}, sel = 'atlas.00a1', more: { state?: string; realm?: string } = {}) {
  change = on;
  await renderPage(page, { path: `/computers?sel=${sel}&tab=connect`, ...more });
  return openSshSection(SLOW);
}
const button = (el: HTMLElement, key: keyof typeof strings) => within(el).queryByRole('button', { name: strings[key] });
/** The address's own command block. */
const command = (el: HTMLElement) => el.querySelector('pre');

describe('computers: SSH access, one step per state', () => {
  it('no key: what it is for and the one button that adds it, no command, no Manage and no "Not set"', async () => {
    const el = await card({}, 'borealis.00b2');
    expect(el).toHaveTextContent(strings['ssh.none']);
    expect(el).toHaveTextContent(say('ssh.none.why', 'borealis'));
    expect(command(el)).toBeNull();
    for (const k of ['ssh.key.manage', 'ssh.key.replace'] as const) expect(button(el, k)).toBeNull();
    expect(within(el).queryByText(strings['ssh.key.off'])).toBeNull();
    await userEvent.click(button(el, 'ssh.key.set')!);
    expect(await screen.findByRole('dialog', { name: say('sshd.title', 'borealis') })).toBeInTheDocument();
  }, 40000);

  it.each([
    ['stopped', { status: 'stopped' }, 'ssh.stopped'],
    ['paused', { status: 'paused' }, 'ssh.notRunning'],
  ] as const)('no key, %s: the line under the title says so, and a key can still be added', async (_what, on, key) => {
    const el = await card({ ...on, ssh_public_key: null });
    expect(el).toHaveTextContent(say(key));
    expect(el).toHaveTextContent(say('ssh.none.why'));
    expect(button(el, 'ssh.key.set')).toBeEnabled();
  }, 40000);

  it.each([['running', {}], ['stopped', { status: 'stopped' }]] as const)('no key and no address, %s: its server is missing, and starting it is no advice', async (_what, on) => {
    const el = await card({ ...on, ssh_public_key: null, ssh_hostname: null });
    expect(within(el).getAllByText(say('ssh.noAddress.lost'))).toHaveLength(1);
    expect(within(el).queryByText(say('ssh.stopped'))).toBeNull();
    expect(within(el).queryByText(strings['sshd.lede'])).toBeNull();
    expect(button(el, 'ssh.key.set')).toBeEnabled();
  }, 40000);

  it('no key, expired: it says so once and asks for no key', async () => {
    const el = await card({ status: 'stopped', server_expired: true, ssh_public_key: null });
    expect(within(el).getAllByText(say('ov.expiredBandNoDate'))).toHaveLength(1);
    expect(el).toHaveTextContent(strings['ssh.none']);
    expect(within(el).queryByText(say('ssh.none.why'))).toBeNull();
    expect(button(el, 'ssh.key.set')).toBeNull();
  }, 40000);

  it('a key and an address: the command first, then the key by its name with its day, Change, and Manage in the menu', async () => {
    const el = await card();
    expect(command(el)).toHaveTextContent(`ssh ${atlas.ssh_hostname}`);
    const row = within(el).getByText('ada@laptop');
    expect(command(el)!.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(el).toHaveTextContent(`${strings['ov.keyAdded']} ${dayText(dateOf(atlas.ssh_key_installed_at)!)}`);
    expect(button(el, 'ssh.key.set')).toBeNull();
    await userEvent.click(within(el).getByRole('button', { name: accessStrings['ssh.more'] }));
    expect(await screen.findByRole('menuitem', { name: strings['ssh.key.manage'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(button(el, 'ssh.key.replace')!);
    expect(await screen.findByRole('dialog', { name: say('sshd.title') })).toBeInTheDocument();
  }, 40000);

  it('a key without its day is still said to be set', async () => {
    expect(within(await card({ ssh_key_installed_at: null })).getByText(strings['ssh.key.on'])).toBeInTheDocument();
  }, 40000);

  it.each([
    ['stopped: start it', { status: 'stopped' }, 'ssh.stopped'],
    ['paused: SSH works only while it runs', { status: 'paused' }, 'ssh.notRunning'],
    ['expired: it cannot be started again', { status: 'stopped', server_expired: true }, 'ov.expiredBandNoDate'],
  ] as const)('%s, and the command stays to copy', async (_what, on, key) => {
    const el = await card(on);
    expect(el).toHaveTextContent(say(key));
    expect(command(el)).toHaveTextContent(`ssh ${atlas.ssh_hostname}`);
  }, 40000);

  it.each([
    ['running: its server is missing', {}, 'ssh.noAddress.lost'],
    ['stopped: the same, a stopped computer keeps its address', { status: 'stopped' }, 'ssh.noAddress.lost'],
    ['still starting: it comes', { status: 'creating' }, 'ssh.noAddress.starting'],
    ['expired: the server ended', { status: 'stopped', server_expired: true }, 'ov.expiredBandNoDate'],
  ] as const)('no address, %s', async (_what, on, key) => {
    const el = await card({ ...on, ssh_hostname: null });
    expect(within(el).getAllByText(say(key))).toHaveLength(1);
    // Starting it would not bring an address, so nobody is told to.
    expect(within(el).queryByText(say('ssh.stopped'))).toBeNull();
    expect(command(el)).toBeNull();
    expect(button(el, 'ssh.key.replace')).toBeEnabled();
  }, 40000);

  it('a sign-in that may not change keys reads who can, with a key and without one', async () => {
    const limited = { state: 'noRealmLimited', realm: 'all' };
    const el = await card({}, 'atlas.00a1', limited);
    expect(el).toHaveTextContent(say('ssh.key.owner'));
    expect(command(el)).toHaveTextContent(`ssh ${atlas.ssh_hostname}`);
    for (const k of ['ssh.key.set', 'ssh.key.manage', 'ssh.key.replace'] as const) expect(button(el, k)).toBeNull();
  }, 40000);

  it('a sign-in that may not add a key is not told to add one', async () => {
    const el = await card({}, 'borealis.00b2', { state: 'noRealmLimited', realm: 'all' });
    expect(el).toHaveTextContent(say('ssh.none.owner', 'borealis'));
    expect(within(el).queryByText(say('ssh.none.why', 'borealis'))).toBeNull();
    expect(button(el, 'ssh.key.set')).toBeNull();
  }, 40000);

  it('the two other ways in are there in every state, the command line first', async () => {
    const el = await card({}, 'borealis.00b2');
    const [cli, gateway] = ['Hoody CLI', strings['ssh.gateway.title']].map((name) => within(el).getByRole('radio', { name }));
    expect(cli!.compareDocumentPosition(gateway!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 40000);
});
