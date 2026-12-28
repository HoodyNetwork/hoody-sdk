// AddressCard: which addresses get the card, what it says, and that it says nothing that is not certain. Drawn as a reply draws
// them: a mark (LinkMark, the kit's TextButton) and a plain address (the kit's Link, which hides a computer's ids).
// drawn: every case needs a made-up clock and place and its own list of computers, which would change the cases of another file
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLink } from '@core';
import { proxyDomain, setProxyDomain } from '@core/hosts';
import { ShellDataProvider, type ShellComputer, type ShellData } from '../../shell/context';
import { Link } from '../controls/Link';
import { installLanguage } from '../lang';
import { AddressCard } from './AddressCard';
import { LinkHost, type LinkHostValue, markOf } from './linkHost';
import { LinkMark } from './LinkMark';

const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const DOMAIN = 'computers.cloud.test';
const address = (what: string, { server = 'fsn-1', domain = DOMAIN, project = P } = {}) => `https://${project}-${C}-${what}.${server}.${domain}/`;
const ATLAS: ShellComputer = { id: C, project: P, name: 'atlas', state: 'running', flag: 'DE', server: { name: 'Shop server', host: 'fsn-1', city: 'Falkenstein' } };
const shell = (computers: ShellComputer[] = [ATLAS]): ShellData => ({ realms: [], realmId: 'all', computers });
const HOST: LinkHostValue = {
  realm: 'all', lives: null, runs: null, computers: { rows: [{ id: C, project_id: P, name: 'atlas', status: 'running' }], complete: true, failed: false },
  want: () => undefined, openHub: () => undefined,
};

const before = proxyDomain();
beforeEach(() => {
  setProxyDomain(DOMAIN);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  // The test page has no layout: the words get a place on it, so the card finds one.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 60, 20));
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); });
  vi.useRealTimers();
  setProxyDomain(before);
  vi.restoreAllMocks();
});

const within = (data: ShellData, node: ReactNode) => <ShellDataProvider value={data}>{node}</ShellDataProvider>;
const Marked = ({ href, host = HOST }: { href: string; host?: LinkHostValue }) => {
  const mark = markOf(readLink(href, { proxy: DOMAIN, origin: '' })!, host);
  return <LinkHost value={host}>{mark && <LinkMark mark={mark} />}</LinkHost>;
};
const drawMark = (href: string, data = shell(), host = HOST) => render(within(data, <Marked href={href} host={host} />));
const drawLink = (href: string, data = shell()) => render(within(data, <AddressCard href={href} tip="Opens it"><Link href={href}>the address</Link></AddressCard>));

const card = () => document.querySelector<HTMLElement>('[data-hover-card]');
const button = () => screen.getAllByRole('button').find((b) => !b.hasAttribute('aria-haspopup'))!;
/** The keyboard's focus rests on it. */
const rest = (el: HTMLElement) => {
  act(() => { fireEvent.keyDown(document.body, { key: 'Tab' }); el.focus(); });
  act(() => { vi.advanceTimersByTime(500); });
  return card();
};
const lines = () => [...card()!.querySelectorAll('p, dt, dd')].map((x) => x.textContent);

describe('an address of a computer in the list', () => {
  it('a mark names the thing in its own words and the server beside it, and nothing to press; no request is sent', () => {
    const sent = vi.spyOn(globalThis, 'fetch');
    drawMark(address('files-1'));
    expect(rest(button())).not.toBeNull();
    expect(lines()).toEqual(['atlas · Files 1', 'Server', expect.stringMatching(/Shop server.*Falkenstein · Germany$/)]);
    expect(card()!.querySelector('a, button')).toBeNull();
    expect(document.body.innerHTML, 'no id is ever written out').not.toMatch(/[ab]{24}/);
    expect(sent).not.toHaveBeenCalled();
  });

  it('the link is one element from the first drawing on, with the focus on it: the list arrives, the address changes, the list goes', () => {
    const drawn = (href: string, data: ShellData) => within(data, <AddressCard href={href} tip="Opens it"><Link href="https://example.org/">the address</Link></AddressCard>);
    const { rerender } = render(drawn(address('files-1'), shell([])));
    const link = screen.getByText(/the address/).closest<HTMLElement>('a, button')!;
    act(() => { fireEvent.keyDown(document.body, { key: 'Tab' }); link.focus(); });
    const same = () => {
      expect(link.isConnected).toBe(true);
      expect(document.activeElement).toBe(link);
    };
    expect(link).not.toHaveAccessibleDescription(/\bServer\b/);
    rerender(drawn(address('files-1'), shell()));
    same();
    expect(link).toHaveAccessibleDescription(/server shop server/i);
    act(() => { vi.advanceTimersByTime(500); });
    expect(lines()[0], 'who stands on it already gets the card').toBe('atlas · Files 1');
    rerender(drawn(address('files-2'), shell()));
    same();
    expect(lines()[0]).toBe('atlas · Files 2');
    rerender(drawn(address('files-2'), shell([])));
    same();
    expect(card()).toBeNull();
    expect(link.getAttribute('aria-describedby') ?? '', 'no description that is gone').toBe('');
  });

  it('two instances of one program are told apart', () => {
    const { unmount } = drawMark(address('files-1'));
    rest(button());
    expect(lines()[0]).toBe('atlas · Files 1');
    unmount();
    drawMark(address('files-2'));
    rest(button());
    expect(lines()[0]).toBe('atlas · Files 2');
  });

  it('the button is described from the start, the country in words', () => {
    drawMark(address('http-3000'));
    expect(card()).toBeNull();
    expect(button()).toHaveAccessibleName('Open atlas · port 3000');
    expect(button()).toHaveAccessibleDescription('Server Shop server Falkenstein · Germany');
  });

  it('the country is said in the Hub\'s language', () => {
    installLanguage('de', {}, ['de']);
    try {
      drawMark(address('files-1'));
      expect(button()).toHaveAccessibleDescription(/Deutschland/);
    } finally {
      installLanguage('en', null, []);
    }
  });

  it('a plain address, whose link hides the ids, has the same card and the same description', () => {
    drawLink(address('files-1'));
    const link = screen.getByText(/the address/).closest<HTMLElement>('a, button')!;
    expect(link).toHaveAccessibleDescription(/server shop server/i);
    rest(link);
    expect(lines()).toEqual(['atlas · Files 1', 'Server', expect.stringMatching(/Shop server/)]);
    expect(document.body.innerHTML).not.toMatch(/[ab]{24}/);
  });

  it('a press on the mark opens the address and leaves no card', () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    drawMark(address('files-1'));
    expect(rest(button())).not.toBeNull();
    fireEvent.pointerDown(button(), { pointerType: 'mouse', button: 0 });
    expect(card()).toBeNull();
    fireEvent.pointerUp(button(), { pointerType: 'mouse', button: 0 });
    fireEvent.click(button(), { detail: 1 });
    expect(opened).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(2000); });
    expect(card()).toBeNull();
  });
});

describe('what is not certain gets no card, only the plain tip', () => {
  const plain = (el: HTMLElement) => {
    expect(rest(el)).toBeNull();
    expect(document.body.textContent).not.toContain('Shop server');
  };

  it('the address names another server than the one the computer runs on now', () => {
    drawMark(address('files-1', { server: 'hel-1' }));
    plain(button());
  });

  it('the computer is not in the list the shell has read', () => {
    drawMark(address('files-1'), shell([]));
    plain(button());
  });

  it('the row belongs to another project, or its server is not known', () => {
    const { unmount } = drawMark(address('files-1'), shell([{ ...ATLAS, project: 'c'.repeat(24) }]));
    plain(button());
    unmount();
    drawMark(address('files-1'), shell([{ ...ATLAS, server: undefined }]));
    plain(button());
  });

  it('the mark itself does not know whose computer it is: its list failed, or is still being read', () => {
    const { unmount } = drawMark(address('files-1'), shell(), { ...HOST, computers: { rows: HOST.computers!.rows, complete: false, failed: true } });
    plain(button());
    unmount();
    drawMark(address('files-1'), shell(), { ...HOST, computers: null });
    plain(button());
  });

  it.each([
    ['another site', 'https://example.org/files'],
    ['an address that only looks like the computer, on another site', address('files-1', { domain: 'example.org' })],
    ['a script, which runs when it is opened', address('exec-1')],
    ['one that carries a sign-in', `https://ada:word@${P}-${C}-files-1.fsn-1.${DOMAIN}/`],
  ])('%s', (_, href) => {
    drawLink(href);
    const link = screen.getByText(/the address/).closest<HTMLElement>('a, button');
    if (link) plain(link);
    expect(card()).toBeNull();
    expect(document.body.textContent).not.toContain('Shop server');
  });
});
