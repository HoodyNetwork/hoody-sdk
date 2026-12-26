// Vitest: a card whose host names who asks reads who, what, the call, the choices. Why it is asked and what one answer covers stand
// behind "Why am I asked?", closed. Of several requests it says which one it is, with the ways to the others. Without a host that
// names anyone (the AI page) nothing of this shows. The choices themselves are the same either way.
import { render, screen, userEvent } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import { GateAsker, GateCard, type CardProps, type GateAskerView, type GateView } from './GateCard';
import K from './Conversation.strings.en.json';

const bash: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm run build' }, offerSession: false };
const props = (o: Partial<CardProps> = {}): CardProps => ({ gate: bash, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const show = (asker: GateAskerView | null, o: Partial<CardProps> = {}) => render(<GateAsker.Provider value={asker}><GateCard {...props(o)} /></GateAsker.Provider>);
const say = (key: keyof typeof K, v: Record<string, string>) => Object.entries(v).reduce((s, [k, x]) => s.replace(`{{${k}}}`, x), K[key]);
const heading = () => screen.getByRole('heading', { level: 3 }).textContent;
const choices = () => screen.getAllByRole('button').map((b) => b.textContent).filter((x) => x?.startsWith(K['agent.allowOnce']) || x?.startsWith(K['agent.deny']) || x === K['agent.addReason']);

describe('a card that names who asks', () => {
  it.each([
    ['bash', 'agent.asker.bash'], ['write_file', 'agent.asker.file'], ['upsert_workflow', 'agent.asker.workflow'], ['browser_open', 'agent.asker.tool'], ['', 'agent.asker.any'],
  ] as const)('says what is asked for the tool "%s"', (tool, key) => {
    show({ name: 'Chief' }, { gate: { ...bash, tool } });
    expect(heading()).toBe(say(key, { who: 'Chief' }));
  });

  it('keeps the reason and what one answer covers behind "Why am I asked?"', async () => {
    show({ name: 'Chief', why: 'A rule asks.' });
    expect(screen.queryByText(K['agent.needsYou'])).toBeNull();
    expect(screen.queryByText(K['agent.act.bash'])).toBeNull();
    const why = screen.getByRole('button', { name: K['agent.asker.why'] });
    expect(why).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('A rule asks.')).not.toBeVisible();
    await userEvent.click(why);
    expect(screen.getByText('A rule asks.')).toBeVisible();
    expect(screen.getByText(K['agent.coversCall'])).toBeVisible();
  });

  it('offers the same choices as without a name', () => {
    const { unmount } = show(null);
    const plain = choices();
    expect(heading()).toBe(K['agent.allowTitle']);
    expect(screen.queryByRole('button', { name: K['agent.asker.why'] })).toBeNull();
    expect(screen.getByText(K['agent.coversCall'])).toBeVisible();
    unmount();
    show({ name: 'Chief', why: 'A rule asks.' });
    expect(choices()).toEqual(plain);
  });

  it('names the task it asks for, and hides a key in either name', () => {
    show({ name: 'Chief sk-live0123456789abcdefghij', task: 'Deploy\nthe shop' });
    expect(screen.getByText(say('agent.asker.task', { task: 'Deploy the shop' }))).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('sk-live0123456789abcdefghij');
  });

  it('says which of several it is, and goes to the others without deciding', async () => {
    const onPrevious = vi.fn(), onNext = vi.fn(), onDecide = vi.fn();
    show({ name: 'Chief', place: { n: 2, of: 3, onPrevious, onNext } }, { onDecide });
    expect(screen.getByText(say('agent.asker.place', { n: '2', of: '3' }))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: K['agent.asker.next'] }));
    await userEvent.click(screen.getByRole('button', { name: K['agent.asker.previous'] }));
    expect([onNext.mock.calls.length, onPrevious.mock.calls.length, onDecide.mock.calls.length]).toEqual([1, 1, 0]);
  });

  it('a question says who asks it', () => {
    show({ name: 'Chief' }, { gate: { kind: 'question', risk: '', question: 'Which branch?', options: [] } });
    expect(heading()).toBe(say('agent.asker.question', { who: 'Chief' }));
    expect(screen.queryByRole('button', { name: K['agent.asker.why'] })).toBeNull();
  });
});
