import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SourceError, defineRoute } from '@core';
import { StateBody } from '../layouts/anatomy/StateBody';
import { ComputerReads } from './ComputerReads';
import type { ReadReason } from './computerRead';
import strings from './GroupNotes.strings.en.json';

afterEach(() => { cleanup(); vi.useRealTimers(); });

// Who answered: a program on the computer (agent scope) or the Hoody API (base scope).
const programRead = defineRoute({ method: 'GET', path: '/computer-reads-test/program', scope: 'agent', realm: 'none' });
const hoodyRead = defineRoute({ method: 'GET', path: '/computer-reads-test/hoody', scope: 'base' });
const refusal = (status: number, route: { method: string; path: string }) => new SourceError('forbidden', null, status, { route: `${route.method} ${route.path}` });
/** What a screen reader hears: the polite status beside the notice, never the countdown or the opened list. */
const heard = () => screen.getByRole('status');

describe('computer read notices', () => {
  const reasons: ReadReason[] = [
    'stopped', 'starting', 'attention', 'address', 'signedOut', 'signInUnsure', 'hoodyAway', 'signIn', 'realm', 'chooseRealm', 'locked', 'rulesPending', 'refused', 'password', 'access',
    'permission', 'paused', 'update', 'timeout', 'unreachable', 'service', 'rate', 'unknown',
  ];
  for (const reason of reasons) {
    it(`shows ${reason} alone and in a group`, async () => {
      const first = { id: 'a', name: 'atlas', reason };
      const second = { id: 'b', name: 'borealis', reason };
      const { rerender } = render(<ComputerReads failures={[first]} />);
      const words = strings[`read.${reason}`];
      expect(heard()).toHaveTextContent('atlas: ' + words);
      expect(screen.getByText('atlas: ' + words)).toBeInTheDocument();
      expect(screen.queryByRole('button', { expanded: false })).toBeNull();
      rerender(<ComputerReads failures={[first, second]} />);
      const title = strings[`read.group.${reason}_other`].replace('{{count}}', '2');
      const summary = screen.getByRole('button', { name: title, expanded: false });
      await userEvent.click(summary);
      expect(screen.getByText('atlas: ' + words)).toBeInTheDocument();
      expect(screen.getByText('borealis: ' + words)).toBeInTheDocument();
      // The opened list is not announced: the status says the summary only.
      expect(heard()).toHaveTextContent(title);
      expect(heard()).not.toHaveTextContent('borealis');
    });
  }

  it('uses one line for one failure, with a support code only behind Details', async () => {
    render(<ComputerReads failures={[{ id: 'a', name: 'atlas', error: { code: 'BAD_ANSWER', status: 422, message: 'private body' }, retry: vi.fn() }]} />);
    expect(heard()).toHaveTextContent('atlas: ' + strings['read.unknown']);
    expect(screen.queryByText('BAD_ANSWER')).toBeNull();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(await screen.findByText('BAD_ANSWER')).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('private body');
  });

  it('names a missing shared permission and hides ids, routes and unknown codes', () => {
    const error = new SourceError('not_sent', 'TOKEN_LACKS', null, { perm: 'resources.bot_urls' });
    const name = 'c0a7150000000000000000a1';
    render(<ComputerReads failures={[{ id: 'a', name, error }]} />);
    const line = heard();
    expect(line).toHaveTextContent('Bot links');
    expect(line).not.toHaveTextContent(name);
    expect(line).not.toHaveTextContent(/TOKEN_LACKS|resources\.bot_urls/);
  });

  it('groups errors in one notice and only sends the requested read, never a start', async () => {
    const retry = vi.fn();
    const other = vi.fn();
    const start = vi.fn();
    render(<ComputerReads failures={[
      { id: 'a', name: 'atlas', error: { status: 504 }, retry },
      { id: 'b', name: 'borealis', reason: 'stopped', action: { label: 'Start computer', onPress: start } },
      { id: 'c', name: 'cedar', error: { status: 504 }, retry: other },
      { id: 'd', name: 'dune', reason: 'attention', retry: other },
    ]} />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    const title = screen.getByRole('button', { name: /2 computers didn’t answer in time.*1 computer is stopped/ });
    title.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Try again on atlas' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(other).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: strings['read.retryAll'] }));
    expect(retry).toHaveBeenCalledTimes(2);
    expect(other).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Start computer on borealis' }));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it('holds busy while a targeted retry is in flight', async () => {
    let done!: () => void;
    const retry = vi.fn(() => new Promise<void>((resolve) => { done = resolve; }));
    render(<ComputerReads failures={[{ id: 'a', reason: 'timeout', retry }]} />);
    const button = screen.getByRole('button', { name: 'Try again' });
    await userEvent.click(button);
    await userEvent.click(button);
    expect(retry).toHaveBeenCalledTimes(1);
    await act(async () => { done(); });
    expect(button).toBeEnabled();
  });

  it('releases each completed retry without waiting for the slowest computer', async () => {
    let done!: () => void;
    const slow = vi.fn(() => new Promise<void>((resolve) => { done = resolve; }));
    const fast = vi.fn();
    render(<ComputerReads failures={[
      { id: 'a', name: 'atlas', reason: 'timeout', retry: slow },
      { id: 'b', name: 'borealis', reason: 'timeout', retry: fast },
    ]} />);
    await userEvent.click(screen.getByRole('button', { expanded: false }));
    await userEvent.click(screen.getByRole('button', { name: strings['read.retryAll'] }));
    expect(screen.getByRole('button', { name: 'Try again on atlas' })).toHaveAttribute('data-pending', 'true');
    await userEvent.click(screen.getByRole('button', { name: 'Try again on borealis' }));
    expect(slow).toHaveBeenCalledTimes(1);
    expect(fast).toHaveBeenCalledTimes(2);
    await act(async () => { done(); });
  });

  it('respects Retry-After through redraw and does not retry on its own', () => {
    vi.useFakeTimers();
    const retry = vi.fn();
    const failures = [{ id: 'a', error: { status: 429, retryAfterMs: 2100 }, retry }];
    const { rerender } = render(<ComputerReads failures={failures} />);
    expect(screen.getByText(/Try again in 3 s\./)).toBeInTheDocument();
    // The countdown ticks outside the live region: a screen reader hears the reason once, not every second.
    expect(heard()).toHaveTextContent(strings['read.rate']);
    expect(heard()).not.toHaveTextContent(/Try again in/);
    act(() => vi.advanceTimersByTime(1000));
    rerender(<ComputerReads failures={failures} />);
    expect(screen.getByText(/Try again in 2 s\./)).toBeInTheDocument();
    expect(heard()).not.toHaveTextContent(/Try again in/);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled();
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
    expect(retry).not.toHaveBeenCalled();
  });

  it('reads a 401 from a program on the computer as its access settings and a plain 403 as the program’s own no, never as "sign in again"', () => {
    const { rerender } = render(<ComputerReads failures={[{ id: 'a', name: 'atlas', error: refusal(401, programRead) }]} />);
    expect(heard()).toHaveTextContent('atlas: ' + strings['read.password']);
    expect(document.body.textContent).not.toContain(strings['read.signIn']);
    rerender(<ComputerReads failures={[{ id: 'a', name: 'atlas', error: refusal(403, programRead) }]} />);
    expect(heard()).toHaveTextContent('atlas: ' + strings['read.refused']);
    // Only the Hoody API's own 401 asks to sign in again.
    rerender(<ComputerReads failures={[{ id: 'a', name: 'atlas', error: refusal(401, hoodyRead) }]} />);
    expect(heard()).toHaveTextContent('atlas: ' + strings['read.signIn']);
  });

  it("keeps the page's own words for a reason it names, and the kit's for any other", () => {
    const words = { password: 'The access settings keep the Hub from reading its tunnels.' };
    const open = vi.fn();
    const { rerender } = render(<ComputerReads failures={[{ id: 'a', error: refusal(401, programRead), action: { label: 'Open access settings', onPress: open } }]} words={words} />);
    expect(heard()).toHaveTextContent(words.password);
    expect(screen.getByRole('button', { name: 'Open access settings' })).toBeInTheDocument();
    rerender(<ComputerReads failures={[{ id: 'a', error: { status: 504 } }]} words={words} />);
    expect(heard()).toHaveTextContent(strings['read.timeout']);
  });

  it('a busy computer never holds back the grouped retry of the others', async () => {
    let done!: () => void;
    const slow = vi.fn(() => new Promise<void>((resolve) => { done = resolve; }));
    const fast = vi.fn();
    render(<ComputerReads failures={[
      { id: 'a', name: 'atlas', reason: 'timeout', retry: slow },
      { id: 'b', name: 'borealis', reason: 'timeout', retry: fast },
    ]} />);
    await userEvent.click(screen.getByRole('button', { expanded: false }));
    await userEvent.click(screen.getByRole('button', { name: 'Try again on atlas' }));
    const all = screen.getByRole('button', { name: strings['read.retryAll'] });
    expect(all).toBeEnabled();
    await userEvent.click(all);
    expect(fast).toHaveBeenCalledTimes(1);
    expect(slow).toHaveBeenCalledTimes(1);
    await act(async () => { done(); });
  });

  it('keeps what failed and why apart, for the eye and for a screen reader', () => {
    render(<ComputerReads failures={[{ id: 'a', context: 'Loops could not be read', reason: 'service' }]} />);
    expect(heard().textContent).toBe(`Loops could not be read ${strings['read.service']}`);
    // The gap for the eye: the rule names the element where it stands.
    const title = screen.getByText('Loops could not be read');
    expect(title.matches('span[role="status"] > strong')).toBe(true);
    const css = readFileSync(join(import.meta.dirname, 'ComputerReads.module.css'), 'utf8');
    expect(css).toMatch(/\.words > span > strong \{\s*margin-inline-end:/);
  });

  it('the readFailed pane state draws the same notice where the body goes, with the page words, and never the body', () => {
    const failures = [{ id: 'a', context: 'Agents could not be read. ', error: refusal(401, programRead), action: { label: 'Open access settings', onPress: vi.fn() } }];
    const words = { password: 'The access settings keep the Hub from reading its agents.' };
    // the same markup, but for the ids React Aria generates per render
    const markup = (el: Element) => el.innerHTML.replace(/ id="react-aria-[^"]*"/g, '');
    const alone = render(<ComputerReads failures={failures} words={words} />);
    const html = markup(alone.container);
    alone.unmount();
    const { container } = render(<StateBody state={{ kind: 'readFailed', failures, words }} empty={undefined} primary={undefined}><p>rows</p></StateBody>);
    expect(markup(container)).toBe(html);
    expect(heard()).toHaveTextContent(words.password);
    expect(screen.queryByText('rows')).toBeNull();
  });
});
