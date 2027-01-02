// The bell's list: each row has the sign of its kind, several alike are one row with their number, and a row says which one it is about.
// One press on a row's tick marks every notice it stands for, and nothing else; what became of the press is said.
// drawn: which notices a press sends, and what the row says when an answer is lost, is decided by the list and its ticks together
import { answers, bootFixtureCore, notificationListRoute, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import BellList from './bell';
import { routes } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import words from './strings.en.json';

/** Another account is another count of core's. */
const who = vi.hoisted(() => ({ epoch: 0 }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, identityEpoch: () => core.identityEpoch() + who.epoch };
});

const T = { timeout: 10_000 };
const id = (n: number) => `bb${String(n).padStart(22, '0')}`;
const notice = (n: number, title: string, message: string, severity = 'INFO', type = 'ANNOUNCEMENT') => ({ id: id(n), title, message, severity, type, created_at: new Date(Date.now() - 1000 * (n + 1)).toISOString(), is_read: false });
const token = (n: number, name: string, title = 'API token created') => notice(n, title, `A new API token "${name}" was created on your account. Request came from 192.0.2.x.`);
const FIRST = [token(1, 'ci-deploy'), token(2, 'laptop'), notice(3, 'Payment received', '$50.00 was added to your wallet.', 'SUCCESS', 'BILLING'), token(4, 'backup'), notice(5, 'Computer failed', 'atlas on fra-7 entered FAILED state.', 'ERROR', 'STATUS_UPDATE')];

let all = FIRST;
const read = new Set<string>();
const sent: string[] = [];
const shown: number[] = [];
/** What the nth mark gets instead of a yes. */
let instead: Record<number, 'refused' | 'limited' | 'lost' | 'slow' | 'held'> = {};
/** Lets the answer of a 'held' mark arrive. */
let go = () => {};
const rules = [
  reply(notificationListRoute, (req) => {
    const unread = req.query.unread_only === 'true';
    const data = all.filter((n) => read.has(n.id) !== unread).map((n) => ({ ...n, is_read: !unread }));
    return answers.ok({ data, pagination: { total: data.length, totalPages: 1 } });
  }),
  reply(routes.markRead, async (req) => {
    const one = /\/notifications\/([^/]+)\/read/.exec(req.path)?.[1] ?? '';
    sent.push(one);
    const not = instead[sent.length];
    if (not === 'refused') return answers.refused(409, 'ACK_FAILED');
    if (not === 'limited') return answers.refused(429, 'RATE_LIMITED');
    if (not === 'lost') return answers.pending5xx();
    read.add(one);
    if (not === 'held') await new Promise<void>((z) => { go = z; });
    return not === 'slow' ? answers.slow({ ok: true }, 600) : answers.ok({ ok: true });
  }),
];
const open = () => renderPage({ ...page, load: () => Promise.resolve({ default: () => <BellList close={() => {}} empty="Nothing new" onRows={(n) => shown.push(n)} /> }) } as never, { rules });
const rowOf = async (title: string) => (await screen.findByText(title, undefined, T)).closest('li') as HTMLElement;
const rows = () => screen.getAllByRole('listitem').length;
const tick = async (title: string, k = 1) => within(await rowOf(title)).getByRole('button', { name: `${k > 1 ? words['fold.read'].replace('{{n}}', String(k)) : words.read}: ${title}` });
/** The first mark's answer arrives now. The turns after it are enough for every later mark to be sent: the closed window's test counts
 *  all three after the same turns, so what is missing after them was never sent. */
const answered = async () => {
  await waitFor(() => expect(sent).toEqual([id(1)]), T);
  go();
  for (let turn = 0; turn < 40; turn++) await act(async () => void (await new Promise((z) => setTimeout(z, 0))));
};

beforeEach(() => {
  bootFixtureCore();
  resetFixtureServer();
  all = FIRST;
  read.clear();
  sent.length = 0;
  shown.length = 0;
  instead = {};
});

it('three keys made are one row with their number, their names and where they came from', async () => {
  await open();
  const row = await rowOf('API token created');
  expect(rows()).toBe(3);
  expect(within(row).getByText(words['fold.count'].replace('{{n}}', '3'))).toBeInTheDocument();
  expect(within(row).getByText('ci-deploy, laptop, backup')).toBeInTheDocument();
  expect(within(row).getByText('192.0.2.x')).toBeInTheDocument();
  expect(row.querySelector('time')?.textContent).toBeTruthy();
  expect(within(await rowOf('Computer failed')).getByText('atlas on fra-7')).toBeInTheDocument();
  await waitFor(() => expect(shown.at(-1)).toBe(3), T);
});

it('every row has a sign, and keys, money and computers have different ones', async () => {
  await open();
  const signs = await Promise.all(['API token created', 'Payment received', 'Computer failed'].map(async (x) => (await rowOf(x)).querySelector('a svg')?.innerHTML ?? ''));
  expect(signs.every((x) => x !== '')).toBe(true);
  expect(new Set(signs).size).toBe(3);
});

it('one press on the tick of three marks these three, each once, and nothing else; a second press meanwhile sends nothing', async () => {
  instead = { 1: 'slow' };
  await open();
  const button = await tick('API token created', 3);
  await userEvent.click(button);
  await userEvent.click(button);
  // The row stands as it was until the last one is marked.
  expect(screen.getAllByText('API token created')).toHaveLength(1);
  await waitFor(() => expect(screen.queryByText('API token created')).toBeNull(), T);
  expect(sent).toEqual([id(1), id(2), id(4)]);
  expect(rows()).toBe(2);
});

it('a mark that is refused stops the rest and is said; what was marked is gone, what was not stays', async () => {
  instead = { 2: 'refused' };
  await open();
  await userEvent.click(await tick('API token created', 3));
  expect(await screen.findByText(words['widget.markFailed'], undefined, T)).toBeInTheDocument();
  expect(sent).toEqual([id(1), id(2)]);
  await waitFor(() => expect(screen.getAllByText('API token created')).toHaveLength(2), T);
});

it('a mark without an answer stops the rest and is said; a later refusal is said in its place', async () => {
  instead = { 1: 'lost', 2: 'refused' };
  await open();
  await userEvent.click(await tick('API token created', 3));
  expect(await screen.findByText(words['widget.markPending'], undefined, T)).toBeInTheDocument();
  // The tick says what it can still mark: the one without an answer is not sent again.
  await waitFor(async () => expect(await tick('API token created', 2)).toBeEnabled(), T);
  expect(sent).toEqual([id(1)]);
  await userEvent.click(await tick('Payment received'));
  expect(await screen.findByText(words['widget.markFailed'], undefined, T)).toBeInTheDocument();
  expect(sent).toEqual([id(1), id(3)]);
});

it('too many changes in a minute: the rest waits, and the line says so', async () => {
  instead = { 3: 'limited' };
  await open();
  await userEvent.click(await tick('API token created', 3));
  expect(await screen.findByText(words['readAllStopped.wait'], undefined, T)).toBeInTheDocument();
  expect(sent).toEqual([id(1), id(2), id(4)]);
});

it('another account shown in the middle: nothing more is sent', async () => {
  instead = { 1: 'held' };
  await open();
  await userEvent.click(await tick('API token created', 3));
  who.epoch += 1;
  await answered();
  expect(sent).toEqual([id(1)]);
});

it('a window closed in the middle still marks the whole row, each once', async () => {
  instead = { 1: 'held' };
  const r = await open();
  await userEvent.click(await tick('API token created', 3));
  r.unmount();
  await answered();
  expect(sent).toEqual([id(1), id(2), id(4)]);
});

it('no name hides its row: one of Hoody Agent, one of hex letters only, and a title with an id', async () => {
  all = [token(6, 'hoody-agent realm 9021744b6802b99fa8fd3e7b supervisor 2af64baf86', 'API token copied'), token(7, 'abcdef0123456789abcdef'), notice(8, "Computer '9021744b6802b99fa8fd3e7b' is now running", "Your computer '9021744b6802b99fa8fd3e7b' in project 'Tools' has successfully started and is now running.")];
  await open();
  expect(within(await rowOf('API token copied')).getByText('hoody-agent')).toBeInTheDocument();
  expect(within(await rowOf('API token created')).getByText('abcdef0123456789abcdef')).toBeInTheDocument();
  expect(within(await rowOf("Computer '9021…3e7b' is now running")).getByText('Tools')).toBeInTheDocument();
  expect(screen.queryByText('••••')).toBeNull();
  // The tick says the title as the row does: its words are a tooltip too.
  expect(await tick("Computer '9021…3e7b' is now running")).toBeInTheDocument();
});

it('a row of one marks that one', async () => {
  await open();
  await userEvent.click(await tick('Payment received'));
  await waitFor(() => expect(screen.queryByText('Payment received')).toBeNull(), T);
  expect(sent).toEqual([id(3)]);
});
