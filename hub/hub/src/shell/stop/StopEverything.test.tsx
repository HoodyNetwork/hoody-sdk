// The window of "Stop everything" under All realms: what it names before the press, and what it says of each computer after it.
import { act, cleanup, render, screen, waitFor, within } from '@app/testing';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import type { agent } from '@core';
import { ShellDataProvider, type ShellData } from '../context';
import type { Work } from '../bar/now/useNow';
import { StopEverything } from './StopEverything';
import { createSweep } from './sweep';
import strings from './strings.en.json';

const A = 'a'.repeat(24), B = 'b'.repeat(24);
const chat = (computer: string, realm: string, name: string): Work => ({ kind: 'chat', key: name, name, note: '', chat: { ref: { computer: `${computer}.0001`, realm, sid: name }, at: { project: 'p1', id: computer, name: computer } } });
const now = vi.hoisted(() => ({ works: [] as unknown[], silent: [] as string[], shut: [] as string[], counting: false }));
vi.mock('../bar/now/useNow', () => ({ useNow: () => ({ works: now.works, needs: [], counting: now.counting }) }));
vi.mock('../menuWork', () => ({ useSilentComputers: () => now.silent }));
// Which computers keep the Hub out is core's to know (kit/data/ShutOut.test.tsx); here only what the window makes of it.
vi.mock('@kit/data/ShutOut', async (real) => ({
  ...(await real<object>()),
  useShutComputers: (ids: readonly string[]) => ids.filter((id) => now.shut.includes(id)),
  useShutTitle: (of: readonly { computer: string; name?: string }[]) => `Your access rules keep this Hub out of ${of[0]!.name}.`,
}));

const shell = (realmId: string): ShellData => ({
  realms: [{ id: A, name: 'Personal' }, { id: B, name: 'Acme client' }], realmId, computerId: 'atlas',
  computers: ['atlas', 'borealis'].map((id) => ({ id, name: id, running: true })),
  chatHosts: [{ id: 'atlas', project: 'p1', name: 'atlas', node: 'n1', realms: [A] }, { id: 'borealis', project: 'p1', name: 'borealis', node: 'n1', realms: [B] }],
}) as unknown as ShellData;
type Answer = Awaited<ReturnType<agent.StopApi['stop']>>;
const ok = (...ids: string[]): Answer => ({ ok: true, body: { items: ids.map((id) => ({ kind: 'session', id, outcome: 'stopped' })), started_during_call: [], behind_cursor: [], complete: true, not_covered: [] } });
const lost: Answer = { ok: false, err: { kind: 'pending', code: '', status: 0, retryAfter: null, details: {} } };

function show(realmId: string, answer: (computer: string, realm: string) => Answer | Promise<Answer>, more: readonly object[] = []) {
  const asked: string[] = [];
  const data = shell(realmId);
  render(<ShellDataProvider value={{ ...data, computers: [...data.computers, ...more] as ShellData['computers'] }}>
    <StopEverything onClose={() => {}} make={() => createSweep((p) => ({ stop: async (_a, realm = '') => { asked.push(`${p.id}/${realm}`); return answer(p.id, realm); } }))} />
  </ShellDataProvider>);
  return asked;
}
const row = (name: string) => screen.getByText(name).closest('li')!;
const press = async () => userEvent.click(screen.getByRole('button', { name: strings.go }));

afterEach(() => { cleanup(); now.works = []; now.silent = []; now.shut = []; now.counting = false; });

it('while the lists are still being read it does not say that nothing works', () => {
  now.counting = true;
  show('all', () => ok());
  expect(screen.getByText(strings.looking)).toBeInTheDocument();
  expect(screen.queryByText(strings.none)).toBeNull();
});

it('names each computer with its number, stops in every realm, and says who did not answer until Try again reached it', async () => {
  now.works = [chat('atlas', A, 'one'), chat('atlas', A, 'two'), chat('borealis', B, 'three')];
  let answers = false;
  const asked = show('all', (c, r) => (c === 'borealis' && !answers ? lost : r === 'global' ? ok() : ok('s1', 's2')));
  expect(screen.getByText(/^3 working now\./)).toHaveTextContent(strings.all);
  expect(row('atlas')).toHaveTextContent('2 working');
  expect(row('borealis')).toHaveTextContent('1 working');
  await press();
  await waitFor(() => expect(row('borealis')).toHaveTextContent(strings.noAnswer));
  // Said here, so the shell shows no notice of its own for the lost answer.
  expect(row('borealis').querySelector('[data-outcome="pending"]')).not.toBeNull();
  expect(row('atlas').querySelector('[data-outcome="pending"]')).toBeNull();
  expect(new Set(asked)).toEqual(new Set([`atlas/${A}`, 'atlas/global', `borealis/${B}`, 'borealis/global']));
  expect(row('atlas')).toHaveTextContent('2 stopped');
  expect(screen.queryByText(strings.done)).toBeNull();
  expect(screen.getByText(strings.partly)).toBeInTheDocument();
  answers = true;
  await userEvent.click(within(row('borealis')).getByRole('button', { name: strings.againName.replace('{{computer}}', 'borealis') }));
  await waitFor(() => expect(screen.getByText(strings.done)).toBeInTheDocument());
  expect(asked.filter((x) => x.startsWith('atlas'))).toHaveLength(2);
});

it('each answer shows as it comes: one computer is stopped while the other is still out, and nothing claims that all of it stopped', async () => {
  now.works = [chat('atlas', A, 'one'), chat('borealis', B, 'three')];
  let late: (a: Answer) => void = () => {};
  const held = new Promise<Answer>((r) => { late = r; });
  show('all', (c, r) => (c === 'borealis' ? held : r === 'global' ? ok() : ok('s1')));
  await press();
  await waitFor(() => expect(row('atlas')).toHaveTextContent('1 stopped'));
  expect(row('borealis')).toHaveTextContent(strings.stopping);
  expect(screen.queryByText(strings.done)).toBeNull();
  await act(async () => { late(ok()); });
  await waitFor(() => expect(screen.getByText(strings.done)).toBeInTheDocument());
  expect(row('borealis')).toHaveTextContent(strings['stopped.none']);
});

it('one realm chosen: the title says which, and only its computers are asked', async () => {
  now.works = [chat('atlas', A, 'one'), chat('borealis', B, 'three')];
  const asked = show(B, () => ok('s1'));
  expect(screen.getByRole('dialog', { name: strings.titleRealm.replace('{{realm}}', 'Acme client') })).toBeInTheDocument();
  expect(screen.queryByText('atlas')).toBeNull();
  await press();
  await waitFor(() => expect(screen.getByText(strings.done)).toBeInTheDocument());
  expect(asked).toEqual([`borealis/${B}`]);
});

it('a computer where nothing shows as working is named and asked too: a row only if something ran there', async () => {
  now.works = [chat('atlas', A, 'one')];
  const asked = show('all', (c, r) => (r === 'global' ? ok() : c === 'borealis' ? ok('job') : ok('s1')));
  expect(screen.getByText(strings.idle.replace('{{names}}', 'borealis'))).toBeInTheDocument();
  expect(screen.queryByText('borealis')).toBeNull();
  await press();
  await waitFor(() => expect(row('borealis')).toHaveTextContent('1 stopped'));
  expect(asked).toContain(`borealis/${B}`);
  await waitFor(() => expect(screen.getByText(strings.done)).toBeInTheDocument());
});

it('nothing ran there: one line says so', async () => {
  now.works = [chat('atlas', A, 'one')];
  show('all', (c, r) => (r === 'global' || c === 'borealis' ? ok() : ok('s1')));
  await press();
  await waitFor(() => expect(screen.getByText(strings['idle.done'].replace('{{names}}', 'borealis'))).toBeInTheDocument());
  expect(row('atlas')).toHaveTextContent('1 stopped');
});

it('a computer that is starting or needs attention is named as one that can\'t be asked, and "Everything stopped." is not said', async () => {
  now.works = [chat('atlas', A, 'one')];
  const off = [{ id: 'dune', name: 'dune', running: false, state: 'starting' }, { id: 'ember', name: 'ember', running: false, state: 'failed' }, { id: 'cedar', name: 'cedar', running: false, state: 'stopped' }];
  const asked = show('all', () => ok(), off);
  const line = strings.off.replace('{{names}}', 'dune, ember');
  expect(screen.getByText(line)).toBeInTheDocument();
  await press();
  await waitFor(() => expect(screen.getByText(strings.doneAsked)).toBeInTheDocument());
  expect(screen.queryByText(strings.done)).toBeNull();
  expect(screen.getByText(line)).toBeInTheDocument();
  expect(asked.some((x) => /dune|ember|cedar/.test(x))).toBe(false);
});

it('nothing shows as working and one computer can\'t be asked: both are said', () => {
  show('all', () => ok(), [{ id: 'ember', name: 'ember', running: false, state: 'unknown' }]);
  expect(screen.getByText(strings.none)).toBeInTheDocument();
  expect(screen.getByText(strings.off.replace('{{names}}', 'ember'))).toBeInTheDocument();
});

it('nothing works: it says so and offers nothing to stop', () => {
  show('all', () => ok());
  expect(screen.getByText(strings.none)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: strings.go })).toBeNull();
});

it('a computer whose access rules keep the Hub out: the rules are the reason before and after the press, not a missing answer', async () => {
  now.works = [chat('atlas', A, 'one')];
  now.silent = ['borealis'];
  now.shut = ['borealis'];
  const closed: Answer = { ok: false, err: { kind: 'failed', code: 'ACCESS_DENIED', status: 403, retryAfter: null, details: {} } };
  show('all', (c) => (c === 'borealis' ? closed : ok('s1')));
  const reason = 'Your access rules keep this Hub out of borealis.';
  expect(row('borealis')).toHaveTextContent(`${reason} ${strings['silent.shut']}`);
  expect(row('borealis')).not.toHaveTextContent(strings.silent);
  await press();
  await waitFor(() => expect(row('borealis')).toHaveTextContent(`${reason} ${strings['noAnswer.shut']}`));
  expect(row('borealis')).not.toHaveTextContent('Its agent refused');
  expect(screen.queryByText(strings.done)).toBeNull();
});
