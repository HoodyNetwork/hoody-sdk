// Vitest: the order of the overview (the question, what waits, who works, what is finished, the computers in one line), what is answered in place, and which computers stand there where not all of them do.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { setAskForFixtures } from '@kit/ask';
import { resetActionHolds } from '../data';
import page from '../page';
import type { YardPlace } from '../parts/useYard';
import home from '../strings.en.json';
import '../testWaits';
import { firstOf } from './Now';
import { Few } from './pieces';
import strings from './strings.en.json';

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
});
afterEach(() => setAskForFixtures(false));

const idOf = (n: number) => n.toString(16).padStart(24, 'a');
const place = (n: number, displayState: string) => ({
  computer: { id: idOf(n), name: `computer-${n}`, running: displayState === 'running', state: displayState, displayState, handle: `computer-${n}.aaaa` },
  state: displayState === 'running' ? 'ok' : 'off',
  bots: [],
  again: () => undefined,
}) as unknown as YardPlace;

const open = async () => {
  await renderPage(page, { state: 'attention' });
  const waits = await screen.findByRole('region', { name: home['needs.title'] }, { timeout: 5000 });
  await waitFor(() => expect(waits.querySelector('[data-need]')).not.toBeNull(), { timeout: 5000 });
  return { waits };
};

it('the question comes first, then what waits, who works, what is finished; the computers last, and no fold with the rest under them', async () => {
  const { waits } = await open();
  const order = [
    document.querySelector('textarea'),
    waits,
    screen.getByRole('region', { name: strings.works }),
    screen.getByRole('region', { name: strings.done }),
    screen.getByRole('list', { name: strings.computers }),
  ];
  expect(order).not.toContain(null);
  for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING, `part ${i}`).toBeTruthy();
  expect(document.querySelectorAll('[data-tile]')).toHaveLength(0);
});

it('what has its place in the menu is not said again', async () => {
  await open();
  expect(screen.queryByRole('button', { name: home['cards.more'] })).toBeNull();
  for (const key of ['actions.board', 'actions.script', 'actions.schedule', 'actions.keys', 'actions.vault', 'actions.computer'] as const) expect(screen.queryByRole('link', { name: home[key] }), key).toBeNull();
});

it('a list shows its first lines, and one press all of them', async () => {
  const only = { ...page, load: () => Promise.resolve({ default: () => <main><h1>Alone</h1><Few most={3}>{[1, 2, 3, 4, 5].map((n) => <li key={n}>{`Line ${n}`}</li>)}</Few></main> }) };
  await renderPage(only as unknown as typeof page);
  await screen.findByRole('heading', { name: 'Alone' });
  const lines = () => screen.getAllByText(/^Line /).map((x) => x.textContent);
  expect(lines()).toEqual(['Line 1', 'Line 2', 'Line 3']);
  const user = userEvent.setup();
  await user.click(screen.getByRole('button', { name: strings.more_other.replace('{{count}}', '2') }));
  expect(lines()).toHaveLength(5);
  await user.click(screen.getByRole('button', { name: strings.less }));
  expect(lines()).toHaveLength(3);
});

describe('which computers stand there', () => {
  const all = [place(1, 'running'), place(2, 'running'), place(3, 'running'), place(4, 'running'), place(5, 'stopped'), place(6, 'failed')];
  const names = (list: readonly YardPlace[]) => list.map((p) => p.computer.name);

  it('all of them in their own order where there is room', () => {
    expect(firstOf(all, 8, idOf(1))).toBe(all);
  });

  it('on a phone the one in use, then one in trouble, then those that run', () => {
    expect(names(firstOf(all, 4, idOf(2)))).toEqual(['computer-2', 'computer-6', 'computer-1', 'computer-3']);
  });
});
