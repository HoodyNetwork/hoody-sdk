// Vitest: the one row for the computers a list could not read, and its panel: never a line per computer in the list, each reason once,
// what can be mended first, and every computer with its one action.
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnreadComputers, type UnreadComputer } from './UnreadComputers';
import { groupUnread, nameParts, unreadSaid } from './UnreadComputers.pure';
import strings from './UnreadComputers.strings.en.json';

afterEach(cleanup);

const one = (name: string, reason: UnreadComputer['reason'], more: Partial<UnreadComputer> = {}): UnreadComputer => ({ id: name, name, reason, href: `/computers?sel=${name}`, ...more });
const LONG = 'render-queue-failed-1791640421211-a7200bb6';

describe('the row', () => {
  it('nothing unread: nothing is drawn', () => {
    expect(render(<UnreadComputers computers={[]} />).container).toBeEmptyDOMElement();
  });
  it('five hundred computers are one row, which counts the faults and not those that are off', () => {
    render(<UnreadComputers computers={[...Array.from({ length: 13 }, (_, i) => one(`bad-${i}`, 'attention')), ...Array.from({ length: 474 }, (_, i) => one(`off-${i}`, 'off'))]} />);
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button')).toHaveTextContent(/^13 computers could not be read$/);
    expect(document.body.textContent).not.toMatch(/bad-|off-/);
  });
  it('a single computer is named', () => {
    render(<UnreadComputers computers={[one('atlas', 'noAnswer')]} />);
    expect(screen.getByRole('button')).toHaveTextContent(/^atlas could not be read$/);
  });
  it('only computers that are off: it says that, and no fault', () => {
    expect(unreadSaid([one('a', 'off'), one('b', 'off')]).kind).toBe('off');
    expect(unreadSaid([one('a', 'off'), one('b', 'starting')]).kind).toBe('rest');
  });
});

describe('the panel', () => {
  it('has each reason once, what can be mended first, and the one action of each computer', async () => {
    const refresh = vi.fn();
    render(<UnreadComputers computers={[one('cedar', 'off'), one(LONG, 'attention'), one('dune', 'noAnswer', { refresh }), one('fjord', 'signedOut', { refresh, signIn: () => <p>the sign-in</p> })]} />);
    await userEvent.click(screen.getByRole('button'));
    const dialog = await screen.findByRole('dialog');
    // Each head with its number beside it.
    expect(within(dialog).getAllByRole('heading', { level: 3 }).map((h) => [h.textContent, h.parentElement?.textContent])).toEqual(
      ['Agent signed out', 'Not read, or only a part', 'Needs attention', 'Off'].map((x) => [x, x + '1']));
    // The whole name for who can't see that it is cut.
    expect(within(dialog).getByRole('link', { name: LONG })).toHaveAttribute('href', expect.stringContaining(LONG));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Refresh: dune' }));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(within(dialog).queryByText('the sign-in')).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Sign in: fjord' }));
    expect(within(dialog).getByText('the sign-in')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Open: cedar' })).toBeInTheDocument();
  });
  it('a long group shows five and opens to all of them', async () => {
    render(<UnreadComputers computers={Array.from({ length: 20 }, (_, i) => one(`c-${i}`, 'off'))} />);
    await userEvent.click(screen.getByRole('button'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(5);
    await userEvent.click(within(dialog).getByRole('button', { name: strings.all.replace('{{count}}', '20') }));
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(20);
  });
});

describe('the words behind it', () => {
  it('a long name is cut in the middle and keeps its end, a short one stays whole', () => {
    expect(nameParts(LONG)).toEqual(['render-queue-failed-1791640421211-', 'a7200bb6']);
    expect(nameParts('atlas')).toEqual(['atlas', '']);
  });
  it('a reason nobody has is left out', () => {
    expect(groupUnread([one('a', 'off'), one('b', 'signedOut')]).map((g) => g.reason)).toEqual(['signedOut', 'off']);
  });
});
