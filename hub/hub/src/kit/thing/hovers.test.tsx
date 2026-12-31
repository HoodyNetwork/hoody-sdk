// The cards of a mailbox, a realm, a Bot and a computer: what each says, that what is not known has no line, and that a computer shows
// the size its own row says.
// drawn: every case needs a made-up clock and pointer, which would change the cases of another file
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ShellDataProvider, type ShellBot, type ShellComputer } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { ComputerHover } from '../controls/ComputerHover';
import { BotHover, MailboxHover, RealmHover } from './Hovers';

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa3';
const borealis: ShellComputer = { id: 'b1b2c3d4e5f60718293a4b5d', name: 'borealis', state: 'running', running: true, place: 'Frankfurt, Germany', flag: '🇩🇪', server: { id: 'aaaaaaaaaaaaaaaaaaaaaaa1', name: 'Bright Lynx' }, serverFacts: { id: 'aaaaaaaaaaaaaaaaaaaaaaa1', kind: 'paid', cpu: 2, ram: 4 } };
const chief: ShellBot = { key: 'chief-key', name: 'Chief', realm: REALM, computer: borealis.id, role: 'Keeps the plan', waiting: true, running: false, ask: 'npm install?', why: 'answer', tasks: 0, at: null };
const Shell = ({ children, realmId = 'all' }: { children: ReactNode; realmId?: string }) => (
  <PagesProvider pages={[{ id: 'computers', path: '/computers' }, { id: 'mail', path: '/mail' }, { id: 'realms', path: '/realms' }, { id: 'bots', path: '/bots' }] as never}>
    <ShellDataProvider value={{ realms: [{ id: REALM, name: 'Acme', computers: 3 }, { id: 'aaaaaaaaaaaaaaaaaaaaaaa4', name: 'Home', computers: null }], realmId, computers: [borealis], menuBots: [chief] }}>{children}</ShellDataProvider>
  </PagesProvider>
);
const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const facts = () => [...card()!.querySelectorAll('dl > div')].map((d) => [d.querySelector('dt')!.textContent, d.querySelector('dd')!.textContent!.replace(/\s/g, ' ')]);
const ways = () => [...card()!.querySelectorAll('a')].map((a) => a.getAttribute('href'));

let under: Element | null = null;
const matches = Element.prototype.matches;
/** Draws a link with this card around it, and rests the pointer on it. */
const rest = (around: (link: ReactNode) => ReactNode) => {
  render(<Shell>{around(<a href="#x">the name</a>)}</Shell>);
  const el = screen.getByRole('link', { name: 'the name' });
  under = el;
  const words = el.closest('span')!;
  fireEvent.pointerEnter(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
  fireEvent.pointerMove(words, { pointerType: 'mouse', clientX: 10, clientY: 10 });
  act(() => { vi.advanceTimersByTime(600); });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  under = null;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) {
    return q === ':hover' ? under !== null && this.contains(under) : matches.call(this, q);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a mailbox', () => {
  it('says the whole address, what is unread, its domain and what is held, and leads to its inbox and its settings', () => {
    rest((a) => <MailboxHover box={{ id: 'm1', address: 'work@ada.hoody.email', unread: 0, held: 2 }}>{a}</MailboxHover>);
    expect(card()).toHaveTextContent('work@ada.hoody.email');
    expect(card()).toHaveTextContent('2 held for you');
    expect(facts()).toEqual([['Unread', '0'], ['Domain', 'ada.hoody.email']]);
    expect(ways()).toEqual(['/mail?mb=m1', '/mail/addresses/m1']);
  });

  it('never says 0 unread where the number is not known', () => {
    rest((a) => <MailboxHover box={{ id: 'm1', address: 'ada@hoody.email' }}>{a}</MailboxHover>);
    expect(facts()).toEqual([['Domain', 'hoody.email']]);
  });
});

describe('a realm', () => {
  it('says its computers and Bots', () => {
    rest((a) => <RealmHover realm={REALM}>{a}</RealmHover>);
    expect(facts()).toEqual([['Computers', '3'], ['Bots', '1']]);
    expect(ways()).toEqual([`/realms/${REALM}`]);
  });

  it.each([['no number is known', 'aaaaaaaaaaaaaaaaaaaaaaa4'], ['the Hub has not listed it', 'aaaaaaaaaaaaaaaaaaaaaaa9']])('has no card where %s, and the link stays', (_, id) => {
    rest((a) => <RealmHover realm={id}>{a}</RealmHover>);
    expect(card()).toBeNull();
  });
});

it('a Bot says what it asks, where it lives, and has no "Last active" when it never was', () => {
  rest((a) => <BotHover bot="chief-key">{a}</BotHover>);
  expect(card()).toHaveTextContent('Needs you');
  expect(card()).toHaveTextContent('npm install?');
  expect(facts()).toEqual([['Computer', 'borealis']]);
});

it('a computer says its server and the size its own row says', () => {
  rest((a) => <ComputerHover id={borealis.id} name="borealis">{a}</ComputerHover>);
  expect(facts().slice(0, 2)).toEqual([['Server', 'Bright Lynx'], ['Size', '2 vCPU · 4 GB']]);
});
