// Vitest: Home's status words. An unknown computer status is never a red "failed" dot, an empty realm shows no
// empty card and no step list, the titles fit who is
// reading, the unsettled-changes line agrees with its count, the phone header has a labelled way back to the
// Welcome, and the Shortcuts card offers no key that does nothing on Home.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, renderPage, screen, waitFor, within } from '@app/testing';
import { setAskForFixtures } from '@kit/ask';
import { realmsFixture } from '@core';
import { resetActionHolds } from './data';
import { needsItems, titleOf } from './logic';
import page from './page';
import { withoutRepeats } from './parts/contributions';
import { NeedsYou } from './parts/NeedsYou';
import { pickShortcuts } from './parts/ShortcutsCard';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';
import './testWaits';

// The setup panel's 'provisioning' as it would show on a server signal of preparation: no read answers it today
// (an owned free server alone reads 'empty'), so rows that test the panel force the answer.
const forced = vi.hoisted(() => ({ provisioning: false }));
vi.mock('@core', async (orig) => {
  const core = await orig<Record<string, unknown>>();
  const real = core.useSetupState as (o?: { enabled?: boolean }) => { data?: unknown };
  return { ...core, useSetupState: (o?: { enabled?: boolean }) => { const r = real(o); return forced.provisioning && r.data ? { ...r, data: { kind: 'provisioning' } } : r; } };
});

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  const real = kit.useShellData as () => { account?: object };
  return {
    ...kit,
    usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }),
    useShellData: () => ({ ...real(), account: { ...(real().account ?? {}), name: 'ada' } }),
  };
});

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
});
afterEach(() => setAskForFixtures(false));

describe('needs you', () => {
  it('the same chat on two computers (one is a copy of the other) is two lines, each with its own key', () => {
    const who = ['c1', 'c2'].map((on) => ({ kind: 'chat' as const, id: 'r/s', on, name: 'Fix the build', href: `/ai/c/s?computer=${on}`, why: 'answer' as const }));
    expect(needsItems({ botsWaiting: 0, computers: [], held: [], sending: 0, chats: who.map((w) => w.href), who }).map((i) => `${i.key} ${i.count}`)).toEqual(['who:c1/r/s 1', 'who:c2/r/s 1']);
  });

  it('the Bots and chats that wait stand by name, three at most, with what they ask and the button that fits; the rest is counted', () => {
    const who = [
      { kind: 'bot' as const, id: 'a', name: 'Chief', href: '/bots?sel=a', ask: 'May I run the build?', why: 'answer' as const },
      { kind: 'bot' as const, id: 'b', name: 'Ledger', href: '/bots?sel=b', ask: '', why: 'limit' as const },
      { kind: 'bot' as const, id: 'c', name: 'Support', href: '/bots?sel=c', ask: '', why: 'tasks' as const },
      { kind: 'chat' as const, id: 'g/s', name: 'game server', href: '/ai/c/s', why: 'answer' as const },
    ];
    const items = needsItems({ botsWaiting: 3, computers: [], held: [], sending: 0, chats: ['/ai/c/s', '/ai/c/t'], who });
    expect(items.map((i) => `${i.key} ${i.count}`)).toEqual(['who:a 1', 'who:b 1', 'who:c 1', 'others 2']);
    const { container } = render(<NeedsYou items={items} realm={{ name: 'Personal', all: false }} />);
    // Three lines stand there; Show all brings the rest, with its count.
    const asks = () => [...container.querySelectorAll('[data-need] a')].map((e) => e.textContent);
    expect(asks()).toEqual(['Answer', 'Write', 'Open']);
    fireEvent.click(screen.getByRole('button', { name: strings['needs.all'].replace('{{n}}', '4') }));
    expect(asks()).toEqual(['Answer', 'Write', 'Open', 'Open']);
    expect(container.querySelector('[data-need="who:a"]')?.textContent).toContain('May I run the build?');
    expect(container.querySelector('[data-need="who:b"]')?.textContent).toContain(strings['needs.why.limit']);
    // One notice always shows beside three names; the others are in the same count.
    const n = (id: string) => ({ id, title: id, line: '', href: `/notifications/${id}` });
    expect(needsItems({ botsWaiting: 3, computers: [], held: [], sending: 0, who, needNotices: [n('n1'), n('n2')] }).map((i) => `${i.key} ${i.count}`)).toEqual(['who:a 1', 'who:b 1', 'who:c 1', 'notice:n1 1', 'others 2']);
    // Without names from the shell the two counts stand, as before.
    expect(needsItems({ botsWaiting: 2, computers: [], held: [], sending: 0, chats: ['/ai/c/s'] }).map((i) => i.key)).toEqual(['bots', 'chats']);
  });

  it('a payment that is due and a notice that needs the person have a line each, in their own words, with their own way', () => {
    const items = needsItems({ botsWaiting: undefined, computers: [], held: [], sending: 0, due: { text: 'A server stops on Dec 30', href: '#/billing' }, needNotices: [{ id: 'n1', title: 'Disk almost full', line: 'atlas has 2 GB left', href: '#/notifications/n1' }] });
    const { container } = render(<NeedsYou items={items} realm={{ name: 'Personal', all: false }} />);
    expect([...container.querySelectorAll('[data-need]')].map((e) => e.getAttribute('data-need'))).toEqual(['due', 'notice:n1']);
    expect(container.querySelector('[data-need="due"]')?.textContent).toMatch(/Payment due.*A server stops on Dec 30/);
    expect(container.textContent).toContain('atlas has 2 GB left');
    expect(container.textContent).not.toContain('Personal');
    expect(container.querySelector('[data-need="notice:n1"] a')?.getAttribute('href')).toContain('/notifications/n1');
  });

  it('a computer that needs a look is a warning, never the red of a known failure (its status may be unknown)', () => {
    const [item] = needsItems({ botsWaiting: undefined, computers: [{ name: 'a', handle: 'a.abcd' }], held: [], sending: 0 });
    expect(item).toMatchObject({ key: 'computers', tone: 'warn' });
  });

  it('the unsettled-changes line agrees with its count and says where the changes were made', () => {
    const realm = { id: 'all', name: '', all: true };
    const one = render(<NeedsYou items={[{ key: 'changes', count: 1, scope: 'account', tone: 'warn' }]} realm={realm} />);
    expect(one.container.textContent).toContain('1 change is being sent');
    expect(one.container.textContent).toContain('The page where you made it');
    expect(one.container.textContent).toContain(strings['needs.scope.account']);
    one.unmount();
    const three = render(<NeedsYou items={[{ key: 'changes', count: 3, scope: 'account', tone: 'warn' }]} realm={realm} />);
    expect(three.container.textContent).toContain('3 changes are being sent');
    expect(three.container.textContent).toContain('The pages where you made them');
    expect(three.container.textContent).not.toContain('The page where you made it');
  });
});

describe('an empty realm', () => {
  it('shows one empty state: no "Your computer" card repeating that there is no computer', () => {
    const w = (pageId: string, id: string) => ({ pageId, id }) as Parameters<typeof withoutRepeats>[0][number];
    const cards = [w('computers', 'your-computer'), w('bots', 'bots')];
    expect(withoutRepeats(cards, 'empty-realm').map((x) => x.id)).toEqual(['bots']);
    expect(withoutRepeats(cards, 'pick-one').map((x) => x.id)).toEqual(['bots']);
    expect(withoutRepeats(cards, 'ready')).toEqual(cards);
  });

  it('with All realms shown, Start here offers the first computer: no empty view that says it again or offers to show all realms', async () => {
    await renderPage(page, { state: 'emptyRealm', realm: 'all' });
    expect(await screen.findByRole('link', { name: strings['action.getComputer'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: start.title })).toBeInTheDocument();
    expect(screen.queryByText(strings['empty.bodyAll'])).toBeNull();
    expect(screen.queryByText(strings['empty.body'])).toBeNull();
  });

  it('nothing to start before the first computer but the ways to one, each once; no Start here (one realm says nothing of the account), and no free-computer claim', async () => {
    await renderPage(page, { state: 'emptyRealm' });
    await screen.findByText(/has no computers yet/);
    // The empty view has the button for a computer; the way to a server is the menu's Plans.
    expect(screen.getAllByRole('link', { name: strings['action.getComputer'] })).toHaveLength(1);
    expect(document.querySelectorAll('[data-tile]')).toHaveLength(0);
    expect(screen.queryByText(start.title)).toBeNull();
    expect(document.body.textContent).not.toMatch(/free/i);
  });
});

describe('the shown realm missing from the realm list', () => {
  it('is named as the realm switcher names it (its short id), never left blank', async () => {
    // The shown realm is not in the realm list and no alias names it.
    await renderPage(page, { state: 'emptyRealm', realm: 'abcdef0123456789abcdef01', rules: realmsFixture(['0123456789abcdef01234567']) });
    expect(await screen.findByText(strings['empty.title'].replace('{{realm}}', 'abcd…ef01'), undefined, { timeout: 8000 })).toBeInTheDocument();
  });
});

describe('Start here', () => {
  it('an empty realm with the Welcome open shows no step list: the Welcome is a short entry and the card stays off there', async () => {
    await renderPage(page, { state: 'emptyRealm', path: '/home?intro=1' });
    await screen.findByText(strings['intro.lead']);
    expect(screen.queryByRole('list', { name: start.title })).toBeNull();
  });
});

describe('titles', () => {
  it('an expired account is greeted as the returning account it is, not welcomed to Hoody', async () => {
    await renderPage(page, { state: 'expired', realm: 'all' });
    await screen.findByText(strings['setup.expired.title']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/Welcome/);
  });

  it('an account whose server is on its way reads the page\'s own name, with no welcome', async () => {
    forced.provisioning = true;
    await renderPage(page, { state: 'provisioning', realm: 'all' });
    await screen.findByText(strings['setup.provisioning.title']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(strings.title);
    forced.provisioning = false;
  });

  it('the first-run view welcomes by name (short for a phone); without a name it names the person\'s computer', () => {
    const base = { mode: 'ready' as const, firstRun: true, computerName: 'atlas', computerRunning: true, hour: 20 };
    expect(titleOf({ ...base, userName: 'Ada' })).toEqual({ key: 'greeting.setupNamed', params: { name: 'Ada' } });
    expect(titleOf(base)).toEqual({ key: 'ready.title', params: { name: 'atlas' } });
    expect(strings['ready.title']).toBe('Your computer {{name}} is ready');
    // A first computer that is not running yet is never announced as ready.
    expect(titleOf({ ...base, computerRunning: false }).key).toBe('greeting.evening');
    expect(titleOf({ ...base, firstRun: false, userName: 'Ada' }).key).toBe('greeting.named');
    expect(titleOf({ mode: 'setup', setup: 'expired', firstRun: false, userName: 'Ada', hour: 20 }).key).toBe('greeting.named');
    // host_reinstalled: a returning account too.
    expect(titleOf({ mode: 'setup', setup: 'reinstalled', firstRun: false, userName: 'Ada', hour: 20 }).key).toBe('greeting.named');
    expect(titleOf({ mode: 'setup', setup: 'reinstalled', firstRun: false, hour: 20 }).key).toBe('greeting.evening');
  });

  it('a reinstalled account is greeted as a returning one, not welcomed to Hoody', async () => {
    await renderPage(page, { state: 'reinstalled', realm: 'all' });
    await screen.findByText(strings['setup.reinstalled.title']);
    expect(screen.getByRole('heading', { level: 1 }).textContent).not.toMatch(/Welcome/);
  });
});

describe('the header', () => {
  it('keeps "What is Hoody?" in the menu of the head', async () => {
    await renderPage(page);
    fireEvent.click(await within(await waitFor(() => { const m = document.querySelector<HTMLElement>('[data-head-menu]'); expect(m).not.toBeNull(); return m!; })).findByRole('button'));
    expect(await screen.findByRole('menuitem', { name: strings['intro.reopen'] })).toBeInTheDocument();
  });
});

describe('the Shortcuts card', () => {
  it('leaves out "/" (Home has no list to search) and still shows three keys that work everywhere', () => {
    const row = (k: string) => ({ keys: [k], label: k });
    const picked = pickShortcuts([
      { id: 'everywhere', label: '', rows: [row('Ctrl K'), row('/'), row('?'), row('Escape')] },
      { id: 'go', label: '', rows: [row('g h'), row('g c')] },
    ] as unknown as Parameters<typeof pickShortcuts>[0]);
    expect(picked.map((r) => r.keys[0])).toEqual(['Ctrl K', '?', 'Escape', 'g c']);
  });
});

describe('copy', () => {
  it('one Bot definition: every Bot line says Bots work on your computers', () => {
    expect(strings['intro.bots.body']).toMatch(/works? on your computer/);
  });
});
