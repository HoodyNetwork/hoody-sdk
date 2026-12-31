// Vitest: Bot log rows of an exchange with another Bot. A row with a whole `peer` mark is drawn as from a Bot whatever its
// role (a Bot bubble, a line saying which Bot asked, "From a Bot, not a person"); a malformed mark fails closed (a neutral
// "Bot exchange" row, never a person's message); a mark with the other Bot's name says it ("Question from Sales", "Answer
// to Sales"); a row with no mark is drawn exactly as before.
// eslint-disable-next-line no-restricted-imports -- a router harness for the links the log draws, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { describe, expect, it } from 'vitest';
import { logOf, type LogRow } from './data';
import { LogItem } from './parts/ActivityTab';
import strings from './parts/Peers.strings.en.json';

const PID = 'bp_' + 'a'.repeat(24);
const MID = (n: number) => `pm_${String(n).padStart(24, '0')}`;

async function draw(rows: readonly LogRow[]): Promise<HTMLElement> {
  const ui = (
    <ul aria-label="log">
      {rows.map((r) => (
        <LogItem key={r.seq} row={r} />
      ))}
    </ul>
  );
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  let host: HTMLElement | null = null;
  await act(async () => {
    host = render(
      <CoreQueryProvider>
        <RouterProvider router={router} />
      </CoreQueryProvider>,
    ).container;
    await router.load();
  });
  return host as unknown as HTMLElement;
}

const raw = (rows: unknown[]) => ({ items: rows, has_more: false });
const mark = (dir: 'in' | 'out', n: number) => ({ dir, pair_id: PID, message_id: MID(n) });
const li = (seq: number) => document.querySelector(`li[data-seq="${seq}"]`) as HTMLElement;

describe('Bot log rows with a peer mark', () => {
  it('a question from another Bot and this Bot answer, and a question this Bot asked, say which Bot asked', async () => {
    const page = logOf(
      raw([
        { seq: 1, role: 'user', text: 'What is the stock for SKU 4?', at: '2026-12-09T10:00:00Z', peer: mark('in', 1) },
        { seq: 2, role: 'bot', text: 'Twelve.', at: '2026-12-09T10:00:05Z', peer: mark('in', 1) },
        { seq: 3, role: 'bot', text: 'Asking Ops.', at: '2026-12-09T10:01:00Z', peer: mark('out', 2) },
        { seq: 4, role: 'user', text: 'Done at 3.', at: '2026-12-09T10:01:05Z', peer: mark('out', 2) },
        { seq: 5, role: 'bot', text: 'Plain reply.', at: '2026-12-09T10:02:00Z' },
      ]),
    );
    expect(page.rows.map((r) => r.peer?.dir)).toEqual(['in', 'in', 'out', 'out', undefined]);
    await draw(page.rows);
    expect(screen.getByText(strings['peers.log.askedIn'], { exact: false })).toBeInTheDocument();
    expect(screen.getByText(strings['peers.log.answerIn'], { exact: false })).toBeInTheDocument();
    expect(screen.getAllByText(strings['peers.log.askedOut'], { exact: false })).toHaveLength(2);
    // The mark shows on every row that would otherwise read as a person's (role user); a Bot's own rows are a Bot's anyway.
    expect(screen.getAllByText(strings['peers.log.mark'])).toHaveLength(2);
    expect(document.querySelectorAll('li[data-peer]')).toHaveLength(4);
  });

  it('a row with a mark is drawn as a Bot bubble whatever its role, never as a person', async () => {
    await draw(logOf(raw([
      { seq: 1, role: 'user', text: 'From the other Bot', at: '2026-12-09T10:00:00Z', peer: mark('in', 1), sender: { via: 'telegram', who: 'Sam' } },
      { seq: 2, role: 'bot', text: 'A reply', at: '2026-12-09T10:00:05Z' },
    ])).rows);
    expect(li(1).className).toBe(li(2).className);
    expect(screen.queryByText('Sam', { exact: false })).toBeNull();
  });

  it('a malformed mark fails closed: a neutral Bot exchange row, never a person', async () => {
    for (const bad of [{}, 'x', [], { dir: 'sideways', pair_id: PID, message_id: MID(1) }, { dir: 'in', pair_id: 'bp_123', message_id: MID(1) }, { pair_id: PID, direction: 'answer', name: 'Sales' }]) {
      document.body.innerHTML = '';
      const rows = logOf(raw([
        { seq: 1, role: 'user', text: 'hello', at: '2026-12-09T10:00:00Z', peer: bad },
        { seq: 2, role: 'bot', text: 'A reply', at: '2026-12-09T10:00:05Z' },
      ])).rows;
      expect(rows[0]?.peer).toEqual({ dir: null, pairId: '', messageId: '', name: null });
      await draw(rows);
      expect(li(1).getAttribute('data-peer')).toBe('unknown');
      expect(li(1).className).toBe(li(2).className);
      expect(screen.getByText(strings['peers.log.exchange'], { exact: false })).toBeInTheDocument();
      expect(screen.getByText(strings['peers.log.mark'])).toBeInTheDocument();
    }
  });

  it("with the other Bot's name: \"Question from <name>\", \"Answer to <name>\", \"Asked <name>\"; the name is drawn as text", async () => {
    const named = (dir: 'in' | 'out', n: number, name: string) => ({ ...mark(dir, n), name });
    const page = logOf(
      raw([
        { seq: 1, role: 'user', text: 'What is the stock for SKU 4?', at: '2026-12-09T10:00:00Z', peer: named('in', 1, 'Chief') },
        { seq: 2, role: 'bot', text: 'Twelve.', at: '2026-12-09T10:00:05Z', peer: named('in', 1, 'Chief') },
        { seq: 3, role: 'runtime', kind: 'peer', text: '[peer] Asked', at: '2026-12-09T10:01:00Z', peer: named('out', 2, '<b>Sales</b>') },
      ]),
    );
    expect(page.rows.map((r) => r.peer?.name)).toEqual(['Chief', 'Chief', '<b>Sales</b>']);
    await draw(page.rows);
    expect(screen.getByText(strings['peers.log.askedInNamed'].replace('{{name}}', 'Chief'), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(strings['peers.log.answerInNamed'].replace('{{name}}', 'Chief'), { exact: false })).toBeInTheDocument();
    expect(screen.getByText(strings['peers.log.askedOutNamed'].replace('{{name}}', '<b>Sales</b>'), { exact: false })).toBeInTheDocument();
    expect(document.querySelector('b')).toBeNull();
    expect(screen.queryByText(strings['peers.log.askedIn'], { exact: false })).toBeNull();
  });

  it('a name that is not one line of 1 to 40 characters fails the whole mark closed', async () => {
    for (const name of ['', '   ', 'x'.repeat(41), 'two\nlines', 7, null]) {
      document.body.innerHTML = '';
      const rows = logOf(raw([{ seq: 1, role: 'user', text: 'hello', at: '2026-12-09T10:00:00Z', peer: { ...mark('in', 1), name } }])).rows;
      expect(rows[0]?.peer, JSON.stringify(name)).toEqual({ dir: null, pairId: '', messageId: '', name: null });
      await draw(rows);
      expect(screen.getByText(strings['peers.log.exchange'], { exact: false })).toBeInTheDocument();
    }
  });

  it('a runtime line of an exchange says which Bot asked', async () => {
    const page = logOf(raw([{ seq: 1, role: 'runtime', kind: 'error', text: 'Too long', at: '2026-12-09T10:00:00Z', peer: mark('out', 1) }]));
    await draw(page.rows);
    expect(screen.getByText(strings['peers.log.askedOut'], { exact: false })).toBeInTheDocument();
  });
});

describe('Bot log rows without a peer mark', () => {
  it('render exactly as before: a missing or null mark is no mark', async () => {
    const base = [
      { seq: 1, role: 'user', text: 'Hello', at: '2026-12-09T10:00:00Z', sender: { via: 'telegram', who: 'Sam' } },
      { seq: 2, role: 'bot', text: 'Hi Sam.', at: '2026-12-09T10:00:05Z' },
      { seq: 3, role: 'runtime', kind: 'error', text: 'Oops', at: '2026-12-09T10:00:06Z' },
      // A cut row, with its whole text in a fold.
      { seq: 4, role: 'runtime', kind: 'error', text: 'Oops '.repeat(90), at: '2026-12-09T10:00:07Z' },
    ];
    const plain = await draw(logOf(raw(base)).rows);
    // Copy's button, a row's fold and the mark of who wrote (Telegram) have ids made anew on each draw (a fold names its own in
    // aria-controls and aria-labelledby too): only the made-up part is left out, and everything else is compared, those attributes included.
    const drawn = (el: HTMLElement) => el.innerHTML.replace(/react-aria-[^" ]*/g, 'react-aria').replace(/\b_r_[0-9a-z]+_/g, 'react-id');
    const html = drawn(plain);
    expect(html).toContain('aria-controls="react-aria"');
    expect(html).toContain('id="react-id"');
    for (const none of [null, undefined]) {
      const rows = logOf(raw(base.map((r) => ({ ...r, peer: none })))).rows;
      expect(rows.every((r) => !('peer' in r))).toBe(true);
      document.body.innerHTML = '';
      const again = await draw(rows);
      expect(drawn(again)).toBe(html);
    }
    expect(screen.queryByText(strings['peers.log.mark'])).toBeNull();
  });
});

describe('Bot log rows with a name cleaning leaves empty', () => {
  it('a name of only characters the page drops (zero-width, bidi) is drawn as no name, never "Question from "', async () => {
    const page = logOf(raw([{ seq: 1, role: 'user', text: 'Hi', at: '2026-12-09T10:00:00Z', peer: { ...mark('in', 1), name: '​‮' } }]));
    expect(page.rows[0]?.peer?.name).toBe('​‮');
    await draw(page.rows);
    expect(screen.getByText(strings['peers.log.askedIn'], { exact: false })).toBeInTheDocument();
    expect(screen.queryByText(strings['peers.log.askedInNamed'].replace('{{name}}', '').trim(), { exact: false })).toBeNull();
  });
});
