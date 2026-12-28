// The agent's automatic review in its file-only settings: one switch, the reviewer and checker models and the rounds,
// each a member of the one `auto_review` line, saved like every row there (the file as read with that line changed, at
// the revision it was read at, sent once; a lost answer is never sent again and Check again only reads). The model
// chooser is the kit's (ReviewModel.test.tsx); here a stand-in hands back what a person picked.
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentFileSettings, type AgentFileSettingsProps } from './FileSettings';
import type * as ReviewModule from './ReviewModel';
import type { ReviewModelProps } from './ReviewModel';
import type { Refusal, Settled, SourceApi } from './sourceApi';
import strings from './FileSettings.strings.en.json';

const ok = (b: unknown): Settled => ({ ok: true, body: b });
const err = (kind: Refusal['kind'], o: Partial<Refusal> = {}): Settled => ({ ok: false, err: { kind, code: '', status: 0, retryAfterMs: null, notApplied: false, currentRevision: null, ...o } });
const doc = (content: string, revision: string) => ok({ path: '/home/agents/helper.md', content, revision });
const file = (line: string | null) => `---\nname: helper\ntools: none\n${line === null ? '' : `auto_review: ${line}\n`}---\nYou help.\n`;

type Pending = (s: Settled) => void;
function fake() {
  const q = { gets: [] as Pending[], puts: [] as Array<{ content: string; expected: string; answer: Pending }> };
  const api: Pick<SourceApi, 'get' | 'put'> = {
    get: () => new Promise<Settled>((r) => q.gets.push(r)),
    put: (content, expected) => new Promise<Settled>((r) => q.puts.push({ content, expected, answer: r })),
  };
  return { q, api };
}
const settle = async () => { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); };
const words = (k: keyof typeof strings, v: Record<string, string> = {}) => strings[k].replace(/\{\{(\w+)\}\}/g, (_, n: string) => v[n] ?? '');
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The levels of the review models are reads of their own (ReviewThink.test.tsx).
vi.mock('./ReviewThink', () => ({ ReviewThink: () => null }));
/** The chooser stand-in: it shows which member is open and what it holds; a test picks through its props. */
const pick = vi.hoisted(() => ({ props: null as ReviewModelProps | null }));
vi.mock('./ReviewModel', async (real) => ({
  ...(await real<typeof ReviewModule>()),
  ReviewModel: (p: ReviewModelProps) => {
    pick.props = p;
    return p.member ? <div role="dialog" aria-label={`pick ${p.member}`} data-value={p.value} /> : null;
  },
}));

let f: ReturnType<typeof fake>;
let saved: number;
async function show(line: string | null, o: Partial<AgentFileSettingsProps> = {}) {
  const view = render(<AgentFileSettings name="helper" productOwned={false} api={f.api} onSaved={() => { saved++; }} {...o} />);
  await settle();
  await act(async () => { f.q.gets[0]!(doc(file(line), 'r1')); });
  await settle();
  return view;
}
const row = (label: string) => screen.getByText(label).closest('[data-sg-row]') as HTMLElement;
const sw = () => within(row(words('review.enabled.label'))).getByRole('switch');
const REVIEWER = words('review.reviewer_model.label'), CHECKER = words('review.verifier_model.label'), ROUNDS = words('review.max_rounds.label');

beforeEach(() => { f = fake(); saved = 0; pick.props = null; });
afterEach(cleanup);

describe('what the group shows', () => {
  it('a group of its own; with no line: off, Automatic models, the default rounds', async () => {
    await show(null);
    expect(screen.getByRole('group', { name: words('review.group', { name: 'helper' }) })).toBeTruthy();
    expect((sw() as HTMLInputElement).checked).toBe(false);
    expect(within(row(REVIEWER)).getByText(words('review.auto'))).toBeTruthy();
    expect(within(row(CHECKER)).getByText(words('review.auto'))).toBeTruthy();
    expect(within(row(ROUNDS)).getByText('2 rounds')).toBeTruthy();
    expect(within(row(ROUNDS)).getByText(words('state.default'))).toBeTruthy();
  });
  it('the file\'s line: on, its models and rounds', async () => {
    await show('{enabled: true, reviewer_model: "openai/gpt-5", verifier_model: claude-code/opus, max_rounds: 1, min_severity: high}');
    expect((sw() as HTMLInputElement).checked).toBe(true);
    expect(within(row(REVIEWER)).getByText('openai/gpt-5')).toBeTruthy();
    expect(within(row(REVIEWER)).getByText(words('state.set'))).toBeTruthy();
    expect(within(row(CHECKER)).getByText('claude-code/opus')).toBeTruthy();
    expect(within(row(ROUNDS)).getByText('1 round')).toBeTruthy();
  });
  it('a member the agent skips is marked Check and shows its default', async () => {
    await show('{enabled: yes, max_rounds: 9}');
    expect((sw() as HTMLInputElement).checked).toBe(false);
    expect(within(row(words('review.enabled.label'))).getByText(words('review.enabled.ignored'))).toBeTruthy();
    expect(within(row(ROUNDS)).getByText(words('state.ignored'))).toBeTruthy();
    expect(within(row(ROUNDS)).getByText('2 rounds')).toBeTruthy();
  });
  it('a member set twice offers no change', async () => {
    await show('{reviewer_model: a/b, reviewer_model: c/d}');
    expect(within(row(REVIEWER)).getByText(words('state.twice'))).toBeTruthy();
    // It shows the model the agent takes (the last part it can use), never nothing or the default.
    expect(within(row(REVIEWER)).getByText('c/d')).toBeTruthy();
    expect((within(row(REVIEWER)).getByRole('button', { name: words('review.change') }) as HTMLButtonElement).disabled || within(row(REVIEWER)).getByRole('button', { name: words('review.change') }).getAttribute('aria-disabled') === 'true').toBe(true);
  });
  it('a Hoody-owned agent cannot be changed here', async () => {
    await show(null, { productOwned: true });
    expect((sw() as HTMLInputElement).disabled).toBe(true);
  });
});

describe('the switch', () => {
  it('turning it on saves the one line {enabled: true}, once, at the read revision', async () => {
    await show(null);
    await userEvent.click(sw());
    await settle();
    expect(f.q.puts).toHaveLength(1);
    expect(f.q.puts[0]).toMatchObject({ content: file('{enabled: true}'), expected: 'r1' });
    // While the save is out the switch shows what was sent and cannot be pressed again.
    expect((sw() as HTMLInputElement).checked).toBe(true);
    expect((sw() as HTMLInputElement).disabled).toBe(true);
    expect(f.q.puts).toHaveLength(1);
    await act(async () => { f.q.puts[0]!.answer(ok({ path: '/home/agents/helper.md', revision: 'r2' })); });
    await settle();
    expect((sw() as HTMLInputElement).checked).toBe(true);
    expect(screen.getByText(words('saved'))).toBeTruthy();
    expect(saved).toBe(1);
  });
  it('turning it off removes the member and keeps the others', async () => {
    await show('{enabled: true, max_rounds: 3}');
    await userEvent.click(sw());
    await settle();
    expect(f.q.puts[0]!.content).toBe(file('{max_rounds: 3}'));
  });
  it('a refusal says nothing was written and the switch shows the file again', async () => {
    await show(null);
    await userEvent.click(sw());
    await settle();
    await act(async () => { f.q.puts[0]!.answer(err('failed', { code: 'bad_request', status: 400 })); });
    await settle();
    expect(screen.getByText(words('refused', { code: 'bad_request' }))).toBeTruthy();
    expect((sw() as HTMLInputElement).checked).toBe(false);
    expect(saved).toBe(0);
  });
  it('a lost answer may have gone through: the switch waits, Check again only reads, the line in the file settles it', async () => {
    await show(null);
    await userEvent.click(sw());
    await settle();
    await act(async () => { f.q.puts[0]!.answer(err('pending')); });
    await settle();
    expect(screen.getByText(new RegExp(`^${esc(words('unsure'))}`))).toBeTruthy();
    expect((sw() as HTMLInputElement).disabled).toBe(true);
    expect(within(row(REVIEWER)).getByRole('button', { name: words('review.change') }).getAttribute('aria-disabled') === 'true' || (within(row(REVIEWER)).getByRole('button', { name: words('review.change') }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await settle();
    expect(f.q.gets).toHaveLength(2);
    await act(async () => { f.q.gets[1]!(doc(file(null), 'r1')); });
    await settle();
    // The file as it was proves nothing: still unsure, never sent again.
    expect(screen.getByText(new RegExp(esc(words('unsure.same'))))).toBeTruthy();
    expect(f.q.puts).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Check again' }));
    await settle();
    await act(async () => { f.q.gets[2]!(doc(file('{enabled: true}'), 'r2')); });
    await settle();
    expect((sw() as HTMLInputElement).checked).toBe(true);
    expect((sw() as HTMLInputElement).disabled).toBe(false);
    expect(saved).toBe(1);
    expect(f.q.puts).toHaveLength(1);
  });
});

describe('the models', () => {
  it('Change opens the chooser for that member with what it holds; a pick is saved as the quoted model', async () => {
    await show('{enabled: true, reviewer_model: "openai/gpt-5"}');
    await userEvent.click(within(row(REVIEWER)).getByRole('button', { name: words('review.change') }));
    expect(screen.getByRole('dialog', { name: 'pick reviewer_model' }).getAttribute('data-value')).toBe('openai/gpt-5');
    await act(async () => { pick.props!.onClose(); pick.props!.onPick('reviewer_model', 'deepseek/chat', false); });
    await settle();
    expect(f.q.puts[0]).toMatchObject({ content: file('{enabled: true, reviewer_model: "deepseek/chat"}'), expected: 'r1' });
    await act(async () => { f.q.puts[0]!.answer(ok({ path: '/home/agents/helper.md', revision: 'r2' })); });
    await settle();
    expect(within(row(REVIEWER)).getByText('deepseek/chat')).toBeTruthy();
  });
  it('Automatic removes the member; the checker is its own member', async () => {
    await show('{enabled: true, reviewer_model: "a/b", verifier_model: "c/d"}');
    await userEvent.click(within(row(CHECKER)).getByRole('button', { name: words('review.change') }));
    expect(screen.getByRole('dialog', { name: 'pick verifier_model' })).toBeTruthy();
    await act(async () => { pick.props!.onClose(); pick.props!.onPick('verifier_model', '', false); });
    await settle();
    expect(f.q.puts[0]!.content).toBe(file('{enabled: true, reviewer_model: "a/b"}'));
  });
  it('a pick the chooser refused is not sent and says why', async () => {
    await show(null);
    await userEvent.click(within(row(REVIEWER)).getByRole('button', { name: words('review.change') }));
    await act(async () => { pick.props!.onClose(); pick.props!.onRefused('reviewer_model', 'fusion/team', 'cannot'); });
    await settle();
    expect(within(row(REVIEWER)).getByText(words('review.pick.cannot', { model: 'fusion/team' }))).toBeTruthy();
    expect(f.q.puts).toHaveLength(0);
  });
  it('a model the line cannot hold is never written', async () => {
    await show(null);
    await act(async () => { pick.props!.onPick('reviewer_model', 'a b', false); });
    await settle();
    expect(f.q.puts).toHaveLength(0);
    expect(within(row(REVIEWER)).getByText(words('cannot'))).toBeTruthy();
  });
});

describe('the rounds', () => {
  const pick = async (option: string) => {
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: new RegExp(words('review.max_rounds.field')) }));
    await userEvent.click(screen.getByRole('option', { name: option }));
  };
  it('a choice of 1 to 5 is saved in the line; Default removes it', async () => {
    await show('{enabled: true}');
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: words('edit') }));
    await pick('4 rounds');
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: 'Save' }));
    await settle();
    expect(f.q.puts[0]!.content).toBe(file('{enabled: true, max_rounds: 4}'));
    await act(async () => { f.q.puts[0]!.answer(ok({ path: '/home/agents/helper.md', revision: 'r2' })); });
    await settle();
    expect(within(row(ROUNDS)).getByText('4 rounds')).toBeTruthy();
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: words('edit') }));
    await pick(words('review.max_rounds.byDefault', { n: '2' }));
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: 'Save' }));
    await settle();
    expect(f.q.puts[1]).toMatchObject({ content: file('{enabled: true}'), expected: 'r2' });
  });
  it('a conflict writes nothing and shows the file as it is now', async () => {
    await show('{enabled: true}');
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: words('edit') }));
    await pick('3 rounds');
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: 'Save' }));
    await settle();
    await act(async () => { f.q.puts[0]!.answer(err('failed', { code: 'revision_conflict', status: 409, notApplied: true })); });
    await settle();
    await act(async () => { f.q.gets[1]!(doc(file('{enabled: true, max_rounds: 5}'), 'r9')); });
    await settle();
    expect(screen.getByText(words('conflict'))).toBeTruthy();
    expect(within(row(ROUNDS)).getByText('5 rounds')).toBeTruthy();
    expect(f.q.puts).toHaveLength(1);
    // What the person chose stays in the open editor, to save over that or to cancel.
    expect(within(row(ROUNDS)).getByRole('button', { name: new RegExp(words('review.max_rounds.field')) })).toHaveTextContent('3 rounds');
  });
});

// What the rows say while a save is out, and that its editor cannot change under it.
describe('while a save is out', () => {
  it('turning on a value the agent skipped: while the answer is lost, the help no longer says review stays off', async () => {
    await show('{enabled: yes}');
    expect(within(row(words('review.enabled.label'))).getByText(words('review.enabled.ignored'))).toBeTruthy();
    await userEvent.click(sw());
    await settle();
    await act(async () => { f.q.puts[0]!.answer(err('pending')); });
    await settle();
    expect((sw() as HTMLInputElement).checked).toBe(true);
    expect(within(row(words('review.enabled.label'))).queryByText(words('review.enabled.ignored'))).toBeNull();
    expect(within(row(words('review.enabled.label'))).getByText(words('review.enabled.help'))).toBeTruthy();
  });
  it('the rounds editor that sent the save cannot be changed until the answer is in', async () => {
    await show('{enabled: true}');
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: words('edit') }));
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: new RegExp(words('review.max_rounds.field')) }));
    await userEvent.click(screen.getByRole('option', { name: '4 rounds' }));
    await userEvent.click(within(row(ROUNDS)).getByRole('button', { name: 'Save' }));
    await settle();
    expect(f.q.puts).toHaveLength(1);
    const box = within(row(ROUNDS)).getByRole('button', { name: new RegExp(words('review.max_rounds.field')) });
    expect((box as HTMLButtonElement).disabled || box.getAttribute('aria-disabled') === 'true').toBe(true);
  });
});
