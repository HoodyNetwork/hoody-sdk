// MailFrame: the email's formatted view in a locked frame. These hold:
//   - the frame's attributes, exactly: sandbox "allow-popups allow-popups-to-escape-sandbox", no referrer, allow ""
//   - one new link per mount (a remount and React's double mount mint again; a link is never reused), per Try again
//     and per "Open in a new tab" press, whose fresh link opens through openOutside on the "Open it" press after it
//   - loading until the frame loads, slow after a few seconds (Try again), failed with Try again when no link is made
//   - the one-file Hub shows the text part and "Open formatted view in a new tab", and mints nothing until it is pressed
//   - a text part links only its web addresses; a long run of brackets or dots is drawn at once, and an address longer
//     than 2048 characters stays text
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';

const standalone = vi.hoisted(() => ({ on: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), isStandalone: () => standalone.on }));
const opened = vi.hoisted(() => ({ urls: [] as string[], answer: true }));
vi.mock('../states/openOutside', () => ({ openOutside: (url: string) => { opened.urls.push(url); return opened.answer; } }));

import { bump } from '@core/ctx';
import { boot } from '@core/test/env';
import { toastActionOf, toastQueue } from '../states/Toast.store';
import { MailFrame } from './MailFrame';

const minter = () => {
  let n = 0;
  return vi.fn(() => Promise.resolve(`https://api.example.test/mail/render/${++n}`));
};
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const frame = () => document.querySelector('iframe');

// The test DOM loads no frame page; it logs a NotSupportedError for each frame, which is expected here.
beforeEach(() => { boot(); standalone.on = false; opened.urls = []; opened.answer = true; });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('MailFrame', () => {
  it('draws the frame with exactly the locked sandbox, no referrer and no features', async () => {
    render(<MailFrame mint={minter()} title="Your order" />);
    await flush();
    const f = frame()!;
    expect(f.getAttribute('sandbox')).toBe('allow-popups allow-popups-to-escape-sandbox');
    expect(f.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(f.getAttribute('allow')).toBe('');
    expect(f.getAttribute('src')).toBe('https://api.example.test/mail/render/1');
    expect(f.getAttribute('title')).toBe('Your order');
    expect(f.hasAttribute('srcdoc')).toBe(false);
  });

  it('mints once per mount; a remount and a double mount mint a new link, never the old one', async () => {
    const mint = minter();
    const first = render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    expect(mint).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    expect(mint).toHaveBeenCalledTimes(2);
    expect(frame()!.getAttribute('src')).toBe('https://api.example.test/mail/render/2');
    cleanup();
    const strict = minter();
    render(<StrictMode><MailFrame mint={strict} title="Your order" /></StrictMode>);
    await flush();
    expect(strict).toHaveBeenCalledTimes(2);
    expect(frame()!.getAttribute('src')).toBe('https://api.example.test/mail/render/2');
  });

  it('a re-render with a new mint function mints nothing', async () => {
    const mint = minter();
    const r = render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    r.rerender(<MailFrame mint={() => mint()} title="Your order" />);
    await flush();
    expect(mint).toHaveBeenCalledTimes(1);
  });

  it('loading until the frame loads; then the line is empty', async () => {
    render(<MailFrame mint={minter()} title="Your order" />);
    await flush();
    expect(screen.getByRole('status')).toHaveTextContent('Loading the email…');
    fireEvent.load(frame()!);
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(document.querySelector('[data-mail-frame]')!.getAttribute('data-mail-frame')).toBe('loaded');
  });

  it('slow after a few seconds: says so and Try again mints a new link', async () => {
    vi.useFakeTimers();
    const mint = minter();
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    await act(async () => { vi.advanceTimersByTime(4000); });
    expect(screen.getByRole('status')).toHaveTextContent('taking longer than usual');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await flush();
    expect(mint).toHaveBeenCalledTimes(2);
    expect(frame()!.getAttribute('src')).toBe('https://api.example.test/mail/render/2');
  });

  it('failed: the error state with Try again, which mints again', async () => {
    const mint = vi.fn().mockRejectedValueOnce(new Error('nope')).mockResolvedValue('https://api.example.test/mail/render/9');
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    expect(frame()).toBeNull();
    expect(screen.getByText("Couldn't show this email")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Try again/ }));
    await flush();
    expect(mint).toHaveBeenCalledTimes(2);
    expect(frame()!.getAttribute('src')).toBe('https://api.example.test/mail/render/9');
  });

  it('Open in a new tab mints a fresh link for each press and opens it outside only on the press that follows', async () => {
    const mint = minter();
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    await flush();
    // The link is ready: nothing opened late on its own.
    expect(opened.urls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(opened.urls).toEqual(['https://api.example.test/mail/render/2', 'https://api.example.test/mail/render/3']);
    expect(frame()!.getAttribute('src')).toBe('https://api.example.test/mail/render/1');
  });

  it('the pressed "Open in a new tab" becomes "Open it" with the focus kept, and the ready line is the same live region', async () => {
    render(<MailFrame mint={minter()} title="Your order" />);
    await flush();
    fireEvent.load(frame()!);
    const status = screen.getByRole('status');
    const press = screen.getByRole('button', { name: 'Open in a new tab' });
    act(() => press.focus());
    expect(press).toHaveFocus();
    fireEvent.click(press);
    await flush();
    const next = screen.getByRole('button', { name: 'Open it' });
    expect(next).toBe(press);
    expect(next).toHaveFocus();
    expect(screen.getByRole('status')).toBe(status);
  });

  it('a tab the browser did not open says so', async () => {
    opened.answer = false;
    render(<MailFrame mint={minter()} title="Your order" />);
    await flush();
    fireEvent.load(frame()!);
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    await flush();
    expect(screen.getByRole('status')).toHaveTextContent('Allow pop-ups');
  });

  it('a link refused after a switch of realm says nothing; in the same realm it is told, with Try again', async () => {
    const no: ((e: unknown) => void)[] = [];
    const mint = vi.fn(() => mint.mock.calls.length === 1 ? Promise.resolve('https://api.example.test/mail/render/1') : new Promise<string>((_, rej) => { no.push(rej); }));
    render(<MailFrame mint={mint} title="Your order" />);
    await flush();
    const shown = () => toastQueue().visibleToasts.map((x) => x.content);
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    act(() => { bump('switch'); });
    no[0]!(new Error('left'));
    await flush();
    expect(shown()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Open in a new tab' }));
    no[1]!(new Error('no answer'));
    await flush();
    expect(shown()).toHaveLength(1);
    expect(toastActionOf(shown()[0]!)?.label).toBe('Try again');
    act(() => { for (const x of toastQueue().visibleToasts) toastQueue().close(x.key); });
  });

  it('one-file Hub: the text part and "Open formatted view in a new tab"; nothing is minted before the press', async () => {
    standalone.on = true;
    const mint = minter();
    render(<MailFrame mint={mint} title="Your order" text={'Hello Ada,\nsee https://hoody.com/docs'} />);
    await flush();
    expect(frame()).toBeNull();
    expect(mint).not.toHaveBeenCalled();
    expect(screen.getByText(/Hello Ada/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /hoody\.com\/docs/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open formatted view in a new tab' }));
    await flush();
    expect(opened.urls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Open it' }));
    expect(opened.urls).toEqual(['https://api.example.test/mail/render/1']);
  });

  it('a text part: only its web addresses link; an id and a host in the words stay as written', () => {
    const id = '64f0ada00000000000000001';
    render(<MailFrame mint={minter()} title="Order" plain text={`Order ${id} ships from mx.example.com. Track it at https://shop.example.com/track, thanks.`} />);
    const text = document.querySelector('[data-mail-frame="plain"]')!.textContent ?? '';
    expect(text).toContain(`Order ${id} ships from mx.example.com.`);
    expect(text).toContain(', thanks.');
    const links = Array.from(document.querySelectorAll('a'));
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['https://shop.example.com/track']);
  });

  it('a text part: paired round brackets stay in a link; an unpaired closing one and end punctuation stay text', () => {
    render(<MailFrame mint={minter()} title="Wiki" plain text={'See https://en.example.org/wiki/Foo_(bar). (Or https://a.example.com/x_(y)_z) and (https://b.example.com/p).'} />);
    const links = Array.from(document.querySelectorAll('a')).map((l) => l.getAttribute('href'));
    expect(links).toEqual(['https://en.example.org/wiki/Foo_(bar)', 'https://a.example.com/x_(y)_z', 'https://b.example.com/p']);
    const text = document.querySelector('[data-mail-frame="plain"]')!.textContent ?? '';
    expect(text).toContain('https://en.example.org/wiki/Foo_(bar). (Or');
    expect(text).toContain('https://b.example.com/p).');
  });

  // A sender's text must not be able to stall the page: each case is drawn in a few milliseconds (the bound leaves
  // room for a busy machine; a cost that grows with the square of the run takes many seconds here).
  const drawn = (text: string) => {
    const t0 = performance.now();
    render(<MailFrame mint={minter()} title="Long" plain text={text} />);
    return performance.now() - t0;
  };
  const hrefs = () => Array.from(document.querySelectorAll('a')).map((l) => l.getAttribute('href'));

  it('a text part: a long run of closing brackets after an address is drawn at once, as text', () => {
    const run = ')'.repeat(50_000);
    expect(drawn(`See https://a.example.com/x${run} now`)).toBeLessThan(2000);
    expect(hrefs()).toEqual([]);
    expect(document.querySelector('[data-mail-frame="plain"]')!.textContent).toBe(`See https://a.example.com/x${run} now`);
  });

  it('a text part: a long run of dots after an address is drawn at once, as text', () => {
    const run = '.'.repeat(100_000);
    expect(drawn(`See https://a.example.com/x${run}y`)).toBeLessThan(2000);
    expect(hrefs()).toEqual([]);
  });

  it('a text part of a million closing brackets after an address is drawn at once', () => {
    expect(drawn(`https://a.example.com/x${')'.repeat(1_000_000)}`)).toBeLessThan(2000);
    expect(hrefs()).toEqual([]);
  });

  it('a text part: many addresses, each with a long run of closing brackets inside the 2048 bound, are drawn at once and each links', () => {
    // Each address stays within 2048 characters, so each one is trimmed: the trim must cost its length, not its square.
    // The 30 s limit lets a slow trim fail on the time it took, not on the runner's time limit.
    const one = `https://a.example.com/x${')'.repeat(2000)} `;
    expect(drawn(one.repeat(400))).toBeLessThan(2000);
    expect(hrefs()).toEqual(Array<string>(400).fill('https://a.example.com/x'));
  }, 30_000);

  it('a text part: an address longer than 2048 characters stays text whole; the next address still links', () => {
    // Letters that are not hex digits: a long hex run is drawn masked, as an id, which would hide what is checked here.
    const long = `https://a.example.com/${'x'.repeat(3000)}`;
    render(<MailFrame mint={minter()} title="Long" plain text={`Open ${long} or https://c.example.com/ok.`} />);
    expect(hrefs()).toEqual(['https://c.example.com/ok']);
    expect(document.querySelectorAll('[data-mail-frame="plain"] button')).toHaveLength(0);
    expect(document.querySelector('[data-mail-frame="plain"]')!.textContent).toContain(`Open ${long} or`);
  });

  it('a text part: an address of up to 2048 characters still links, its unpaired brackets and dots trimmed', () => {
    const path = 'p'.repeat(1500);
    render(<MailFrame mint={minter()} title="Long" plain text={`(See https://a.example.com/${path}_(q)${')'.repeat(300)}...!, then)`} />);
    expect(hrefs()).toEqual([`https://a.example.com/${path}_(q)`]);
  });

  it('a text part with no web address is its words alone, with no link', () => {
    render(<MailFrame mint={minter()} title="Code" plain text="Your code is 0123456789abcdef01234567 at hoody.email" />);
    expect(document.querySelector('[data-mail-frame="plain"]')!.textContent).toBe('Your code is 0123456789abcdef01234567 at hoody.email');
    expect(document.querySelectorAll('a')).toHaveLength(0);
  });

  it('one-file Hub with no text part: says so', async () => {
    standalone.on = true;
    render(<MailFrame mint={minter()} title="Your order" />);
    await flush();
    expect(screen.getByText('This email has no plain text version.')).toBeInTheDocument();
  });
});
