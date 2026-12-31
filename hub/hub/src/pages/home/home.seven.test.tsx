// Vitest: the states a designer looks at (?fx=…), as Home draws them on a web page (now/Now.tsx): what leads, what waits and the computers,
// and that no state promises what it has not got.
import { useState, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { onAPhone } from '@app/testing.phone';
import { setAskForFixtures } from '@kit/ask';
import { quick } from '@kit/quick/ask';
// eslint-disable-next-line no-restricted-imports -- test harness for the frame's data
import { ShellDataProvider, type ShellComputer } from '@shell/context';
import { resetActionHolds, type Overview } from './data';
import type { NeedItem } from './logic';
import now from './now/strings.en.json';
import { WaitsPart, type Wait } from './now/Waits';
import page from './page';
import { AskBox } from './parts/AskBox';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
});
afterEach(() => setAskForFixtures(false));

const steps = async () => within(await screen.findByRole('list', { name: start.title })).getAllByRole('listitem');
const computers = () => screen.findByRole('list', { name: now.computers });
const noComputers = () => expect(screen.queryByRole('list', { name: now.computers })).toBeNull();
/** The part of what waits, once its lines are read. */
const waiting = async () => {
  const part = await screen.findByRole('region', { name: strings['needs.title'] }, { timeout: 5000 });
  await waitFor(() => expect(part.querySelector('[data-need]')).not.toBeNull(), { timeout: 5000 });
  return part;
};

describe('no computer yet', () => {
  it.each(['eligible', 'waiting', 'provisioning'])('%s: the three first steps lead, and no computer is shown as if there were one', async (state) => {
    await renderPage(page, { state, realm: 'all', computer: false });
    expect(await steps()).toHaveLength(3);
    noComputers();
    // Nor that nobody works and nothing is finished: nothing can run yet.
    expect(screen.queryByText(now['works.none'])).toBeNull();
    expect(screen.queryByText(now['done.none'])).toBeNull();
  });

  it('eligible: exactly one step is the one to do now, and it is the server', async () => {
    await renderPage(page, { state: 'eligible', realm: 'all', computer: false });
    const current = (await steps()).filter((x) => x.getAttribute('aria-current') === 'step');
    expect(current).toHaveLength(1);
    expect(current[0]!.textContent).toContain(start.server);
  });

  it('on a phone the four ideas are folded under their title, and one press shows all four', async () => {
    const restore = onAPhone();
    try {
      await renderPage(page, { state: 'eligible', realm: 'all', computer: false });
      const fold = await screen.findByRole('button', { name: strings['intro.title'] });
      expect(fold).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(fold);
      await waitFor(() => expect(fold).toHaveAttribute('aria-expanded', 'true'));
      expect(within(screen.getByRole('list', { name: strings['intro.title'] })).getAllByRole('listitem')).toHaveLength(4);
    } finally { restore(); }
  });
});

describe('no computer chosen', () => {
  // The page is about all of them: nothing has to be picked first.
  it('pickOne: no question comes first, and every computer leads to its own place', async () => {
    await renderPage(page, { state: 'pickOne', computer: false });
    const links = within(await computers()).getAllByRole('link').map((x) => x.getAttribute('href') ?? '').filter((x) => /\/computers\?sel=/.test(x));
    expect(new Set(links).size).toBe(2);
    expect(screen.queryByRole('heading', { name: strings['pick.title'] })).toBeNull();
  });
});

it('emptyRealm: says so by the name of the realm, with the way to a computer', async () => {
  await renderPage(page, { state: 'emptyRealm' });
  expect(await screen.findByText(/has no computers yet/)).toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: strings['action.getComputer'] }).length).toBeGreaterThan(0);
  noComputers();
});

it('calm: the computers stand there, and nothing says that it needs the person', async () => {
  await renderPage(page, { state: 'calm' });
  await computers();
  // The line under the title says it once everything was read.
  expect(await screen.findByText(now['say.calm'])).toBeInTheDocument();
  expect(document.querySelectorAll('[data-need]')).toHaveLength(0);
});

it('calm on a phone: the page itself says that nothing waits, not a sign that has to be pressed', async () => {
  const restore = onAPhone();
  try {
    await renderPage(page, { state: 'calm' });
    const says = await screen.findByText(now['say.calm']);
    expect(says.closest('header')).toBeNull();
    // It stands with the lists, which are shown once all of them are read.
    await waitFor(() => expect(says).toBeVisible());
  } finally { restore(); }
});

it('sixty: the way to all of them names the whole number', async () => {
  await renderPage(page, { state: 'sixty' });
  expect(await screen.findByRole('link', { name: now['computers.all'].replace('{{count}}', '60') })).toHaveAttribute('href', expect.stringMatching(/\/computers$/));
});

describe('a person with computers', () => {
  it('what waits comes before what works, each thing once, and every line has something to press', async () => {
    await renderPage(page, { state: 'attention' });
    const waits = await waiting();
    const works = screen.getByRole('region', { name: now.works });
    expect(waits.compareDocumentPosition(works) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const lines = [...waits.querySelectorAll<HTMLElement>('[data-need]')];
    expect(new Set(lines.map((x) => x.dataset.need)).size).toBe(lines.length);
    for (const line of lines) expect(within(line).getAllByRole('link').every((a) => a.getAttribute('href')), line.textContent ?? '').toBe(true);
  });

  // These parts get the computers and the cards of the frame, which a page drawn alone has not got.
  let put: (node: ReactNode) => void = () => undefined;
  const Host = () => {
    const [node, set] = useState<ReactNode>(null);
    put = set;
    return <>{node}</>;
  };
  const alone = async (node: ReactNode, computer?: ShellComputer) => {
    const only = { ...page, load: () => Promise.resolve({ default: () => <ShellDataProvider value={{ realms: [], realmId: 'all', computers: computer ? [computer] : [] }}><main><h1>Alone</h1><Host /></main></ShellDataProvider> }) };
    await renderPage(only as typeof page);
    await screen.findByRole('heading', { name: 'Alone' });
    act(() => put(node));
  };

  it('every computer is off: the question says what to do first, and never that there is no Bot yet', async () => {
    await alone(<AskBox />, { id: 'a'.repeat(24), name: 'atlas', running: false, state: 'stopped' } as ShellComputer);
    expect((await screen.findAllByText(strings['ask.state.stopped'].replace('{{name}}', 'atlas'), { exact: false })).length).toBeGreaterThan(0);
    expect(screen.queryByPlaceholderText(strings['to.hintNone'])).toBeNull();
  });

  it('every computer is off: Start stands in the box, for that computer; one that starts already says so and offers nothing', async () => {
    quick.hosted();
    const id = 'a'.repeat(24);
    await alone(<AskBox />, { id, name: 'atlas', running: false, state: 'stopped' } as ShellComputer);
    fireEvent.click(await screen.findByRole('button', { name: 'Start: atlas' }));
    expect(quick.todo().map((x) => [x.act, x.ids])).toEqual([['start', [id]]]);
    act(() => quick.clear());
    cleanup();
    await alone(<AskBox />, { id, name: 'atlas', running: false, state: 'starting' } as ShellComputer);
    expect((await screen.findAllByText(strings['ask.state.starting'].replace('{{name}}', 'atlas'), { exact: false })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Start: atlas' })).toBeNull();
  });

  it('a computer that failed: its line says so, not only that it needs a look', async () => {
    const wait: Wait = { key: 'computers', item: { key: 'computers', count: 1, scope: 'none', tone: 'warn', name: 'ember', handle: 'ember.aaaa' } as NeedItem };
    const ov = { computers: [{ id: 'a'.repeat(24), name: 'ember', handle: 'ember.aaaa', displayState: 'failed' }] } as unknown as Overview;
    await alone(<WaitsPart waits={[wait]} feeds={0} ov={ov} />);
    expect(document.querySelector('[data-need="computers"]')).toHaveTextContent(strings['context.failed']);
  });

  it('a chat that asks, while its name is read: its line holds the place with nothing to press; then its name and Answer', async () => {
    const chat = (name: string, soon: boolean): Wait => ({ key: 'who:r/1', item: { key: 'who:r/1', count: 1, scope: 'none', tone: 'warn', who: { kind: 'chat', id: 'r/1', name, href: '/ai/c/1?realm=r', why: 'answer' } }, ...(soon ? { soon } : {}) });
    const part = (wait: Wait) => <WaitsPart waits={[wait]} feeds={0} ov={{ computers: [] }} />;
    const line = () => within(document.querySelector<HTMLElement>('[data-need="who:r/1"]')!);
    await alone(part(chat('', true)));
    expect(line().getByText(strings['needs.chat'])).toBeInTheDocument();
    expect(line().queryAllByRole('button')).toHaveLength(0);
    expect(line().queryAllByRole('link')).toHaveLength(0);
    act(() => put(part(chat('Release notes', false))));
    expect(line().getByText('Release notes')).toBeInTheDocument();
    expect([...line().queryAllByRole('button'), ...line().queryAllByRole('link')].length).toBeGreaterThan(0);
  });

  it('who asks is answered under its own line, one at a time, and the press closes it again', async () => {
    const asks = (n: number): Wait => ({ key: `who:r/${n}`, item: { key: `who:r/${n}`, count: 1, scope: 'none', tone: 'warn', who: { kind: 'chat', id: `r/${n}`, name: `Chat ${n}`, href: `/ai/c/${n}?realm=r`, why: 'answer' } } });
    await alone(<WaitsPart waits={[asks(1), asks(2)]} feeds={0} ov={{ computers: [] }} />);
    const button = (n: number) => within(document.querySelector<HTMLElement>(`[data-need="who:r/${n}"]`)!).getByRole('button', { name: new RegExp(`: Chat ${n}$`) });
    const under = (n: number) => document.querySelector(`[data-need="who:r/${n}"] [data-here]`);
    fireEvent.click(button(1));
    expect(button(1)).toHaveAttribute('aria-expanded', 'true');
    await waitFor(() => expect(under(1)).not.toBeNull());
    fireEvent.click(button(2));
    expect(button(1)).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(under(2)).not.toBeNull());
    expect(under(1)).toBeNull();
    fireEvent.click(button(2));
    expect(button(2)).toHaveAttribute('aria-expanded', 'false');
    expect(document.querySelector('[data-here]')).toBeNull();
  });

  it('who asks in another realm: its line names that realm, and Answer leads there, since nothing of it is read here', async () => {
    const href = '/ai/c/1?realm=r&open_realm=r';
    const wait: Wait = { key: 'who:r/1', item: { key: 'who:r/1', count: 1, scope: 'none', tone: 'warn', who: { kind: 'chat', id: 'r/1', name: 'Release notes', href, why: 'answer', elsewhere: 'Acme' } } };
    await alone(<WaitsPart waits={[wait]} feeds={0} ov={{ computers: [] }} />);
    const line = document.querySelector<HTMLElement>('[data-need="who:r/1"]')!;
    expect(line).toHaveTextContent(strings['needs.scope.realm'].replace('{{realm}}', 'Acme'));
    expect(within(line).queryAllByRole('button')).toHaveLength(0);
    expect(within(line).getByRole('link', { name: `${strings['needs.answer']}: Release notes` }).getAttribute('href')).toContain(href);
  });

  it('the list of computers fails: the payment that is due still stands, with its way there', async () => {
    const View = (await page.load()).default;
    const due = { text: 'Bright Lynx stops on Dec 31, 2026.', href: '/billing' };
    const only = { ...page, load: () => Promise.resolve({ default: () => <ShellDataProvider value={{ realms: [], realmId: 'all', computers: [], due } as unknown as ComponentProps<typeof ShellDataProvider>['value']}><View /></ShellDataProvider> }) };
    await renderPage(only as typeof page, { state: 'failed', realm: 'all', computer: false });
    expect(await screen.findByText(strings['failed.title'], undefined, { timeout: 8000 })).toBeInTheDocument();
    const need = document.querySelector<HTMLElement>('[data-need="due"]');
    expect(need).toHaveTextContent('Bright Lynx stops on Dec 31, 2026.');
    expect(within(need!).getAllByRole('link').length).toBeGreaterThan(0);
  });

  describe('the focus in what waits', () => {
    const line = (n: number): Wait => ({ key: `due:${n}`, item: { key: `due:${n}` as NeedItem['key'], count: 1, scope: 'account', tone: 'warn', own: { text: `Payment ${n}`, href: `/billing?n=${n}` } } });
    const part = (...n: number[]) => <WaitsPart waits={n.map(line)} feeds={0} ov={{ computers: [] } as unknown as Overview} />;
    const action = (n: number) => document.querySelector<HTMLElement>(`[data-need="due:${n}"] a[href]`);
    const at = () => document.activeElement?.closest('[data-need]')?.getAttribute('data-need');

    it('a line that slips behind the button of the rest gives it to a line that is still drawn', async () => {
      await alone(part(1, 2, 3, 4, 5, 6, 7, 8, 9));
      expect(action(6)).toBeNull();
      action(5)!.focus();
      act(() => put(part(10, 1, 2, 3, 4, 5, 6, 7, 8, 9)));
      expect(action(5)).toBeNull();
      await waitFor(() => expect(at()).toBe('due:4'));
    });

    const button = (n: number) => document.querySelector<HTMLElement>(`[data-need="due:${n}"] [data-act] a[href]`);

    it('a line that is settled gives it to the button of the next one, not to a name that is a link', async () => {
      await alone(part(1, 2, 3));
      expect(action(3)).not.toBe(button(3));
      act(() => button(2)!.focus());
      act(() => put(part(1, 3)));
      await waitFor(() => expect(document.activeElement).toBe(button(3)));
    });

    it('a line that is settled between press and click gives it once it goes', async () => {
      await alone(part(1, 2, 3));
      const pressed = button(2)!;
      act(() => pressed.focus());
      fireEvent.pointerDown(pressed, { button: 0, pointerId: 1, pointerType: 'mouse' });
      act(() => put(part(1, 3)));
      expect(pressed.isConnected).toBe(true);
      // The key ends the press without a click.
      fireEvent.keyDown(pressed, { key: 'Escape' });
      expect(pressed.isConnected).toBe(false);
      await waitFor(() => expect(document.activeElement).toBe(button(3)));
    });

    it('the button of the rest that goes gives it to the last line', async () => {
      await alone(part(1, 2, 3, 4, 5, 6, 7, 8, 9));
      const more = screen.getByRole('button', { expanded: false });
      act(() => more.focus());
      act(() => put(part(1, 2, 3)));
      expect(more.isConnected).toBe(false);
      await waitFor(() => expect(at()).toBe('due:3'));
    });
  });
});
