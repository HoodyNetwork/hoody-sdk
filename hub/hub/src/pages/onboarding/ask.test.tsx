// Vitest: the optional questions of the onboarding page. Rules (questions.ts): a question shows only when the API lists
// it at the version this page has words for; a stored row (answered or skipped) is not asked again; question 1 shows in
// the designer's order and is sent in the API's; a pick keeps the limit and the option that stands alone; a write's
// stored row counts only when it is the row that was sent. Rendered on fixtures: one question at a time in the load
// screen's question block, Next and Skip send once and show the next question at once, the answered questions fold into
// "Your answers" with Edit, the way out keeps its place and its accent, and a read that fails, a shared-access session
// or a page inside another page shows no question at all.
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import type * as Core from '@core';
import { answers, containersRoute, fixtureSession, fixtureWorld, reply, type FixtureRule } from '@core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { onPending } from '@core/api';
import { useStrings } from '@kit';
import { renderHook } from '@testing-library/react';
import { answerRows, answersValue, joinPicks } from './askCard';
import { resetFixtureServer } from './fixtures';
import { WORDED, asSent, canPick, pick, receiptOf, savedRow, surveyOf, type Question } from './questions';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const framed = vi.hoisted(() => ({ on: false }));
vi.mock('@core', async (original) => ({ ...(await original<typeof Core>()), isFramed: () => framed.on }));

const S = strings as Readonly<Record<string, string>>;
const MAX: Readonly<Record<string, number>> = { first_goal: 2, main_users: 1, found_via: 1, ai_access: 8 };
// The API's own order of question 1's options (the page shows them in another).
const WIRE_GOAL = ['ai_agents', 'dev_env', 'host_app', 'browser', 'files', 'automation', 'learn', 'other'];
const catalogue = () => WORDED.map((q) => ({ key: q.key, version: q.version, min_picks: 1, max_picks: MAX[q.key], options: q.key === 'first_goal' ? [...WIRE_GOAL] : [...q.options], exclusive: q.key === 'ai_access' ? ['none'] : [] }));
const row = (question: string, options: string[] = []) => ({ question, version: 1, state: options.length ? 'answered' : 'skipped', options, answered_at: '2026-11-18T10:00:00.000Z' });
const wire = (stored: unknown[] = [], questions: unknown[] = catalogue()) => ({ questions, answers: stored });
const q = (key: string): Question => surveyOf(wire())!.questions.find((x) => x.key === key)!;
const open = (data: unknown) => {
  const sv = surveyOf(data);
  return sv ? sv.questions.filter((x) => !sv.stored.has(x.key)) : null;
};

describe('questions: what is asked', () => {
  it('every question the API lists at this page\'s version, in this page\'s order, with the API\'s limits', () => {
    const qs = surveyOf(wire())!.questions;
    expect(qs.map((x) => x.key)).toEqual(['first_goal', 'main_users', 'found_via', 'ai_access']);
    expect(qs.map((x) => x.max)).toEqual([2, 1, 1, 8]);
    expect(qs[3]!.exclusive).toEqual(['none']);
  });

  it('question 1 shows in the designer\'s order and is sent in the API\'s, whatever the press order', () => {
    const goal = q('first_goal');
    expect(goal.options).toEqual(['ai_agents', 'browser', 'learn', 'files', 'host_app', 'dev_env', 'automation', 'other']);
    expect(goal.wireOptions).toEqual(WIRE_GOAL);
    expect(goal.options.indexOf('browser')).toBeLessThan(goal.options.indexOf('host_app'));
    expect(asSent(goal, ['browser', 'host_app'])).toEqual(['host_app', 'browser']);
  });

  it('a stored row, answered or skipped, means the question is not asked again; its picks are kept', () => {
    const sv = surveyOf(wire([row('first_goal', ['files']), row('found_via')]))!;
    expect(open(wire([row('first_goal', ['files']), row('found_via')]))!.map((x) => x.key)).toEqual(['main_users', 'ai_access']);
    expect(sv.saved.get('first_goal')).toEqual({ state: 'answered', options: ['files'] });
    expect(sv.saved.get('found_via')).toEqual({ state: 'skipped', options: [] });
  });

  it('a stored row at another version does not count: the question is asked again (its meaning changed)', () => {
    expect(open(wire([{ ...row('first_goal', ['files']), version: 2 }]))!.map((x) => x.key)).toEqual(['first_goal', 'main_users', 'found_via', 'ai_access']);
  });

  it('a stored row at this version with a pick this page cannot name is an answer: not asked again, its picks not shown', () => {
    const sv = surveyOf(wire([row('main_users', ['robots'])]))!;
    expect(open(wire([row('main_users', ['robots'])]))!.map((x) => x.key)).toEqual(['first_goal', 'found_via', 'ai_access']);
    expect(sv.stored.has('main_users')).toBe(true);
    expect(sv.saved.has('main_users')).toBe(false);
  });

  it('answersValue: Skipped when every question the page asks is skipped, even when the API serves fewer than four', () => {
    const { result } = renderHook(() => useStrings(strings));
    const t = result.current;
    const served = catalogue().filter((x) => x.key !== 'main_users');
    const sv = surveyOf(wire([row('first_goal'), row('found_via'), row('ai_access')], served))!;
    expect(sv.questions).toHaveLength(3);
    expect(answersValue(sv, t)).toBe(strings['ask.skipped']);
    expect(answersValue(surveyOf(wire([row('first_goal'), row('found_via')], served))!, t)).toBe(strings['ask.incomplete']);
  });

  it('answerRows: every question with a stored answer or skip has a row (short name, picks or Skipped), in asking order', () => {
    const { result } = renderHook(() => useStrings(strings));
    const t = result.current;
    // All four answered, question 1 with two picks: four rows, none of them dropped (the folded block once showed one).
    const all = surveyOf(wire([row('ai_access', ['claude_sub', 'cursor']), row('first_goal', ['files', 'ai_agents']), row('main_users', ['team']), row('found_via', ['github'])]))!;
    expect(answerRows(all, t)).toEqual([
      { label: S['q.first_goal.v1.short'], value: `${S['q.first_goal.v1.o.ai_agents']}, ${S['q.first_goal.v1.o.files']}` },
      { label: S['q.main_users.v1.short'], value: S['q.main_users.v1.o.team'] },
      { label: S['q.found_via.v1.short'], value: S['q.found_via.v1.o.github'] },
      { label: S['q.ai_access.v1.short'], value: `${S['q.ai_access.v1.o.claude_sub']}, ${S['q.ai_access.v1.o.cursor']}` },
    ]);
    // A later question answered and question 1 skipped: the answer shows, the skip is a quiet row, an open question none.
    const some = surveyOf(wire([row('first_goal'), row('found_via', ['friend'])]))!;
    expect(answerRows(some, t)).toEqual([
      { label: S['q.first_goal.v1.short'], value: S['ask.rowSkipped'], quiet: true },
      { label: S['q.found_via.v1.short'], value: S['q.found_via.v1.o.friend'] },
    ]);
    // A stored pick this page cannot name is never shown as an answer or as a skip.
    expect(answerRows(surveyOf(wire([row('main_users', ['robots']), row('found_via', ['x'])]))!, t)).toEqual([{ label: S['q.found_via.v1.short'], value: S['q.found_via.v1.o.x'] }]);
    // Nothing answered: no rows (the one line says Skipped, or that the questions can still be answered).
    expect(answerRows(surveyOf(wire([row('first_goal'), row('main_users')]))!, t)).toBeNull();
    expect(answerRows(surveyOf(wire())!, t)).toBeNull();
  });

  it('joinPicks: picks are separated in every language (Chinese too), with no "and" in English', () => {
    expect(joinPicks(['GitHub Copilot', 'Cursor'], 'en')).toBe('GitHub Copilot, Cursor');
    expect(joinPicks(['GitHub Copilot', 'Cursor'], 'zh-Hans')).toBe('GitHub Copilot、Cursor');
    expect(joinPicks(['A', 'B'], 'ja')).toBe('A、B');
    for (const tag of ['ar', 'de', 'es', 'fr', 'id', 'it', 'ko', 'pt-BR', 'tr', 'zh-Hans', 'ja']) expect(joinPicks(['Aa', 'Bb'], tag), tag).not.toBe('AaBb');
  });

  it('every question has a short name for the folded answers, in every version this page words', () => {
    for (const w of WORDED) expect(S[`q.${w.key}.v${w.version}.short`]?.length ?? 0).toBeGreaterThan(0);
  });

  it('another version, a question the API does not list, or one this page has no words for: not asked', () => {
    const other = catalogue().map((x) => (x.key === 'main_users' ? { ...x, version: 2 } : x)).filter((x) => x.key !== 'found_via');
    const qs = surveyOf(wire([], [...other, { key: 'new_one', version: 1, min_picks: 1, max_picks: 1, options: ['a', 'b'], exclusive: [] }]))!.questions;
    expect(qs.map((x) => x.key)).toEqual(['first_goal', 'ai_access']);
  });

  it('an option this page has no words for is left out; the rest stay in the API\'s order', () => {
    const more = catalogue().map((x) => (x.key === 'main_users' ? { ...x, options: ['team', 'robots', 'me'] } : x));
    const mu = surveyOf(wire([], more))!.questions.find((x) => x.key === 'main_users')!;
    expect(mu.options).toEqual(['team', 'me']);
    expect(mu.wireOptions).toEqual(['team', 'me']);
  });

  it('an answer that is not the route\'s shape, or contradicts itself, asks nothing', () => {
    const bad: unknown[] = [
      undefined, null, 'x', {}, { questions: catalogue() }, { questions: 'x', answers: [] },
      { questions: catalogue(), answers: [{ question: 7 }] },
      // A skip with picks, an answer with none, a state the route does not have, a version that is no version.
      wire([{ ...row('first_goal'), options: ['files'] }]),
      wire([{ ...row('first_goal', ['files']), options: [] }]),
      wire([{ ...row('first_goal', ['files']), state: 'maybe' }]),
      wire([{ ...row('first_goal', ['files']), version: 1.5 }]),
      wire([{ ...row('first_goal', ['files']), options: ['files', 'files'] }]),
      // The same question stored twice, or listed twice.
      wire([row('first_goal'), row('first_goal', ['files'])]),
      wire([], [...catalogue(), catalogue()[0]]),
    ];
    for (const x of bad) expect(surveyOf(x)).toBeNull();
    const odd = catalogue().map((x) => (x.key === 'first_goal' ? { ...x, max_picks: '2' } : x));
    expect(surveyOf(wire([], odd))!.questions.map((x) => x.key)).toEqual(['main_users', 'found_via', 'ai_access']);
  });

  it('savedRow: the one parser of a stored row, every field read', () => {
    const good = row('first_goal', ['files']);
    expect(savedRow(good)).toEqual({ question: 'first_goal', version: 1, saved: { state: 'answered', options: ['files'] } });
    for (const over of [{ question: 'Bad Key' }, { question: undefined }, { version: 0 }, { version: '1' }, { options: 'files' }, { options: [1] }, { state: undefined }]) expect(savedRow({ ...good, ...over })).toBeNull();
    expect(savedRow([good])).toBeNull();
  });

  it('receiptOf: a write\'s stored row counts only when it is the row that was sent', () => {
    const ok = (data: unknown) => ({ statusCode: 200, message: 'OK', data });
    const sent = { key: 'first_goal', version: 1, options: ['host_app', 'browser'] };
    expect(receiptOf(ok({ ...row('first_goal', ['host_app', 'browser']), changed: true }), sent)).toEqual({ state: 'answered', options: ['host_app', 'browser'] });
    // The same input twice writes nothing: changed false is still a receipt.
    expect(receiptOf(ok({ ...row('first_goal', ['browser', 'host_app']), changed: false }), sent)).toEqual({ state: 'answered', options: ['browser', 'host_app'] });
    expect(receiptOf(ok({ ...row('first_goal', ['browser']), changed: true }), sent)).toBeNull();
    expect(receiptOf(ok({ ...row('main_users', ['host_app', 'browser']), changed: true }), sent)).toBeNull();
    expect(receiptOf(ok({ ...row('first_goal', ['host_app', 'browser']), version: 2, changed: true }), sent)).toBeNull();
    expect(receiptOf(ok({ ...row('first_goal', ['host_app', 'browser']) }), sent)).toBeNull();
    expect(receiptOf(ok({ ...row('first_goal', ['host_app', 'browser']), changed: 'yes' }), sent)).toBeNull();
    expect(receiptOf(ok({ changed: true }), sent)).toBeNull();
    expect(receiptOf(undefined, sent)).toBeNull();
    const skip = { key: 'found_via', version: 1, options: null };
    expect(receiptOf(ok({ ...row('found_via'), changed: true }), skip)).toEqual({ state: 'skipped', options: [] });
    expect(receiptOf(ok({ ...row('found_via', ['github']), changed: true }), skip)).toBeNull();
  });

  it('pick: the limit holds, and the option that stands alone clears the rest and is cleared by any other', () => {
    const goal = q('first_goal');
    expect(pick(goal, [], ['files'])).toEqual(['files']);
    expect(pick(goal, ['files', 'learn'], ['files', 'learn', 'browser'])).toEqual(['files', 'learn']);
    expect(pick(goal, ['files', 'learn'], ['learn'])).toEqual(['learn']);
    expect(canPick(goal, ['files', 'learn'], 'browser')).toBe(false);
    expect(canPick(goal, ['files', 'learn'], 'learn')).toBe(true);
    const ai = q('ai_access');
    expect(pick(ai, ['cursor', 'gemini'], ['cursor', 'gemini', 'none'])).toEqual(['none']);
    expect(pick(ai, ['none'], ['none', 'cursor'])).toEqual(['cursor']);
    expect(canPick(ai, ['none'], 'cursor')).toBe(true);
    expect(asSent(ai, ['cursor', 'claude_sub'])).toEqual(['claude_sub', 'cursor']);
  });

  it('every question and option has its words, keyed q.<key>.v<version>', () => {
    for (const w of WORDED) {
      expect(S[`q.${w.key}.v${w.version}.title`]).toBeTruthy();
      for (const o of w.options) expect(S[`q.${w.key}.v${w.version}.o.${o}`]).toBeTruthy();
    }
    // The note promises only what is true of the account's own rows.
    expect(strings['ask.note']).toMatch(/deleted with it/);
    expect(strings['ask.note']).not.toMatch(/backup/i);
  });
});

interface Sent { path: string; body: unknown }
/** Rules that answer before the page's own: the read of what to ask (with what the writes stored, as the API does, or
 *  `later` once a write is in: another tab's answer), and a write that records what was sent. */
function world(o: { stored?: unknown[]; questions?: unknown[]; read?: FixtureRule; write?: 'ok' | 'fail' | 'lost'; later?: unknown[] } = {}) {
  const sent: Sent[] = [];
  const reads = { n: 0 };
  const written = new Map<string, unknown>();
  const rows = () => {
    if (o.later && written.size > 0) return o.later;
    const base = (o.stored ?? []).filter((r) => !written.has((r as { question: string }).question));
    return [...base, ...written.values()];
  };
  const rules: FixtureRule[] = [
    o.read ?? reply(routes.answers, () => { reads.n++; return answers.ok({ data: wire(rows(), o.questions) }); }),
    reply(routes.answer, (req) => {
      sent.push({ path: req.path, body: req.body });
      const body = (req.body ?? {}) as { version?: number; options?: string[] };
      const key = req.path.split('/').pop() ?? '';
      if (o.write === 'fail') return answers.refused(409, 'ONBOARDING_QUESTION_CHANGED');
      if (o.write === 'lost') return answers.lost(0);
      const stored = { ...row(key, body.options ?? []), version: body.version ?? 1 };
      written.set(key, stored);
      return answers.ok({ data: { ...stored, changed: true } });
    }),
  ];
  return { sent, reads, rules };
}
/** The computer's row, being made until `up.on`; a rule that answers before the page's own state. Ready comes on the
 *  next read of the list (invalidate the page's reads to have it now). */
function computer() {
  const atlas = fixtureWorld.computers[0]!;
  const up = { on: false };
  const rule = reply(containersRoute, () => answers.ok({ data: { computers: [{ id: atlas.id, name: atlas.name, status: up.on ? 'running' : 'claiming', project_id: atlas.project_id, server_name: atlas.server_name, server: atlas.server, realm_ids: atlas.realm_ids, created_at: atlas.created_at }] } }), { when: (r) => !r.query.include_expired });
  return { up, rule };
}
const ready = strings['now.ready'].replace('{{name}}', 'atlas');
const card = () => document.querySelector('[data-load-ask]') as HTMLElement | null;
const plate = () => document.querySelector('[data-tour-plate]') as HTMLElement;
const shown = async () => {
  await waitFor(() => expect(card()).not.toBeNull(), { timeout: 10000 });
  return card()!;
};
const heading = () => within(card()!).getByRole('heading').textContent;
const press = (name: string) => fireEvent.click(within(card()!).getByRole('button', { name }));
const box = (label: string) => within(card()!).getByRole('checkbox', { name: label }) as HTMLInputElement;
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });
const making = strings['now.making'].replace('{{name}}', 'atlas');

describe('rendered: the question card', () => {
  afterEach(() => {
    framed.on = false;
    resetFixtureServer();
  });

  it('first question: its place, the question as a heading, a check group with its limit in words, the note', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    const c = await shown();
    expect(within(c).getByText(strings['ask.place'].replace('{{n}}', '1').replace('{{total}}', '4'))).toBeTruthy();
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
    const group = within(c).getByRole('group', { name: strings['q.first_goal.v1.title'] });
    expect(group.getAttribute('aria-describedby')).toBeTruthy();
    expect(within(c).getByText(strings['ask.upTo'].replace('{{max}}', '2'))).toBeTruthy();
    const labels = within(c).getAllByRole('checkbox').map((x) => x.closest('label')?.textContent);
    // Exactly the designer's order, every visit (no shuffle).
    expect(labels).toEqual(['ai_agents', 'browser', 'learn', 'files', 'host_app', 'dev_env', 'automation', 'other'].map((o) => S[`q.first_goal.v1.o.${o}`]));
    expect(within(c).getByText(strings['ask.note'])).toBeTruthy();
    expect(c.getAttribute('aria-label')).toBe(strings['ask.label']);
    // The choices render as choice cards in a 2-column grid; Skip is the quiet button beside Next.
    const boxParentClass = within(c).getAllByRole('checkbox')[0]!.closest('label')!.parentElement!.className;
    expect(boxParentClass).toMatch(/checkCards/);
    expect(boxParentClass).toMatch(/cols2/);
    expect(within(c).getByRole('button', { name: strings['ask.skip'] }).getAttribute('data-variant')).toBe('ghost');
  });

  it('two picks are the limit: the other boxes go off, and Next sends both once and shows the next question at once', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(box(strings['q.first_goal.v1.o.learn']));
    fireEvent.click(box(strings['q.first_goal.v1.o.ai_agents']));
    expect(box(strings['q.first_goal.v1.o.files']).disabled).toBe(true);
    expect(box(strings['q.first_goal.v1.o.learn']).disabled).toBe(false);
    press(strings['ask.next']);
    // No wait for the answer: the next question is there in the same turn.
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    await settle();
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0]!.path).toMatch(/\/users\/me\/onboarding\/answers\/first_goal$/);
    const body = w.sent[0]!.body as { version: number; options: string[] };
    expect(body.version).toBe(1);
    // Sent in the API's order of the options.
    expect(body.options).toEqual(['ai_agents', 'learn']);
    expect(Object.keys(body).sort()).toEqual(['options', 'version']);
  });

  it('Next with nothing picked is off and says why; it sends nothing', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    const next = within(card()!).getByRole('button', { name: strings['ask.next'] });
    expect(next.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(next);
    await settle();
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
    expect(w.sent).toEqual([]);
  });

  it('Skip sends a skip and moves on; single choices are radio groups; the last answer ends the questions', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    press(strings['ask.skip']);
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    const radios = within(card()!).getByRole('radiogroup', { name: strings['q.main_users.v1.title'] });
    expect(within(radios).getAllByRole('radio')).toHaveLength(4);
    expect(within(radios).getAllByRole('radio')[0]!.closest('label')!.parentElement!.className).not.toMatch(/cols2/);
    fireEvent.click(within(radios).getByRole('radio', { name: strings['q.main_users.v1.o.team'] }));
    press(strings['ask.next']);
    expect(heading()).toBe(strings['q.found_via.v1.title']);
    expect(within(card()!).getAllByRole('radio')).toHaveLength(10);
    press(strings['ask.skip']);
    expect(heading()).toBe(strings['q.ai_access.v1.title']);
    expect(within(card()!).getByText(strings['ask.any'])).toBeTruthy();
    press(strings['ask.skip']);
    // All four passed: the block folds into the answers.
    expect(card()).toBeNull();
    await settle();
    const folded = document.querySelector('[data-load-answers]') as HTMLElement;
    expect(within(folded).getByText(strings['q.main_users.v1.o.team'])).toBeTruthy();
    expect(w.sent.map((x) => [x.path.split('/').pop(), x.body])).toEqual([
      ['first_goal', { version: 1, skipped: true }],
      ['main_users', { version: 1, options: ['team'] }],
      ['found_via', { version: 1, skipped: true }],
      ['ai_access', { version: 1, skipped: true }],
    ]);
  });

  it('the API lists two of the four: they are numbered among themselves, 1 of 2 then 2 of 2', async () => {
    const two = catalogue().filter((x) => x.key === 'first_goal' || x.key === 'ai_access');
    const w = world({ questions: two });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    const place = (n: number) => strings['ask.place'].replace('{{n}}', String(n)).replace('{{total}}', '2');
    expect(within(card()!).getByText(place(1))).toBeTruthy();
    press(strings['ask.skip']);
    expect(heading()).toBe(strings['q.ai_access.v1.title']);
    expect(within(card()!).getByText(place(2))).toBeTruthy();
  });

  it('"None yet" stands alone; the last question is "4 of 4" and folds into the answers once sent', async () => {
    const w = world({ stored: [row('first_goal'), row('main_users'), row('found_via')] });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    expect(within(card()!).getByText(strings['ask.place'].replace('{{n}}', '4').replace('{{total}}', '4'))).toBeTruthy();
    fireEvent.click(box(strings['q.ai_access.v1.o.cursor']));
    fireEvent.click(box(strings['q.ai_access.v1.o.none']));
    expect(box(strings['q.ai_access.v1.o.cursor']).checked).toBe(false);
    expect(box(strings['q.ai_access.v1.o.none']).checked).toBe(true);
    fireEvent.click(box(strings['q.ai_access.v1.o.claude_sub']));
    expect(box(strings['q.ai_access.v1.o.none']).checked).toBe(false);
    fireEvent.click(box(strings['q.ai_access.v1.o.cursor']));
    press(strings['ask.next']);
    expect(card()).toBeNull();
    await settle();
    expect(w.sent).toEqual([{ path: expect.stringMatching(/ai_access$/), body: { version: 1, options: ['claude_sub', 'cursor'] } }]);
    // The write's own stored row, then one read again for what the account holds.
    const folded = document.querySelector('[data-load-answers]') as HTMLElement;
    expect(within(folded).getByText(`${strings['q.ai_access.v1.o.claude_sub']}, ${strings['q.ai_access.v1.o.cursor']}`)).toBeTruthy();
    expect(w.reads.n).toBe(2);
  });

  it('Edit opens the questions in place from question 1 with the stored picks; an unchanged Next sends nothing, a change sends once', async () => {
    const w = world({ stored: [row('first_goal', ['files']), row('main_users', ['me']), row('found_via'), row('ai_access', ['none'])] });
    await renderPage(page, { state: 'making', rules: w.rules });
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull(), { timeout: 10000 });
    fireEvent.click(within(document.querySelector('[data-load-answers]') as HTMLElement).getByRole('button', { name: strings['ask.edit'] }));
    await shown();
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
    expect(box(strings['q.first_goal.v1.o.files']).checked).toBe(true);
    press(strings['ask.next']);
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    fireEvent.click(within(card()!).getByRole('radio', { name: strings['q.main_users.v1.o.team'] }));
    press(strings['ask.next']);
    // A stored skip or answer stays when Skip is pressed in Edit: nothing is sent for it.
    press(strings['ask.skip']);
    press(strings['ask.skip']);
    expect(card()).toBeNull();
    await settle();
    expect(w.sent.map((x) => [x.path.split('/').pop(), x.body])).toEqual([['main_users', { version: 1, options: ['team'] }]]);
  });

  it('a refused write changes nothing on the page: the next question shows, nothing is said anywhere, nothing is sent again', async () => {
    const w = world({ write: 'fail' });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(box(strings['q.first_goal.v1.o.files']));
    press(strings['ask.next']);
    await settle();
    expect(heading()).toBe(strings['q.main_users.v1.title']);
    expect(w.sent).toHaveLength(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(document.body.textContent).not.toMatch(/saved|thank|may have gone/i);
  });

  it('a lost write: the next question shows, the shell is told once (its "may have gone through" notice), nothing is sent again', async () => {
    const pending: unknown[] = [];
    const off = onPending((n) => pending.push(n));
    try {
      const w = world({ write: 'lost' });
      await renderPage(page, { state: 'making', rules: w.rules });
      await shown();
      fireEvent.click(box(strings['q.first_goal.v1.o.files']));
      press(strings['ask.next']);
      await settle();
      await act(async () => {
        await new Promise((r) => setTimeout(r, 700));
      });
      expect(heading()).toBe(strings['q.main_users.v1.title']);
      expect(w.sent).toHaveLength(1);
      expect(pending).toHaveLength(1);
      // The page itself says nothing about it (the shell's notice is the one message).
      expect(within(card()!).queryByRole('alert')).toBeNull();
    } finally {
      off();
    }
  });

  it('a read after the write supersedes its stored row: another tab\'s newer answer is what shows', async () => {
    const w = world({ stored: [row('first_goal'), row('main_users'), row('found_via')], later: [row('first_goal'), row('main_users'), row('found_via'), row('ai_access', ['gemini'])] });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(box(strings['q.ai_access.v1.o.cursor']));
    press(strings['ask.next']);
    await settle();
    await waitFor(() => expect(within(document.querySelector('[data-load-answers]') as HTMLElement).getByText(strings['q.ai_access.v1.o.gemini'])).toBeTruthy());
  });

  it('a written answer stays through a failed read, and the next successful read (another tab\'s newer answer) replaces it', async () => {
    let n = 0;
    const base = [row('first_goal'), row('main_users'), row('found_via')];
    const later = [...base, row('ai_access', ['gemini'])];
    const read = reply(routes.answers, () => {
      n++;
      return n === 1 ? answers.ok({ data: wire(base) }) : n === 2 ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: wire(later) });
    });
    const w = world({ read });
    const v = await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(box(strings['q.ai_access.v1.o.cursor']));
    press(strings['ask.next']);
    await waitFor(() => expect(n).toBe(2));
    await settle();
    const line = () => document.querySelector('[data-load-answers]') as HTMLElement;
    expect(within(line()).getByText(strings['q.ai_access.v1.o.cursor'])).toBeTruthy();
    await act(async () => {
      await v.queryClient.invalidateQueries();
    });
    await waitFor(() => expect(within(line()).getByText(strings['q.ai_access.v1.o.gemini'])).toBeTruthy());
  });

  it('Ready arriving while the focus is on a choice: the question stays with the focus; Skip then folds onto Edit', async () => {
    const w = world();
    const pc = computer();
    const v = await renderPage(page, { state: 'making', rules: [pc.rule, ...w.rules] });
    await shown();
    const files = box(strings['q.first_goal.v1.o.files']);
    act(() => files.focus());
    pc.up.on = true;
    await act(async () => {
      await v.queryClient.invalidateQueries();
    });
    await waitFor(() => expect(screen.getAllByText(ready).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(card()).not.toBeNull();
    expect(document.activeElement).toBe(files);
    const skip = within(card()!).getByRole('button', { name: strings['ask.skip'] });
    act(() => skip.focus());
    fireEvent.click(skip);
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull());
    expect(document.activeElement).toBe(within(document.querySelector('[data-load-answers]') as HTMLElement).getByRole('button', { name: strings['ask.edit'] }));
  });

  it('Edit, a change, Close: nothing is sent, and Edit again opens on what is stored, not the discarded picks', async () => {
    const w = world({ stored: [row('first_goal', ['files']), row('main_users', ['me']), row('found_via'), row('ai_access', ['none'])] });
    await renderPage(page, { state: 'making', rules: w.rules });
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull(), { timeout: 10000 });
    const edit = () => within(document.querySelector('[data-load-answers]') as HTMLElement).getByRole('button', { name: strings['ask.edit'] });
    fireEvent.click(edit());
    await shown();
    fireEvent.click(box(strings['q.first_goal.v1.o.learn']));
    expect(box(strings['q.first_goal.v1.o.learn']).checked).toBe(true);
    press(strings['ask.close']);
    fireEvent.click(edit());
    await shown();
    expect(box(strings['q.first_goal.v1.o.files']).checked).toBe(true);
    expect(box(strings['q.first_goal.v1.o.learn']).checked).toBe(false);
    await settle();
    expect(w.sent).toEqual([]);
  });

  it('focus: Edit puts it on the question; Close and the last answer put it on Edit (never lost to the page)', async () => {
    const w = world({ stored: [row('first_goal', ['files']), row('main_users', ['me']), row('found_via')] });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    // Setup: the last open question; answering it folds the block with the focus on Edit.
    const next = within(card()!).getByRole('button', { name: strings['ask.skip'] });
    act(() => next.focus());
    fireEvent.click(next);
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull());
    const edit = () => within(document.querySelector('[data-load-answers]') as HTMLElement).getByRole('button', { name: strings['ask.edit'] });
    await waitFor(() => expect(document.activeElement).toBe(edit()));
    fireEvent.click(edit());
    await shown();
    await waitFor(() => expect(document.activeElement).toBe(within(card()!).getByRole('heading')));
    const close = within(card()!).getByRole('button', { name: strings['ask.close'] });
    act(() => close.focus());
    fireEvent.click(close);
    await waitFor(() => expect(document.activeElement).toBe(edit()));
  });

  it('Ready arriving while the person only reads: the questions fold and the focus stays where it was (nothing jumps)', async () => {
    const w = world();
    const pc = computer();
    const v = await renderPage(page, { state: 'making', rules: [pc.rule, ...w.rules] });
    await shown();
    expect(document.activeElement).toBe(document.body);
    pc.up.on = true;
    await act(async () => {
      await v.queryClient.invalidateQueries();
    });
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull(), { timeout: 10000 });
    expect(document.activeElement).toBe(document.body);
  });

  it('Ready arriving while a question is in progress: it stays for that answer, then Next folds (not question 2)', async () => {
    const w = world();
    const pc = computer();
    const v = await renderPage(page, { state: 'making', rules: [pc.rule, ...w.rules] });
    await shown();
    fireEvent.click(box(strings['q.first_goal.v1.o.files']));
    pc.up.on = true;
    await act(async () => {
      await v.queryClient.invalidateQueries();
    });
    await waitFor(() => expect(screen.getAllByText(ready).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(heading()).toBe(strings['q.first_goal.v1.title']);
    press(strings['ask.next']);
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull());
    expect(card()).toBeNull();
  });

  it('a read that fails after a written answer keeps the written answer on show (the failed read\'s data predates it)', async () => {
    let n = 0;
    const base = [row('first_goal'), row('main_users'), row('found_via')];
    const read = reply(routes.answers, () => (n++ === 0 ? answers.ok({ data: wire(base) }) : answers.refused(500, 'SERVER_ERROR')));
    const w = world({ read });
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    fireEvent.click(box(strings['q.ai_access.v1.o.cursor']));
    press(strings['ask.next']);
    await waitFor(() => expect(n).toBeGreaterThan(1));
    await settle();
    const answersLine = document.querySelector('[data-load-answers]') as HTMLElement;
    expect(answersLine).not.toBeNull();
    expect(w.sent).toHaveLength(1);
    // The summary reads the written row (the only pick there is), not the failed read's older data.
    expect(within(answersLine).getByText(strings['q.ai_access.v1.o.cursor'])).toBeTruthy();
  });

  it('ready with nothing answered: folded ("You can still answer"), Edit opens them after the way out, and Open my computer stays the one accent', async () => {
    const w = world();
    await renderPage(page, { state: 'ready', rules: w.rules });
    await waitFor(() => expect(document.querySelector('[data-load-answers]')).not.toBeNull(), { timeout: 10000 });
    const folded = document.querySelector('[data-load-answers]') as HTMLElement;
    expect(within(folded).getByText(strings['ask.incomplete'])).toBeTruthy();
    const accents = () => [...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')].map((x) => x.textContent);
    const open = () => within(plate()).getByRole('link', { name: strings['action.open'] });
    expect(accents()).toEqual([strings['action.open']]);
    const href = open().getAttribute('href');
    fireEvent.click(within(folded).getByRole('button', { name: strings['ask.edit'] }));
    await shown();
    // The block comes after the buttons in the page: it cannot push them down.
    expect(open().compareDocumentPosition(card()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    for (let i = 0; i < 4; i++) press(strings['ask.skip']);
    expect(card()).toBeNull();
    expect(open().getAttribute('href')).toBe(href);
    expect(accents()).toEqual([strings['action.open']]);
    await settle();
    expect(within(document.querySelector('[data-load-answers]') as HTMLElement).getByText(strings['ask.skipped'])).toBeTruthy();
  });

  it('while the computer is being made, Next is the page\'s one accent', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    await shown();
    expect([...document.querySelectorAll('a[data-variant="primary"], button[data-variant="primary"]')].map((x) => x.textContent)).toEqual([strings['ask.next']]);
  });
});

describe('rendered: no question, and nothing said about it', () => {
  afterEach(() => {
    framed.on = false;
    resetFixtureServer();
  });
  const quiet = async () => {
    await screen.findByText(making, undefined, { timeout: 10000 });
    await settle();
    expect(card()).toBeNull();
    expect(document.querySelector('[data-load-answers]')).toBeNull();
    expect(screen.queryByText(strings['ask.note'])).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    // The page is whole without them: its steps and its way out.
    expect(screen.getByRole('list', { name: strings['steps.label'] })).toBeTruthy();
    expect(screen.getByRole('link', { name: strings['action.skip'] })).toBeTruthy();
  };

  it('every question already has a stored row: no question, only the folded answers', async () => {
    await renderPage(page, { state: 'making' });
    await screen.findByText(making, undefined, { timeout: 10000 });
    await settle();
    expect(card()).toBeNull();
    expect(document.querySelector('[data-load-answers]')).not.toBeNull();
  });

  it('the read fails', async () => {
    await renderPage(page, { state: 'askingUnread' });
    await quiet();
  });

  it('the read is lost', async () => {
    const w = world({ read: reply(routes.answers, answers.lost(0)) });
    await renderPage(page, { state: 'making', rules: w.rules });
    await quiet();
  });

  it('the answer is not the route\'s shape', async () => {
    const w = world({ read: reply(routes.answers, answers.ok({ data: { questions: 'none' } })) });
    await renderPage(page, { state: 'making', rules: w.rules });
    await quiet();
  });

  it('the API asks another version of every question', async () => {
    const w = world({ questions: catalogue().map((x) => ({ ...x, version: 2 })) });
    await renderPage(page, { state: 'making', rules: w.rules });
    await quiet();
    expect(w.reads.n).toBe(1);
  });

  it('a page shown inside another page: nothing is read and nothing is asked', async () => {
    framed.on = true;
    const w = world();
    await renderPage(page, { state: 'making', rules: w.rules });
    await quiet();
    expect(w.reads.n).toBe(0);
  });

  it('a shared-access session: nothing is read and nothing is asked', async () => {
    const w = world();
    await renderPage(page, { state: 'making', rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] }), ...w.rules] });
    await settle();
    await settle();
    expect(card()).toBeNull();
    expect(screen.queryByText(strings['ask.note'])).toBeNull();
    expect(w.reads.n).toBe(0);
    expect(w.sent).toEqual([]);
  });
});
