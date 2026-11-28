// Vitest: each visit of the questions starts from a read answered for that visit and that account. A list cached before
// the visit (an answer whose write came in after its visit was left, or one made in another tab meanwhile) never shows:
// the question is not asked again and no skip is sent over the stored answer. A write still out for one account never
// holds back another account's questions. The shown account is played by a stand-in for core's useCore(); the rest of
// core keeps the fixture account, under which the writes go.
import { act, fireEvent, renderPage, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, queryClient, reply, type FixtureRule } from '@core';
import { useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetFixtureServer } from './fixtures';
import { WORDED } from './questions';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const who = vi.hoisted(() => ({ id: null as string | null, subs: new Set<() => void>() }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  const sub = (l: () => void) => {
    who.subs.add(l);
    return () => void who.subs.delete(l);
  };
  return {
    ...core,
    useCore: () => {
      const real = core.useCore();
      const id = useSyncExternalStore(sub, () => who.id);
      return id ? { ...real, account: id } : real;
    },
  };
});
afterEach(() => {
  who.id = null;
  resetFixtureServer();
});

const MAX: Readonly<Record<string, number>> = { first_goal: 2, main_users: 1, found_via: 1, ai_access: 8 };
const catalogue = () => WORDED.map((q) => ({ key: q.key, version: q.version, min_picks: 1, max_picks: MAX[q.key], options: [...q.options], exclusive: q.key === 'ai_access' ? ['none'] : [] }));
const row = (question: string, options: string[] = []) => ({ question, version: 1, state: options.length ? 'answered' : 'skipped', options, answered_at: '2026-11-18T10:00:00.000Z' });
const wire = (stored: unknown[]) => ({ questions: catalogue(), answers: stored });
const card = () => document.querySelector('[data-load-ask]') as HTMLElement | null;
const shown = async () => {
  await waitFor(() => expect(card()).not.toBeNull(), { timeout: 10000 });
  return card()!;
};
const heading = () => within(card()!).getByRole('heading').textContent;
const place = (n: number) => strings['ask.place'].replace('{{n}}', String(n)).replace('{{total}}', '4');
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
type Rendered = Awaited<ReturnType<typeof renderPage>>;
const leave = async (r: Rendered) => {
  await act(async () => { r.router.history.push('/elsewhere'); await r.router.load(); });
  await waitFor(() => expect(card()).toBeNull());
};
const comeBack = async (r: Rendered) => {
  await act(async () => { r.router.history.push(page.path); await r.router.load(); });
};
/** The read (each answer from what is stored now, after `delay` ms once the first is in) and a write that stores the
 *  row it was sent (at once, or with `commitLate` just before it answers), answering after `writeMs`. */
function world(o: { delay?: number; writeMs?: number; commitLate?: boolean } = {}) {
  const stored: { question: string }[] = [];
  const sent: [string, unknown][] = [];
  const reads = { n: 0 };
  const rules: FixtureRule[] = [
    reply(routes.answers, () => {
      reads.n++;
      return answers.ok({ data: wire([...stored]) }, reads.n > 1 ? (o.delay ?? 0) : 0);
    }),
    reply(routes.answer, (req) => {
      const key = req.path.split('/').pop()!;
      const b = req.body as { options?: string[] };
      sent.push([key, req.body]);
      const r = row(key, b.options ?? []);
      const commit = () => stored.splice(0, stored.length, ...stored.filter((x) => x.question !== key), r);
      // commitLate: the row is stored only just before the write answers (a read meanwhile holds the list without it).
      if (o.commitLate) setTimeout(commit, Math.max(0, (o.writeMs ?? 0) - 20));
      else commit();
      return answers.ok({ data: { ...r, changed: true } }, o.writeMs ?? 0);
    }),
  ];
  return { stored, sent, reads, rules };
}

describe('a visit starts from its own read', () => {
  it('a question answered in another tab while the list stayed cached is never shown again, so no skip goes over it', async () => {
    const w = world({ delay: 300 });
    const r = await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
    // Another tab answers the first question; this tab sent nothing.
    w.stored.push(row('first_goal', ['files']));
    await leave(r);
    await comeBack(r);
    // While the visit's own read is out, the cached list (first_goal open) shows nothing.
    await wait(50);
    expect(card()).toBeNull();
    const c = await shown();
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    expect(within(c).getByText(place(2))).toBeTruthy();
    expect(w.reads.n).toBeGreaterThan(1);
    expect(w.sent).toEqual([]);
  });

  it('a visit left before its write answered: the next visit waits for it, then asks from a read after it', async () => {
    const w = world({ writeMs: 300 });
    const r = await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(within(card()!).getByRole('checkbox', { name: strings['q.first_goal.v1.o.files'] }));
    fireEvent.click(within(card()!).getByRole('button', { name: strings['ask.next'] }));
    await leave(r);
    await comeBack(r);
    // The write is still out: the list cached before it (first_goal open) is not shown.
    await wait(50);
    expect(card()).toBeNull();
    const c = await shown();
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    expect(within(c).getByText(place(2))).toBeTruthy();
    expect(w.sent.map(([k]) => k)).toEqual(['first_goal']);
  });

  it('a read sent while the visit\'s write was out (the list before it) that answers after the write is not the visit\'s read', async () => {
    const w = world({ writeMs: 300, delay: 600, commitLate: true });
    const r = await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(within(card()!).getByRole('checkbox', { name: strings['q.first_goal.v1.o.files'] }));
    fireEvent.click(within(card()!).getByRole('button', { name: strings['ask.next'] }));
    await leave(r);
    // The cached list is gone (evicted): the next visit's first load goes out at once, while the write is still out.
    queryClient.removeQueries();
    await comeBack(r);
    // The write answers at about 300 ms; a read sent before it, holding the list without it, answers at about 600 ms.
    for (let i = 0; i < 9; i++) {
      await wait(100);
      if (card()) expect(heading()).not.toBe(strings['q.first_goal.v1.title']);
    }
    const c = await shown();
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    expect(within(c).getByText(place(2))).toBeTruthy();
    expect(w.sent.map(([k]) => k)).toEqual(['first_goal']);
  });

  // Last in the file: its first account's write stays out past the test (the page load's writes are module state).
  it('another account\'s visit does not wait for a write still out for the first account', async () => {
    const rules: FixtureRule[] = [
      // The second account has nothing stored.
      reply(routes.answers, () => answers.ok({ data: wire([]) })),
      // The first account's answer stays out far longer than the test.
      reply(routes.answer, () => answers.ok({ data: { changed: true } }, 60_000)),
    ];
    const r = await renderPage(page, { state: 'making', rules });
    await shown();
    fireEvent.click(within(card()!).getByRole('checkbox', { name: strings['q.first_goal.v1.o.files'] }));
    fireEvent.click(within(card()!).getByRole('button', { name: strings['ask.next'] }));
    await wait(30);
    await leave(r);
    act(() => {
      who.id = '64f0c0ffee0000000000beef';
      for (const l of who.subs) l();
    });
    await comeBack(r);
    await shown();
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
  });
});
