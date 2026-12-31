// drawn: The queue and the line over the box follow the running turn and the open thing.
// A message that goes with the open thing (kit askAbout): it is not sent once that thing is no more, wherever it waited; what waits for
// its turn keeps what it was queued with; and what is selected goes with each message, also in a chat already about the thing.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetQueuedForTests, setQueued } from '@kit/agent/queuedSend';
import { agentStartText, parseAskMessage } from '@kit/ask';
import { aboutContext, aboutLabel } from '@kit/askAbout.pure';
import { aboutAway, aboutBack, aboutEnded } from '@kit/askAboutEnded';
import * as A from './attach';
import { Composer, heldKey } from './Composer';
import * as C from './conv';
import { AskEngine, type Slot, type StoreIO } from './engine';
import { FakeAgent, manualClock, type FakeOptions } from './fake';
import type { AskStore } from './logic';
import type { PageSees } from './pageSees';
import { canEdit, canResend } from './rowActions';
import strings from './strings.en.json';

afterEach(() => { cleanup(); resetQueuedForTests(); });

const ACCOUNT = '64f0ada00000000000000001';
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';
const slot: Slot = { account: ACCOUNT, project: '6a0000000000000000000001', computer: 'c0a7150000000000000000a1', realm: REALM, name: 'atlas' };
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89];

function memStore(): StoreIO {
  let st: AskStore = { v: 1, a: {} };
  return { read: () => JSON.parse(JSON.stringify(st)), write: (_a, s) => { if (s) st = JSON.parse(JSON.stringify(s)); } };
}
async function setup(o: Partial<FakeOptions> = {}) {
  const clock = manualClock();
  const agent = new FakeAgent({ account: ACCOUNT, pace: 10, realms: [REALM], ...o }, clock);
  const eng = new AskEngine(slot, agent, memStore(), clock);
  eng.revokeUrl = () => undefined;
  const flush = async (ms = 0) => {
    const drain = async () => { for (let i = 0; i < 20; i++) { await Promise.resolve(); clock.run(0); } };
    await act(async () => {
      await drain();
      for (let left = ms; left > 0; left -= 10) { clock.run(Math.min(10, left)); await drain(); }
    });
  };
  eng.open();
  await flush();
  return { agent, eng, flush, snap: () => eng.getSnapshot() };
}
const calls = (agent: FakeAgent, m: string) => agent.log.filter((x) => x[0] === m);
const users = (s: any): C.UserMsg[] => C.blocks({ ...s.conv, saved: undefined }, 0).filter((b) => b.k === 'user').map((b: any) => b.msg);
let n = 0;
const image = () => { const id = 'i' + ++n; return A.prepare(id, 'shot.png', new Uint8Array([...PNG, n]), () => 'blob:' + id); };

// Another id in each test: an ending counts for the whole page's life.
const note = (id: string, title: string, part?: string): PageSees => {
  const line = aboutLabel(title, part);
  return { sign: 'book', line, context: aboutContext(id, [`note “${title}”`, part ? `Selected: ${part} at 3` : ''], part), asks: [], about: { id, title }, ...(part ? { part: true as const } : {}) };
};
const tagged = (words: string, s: PageSees) => agentStartText(words, s.context, { contextLabel: s.line })!;

describe('the engine', () => {
  it('holds a first message back whose thing ends while the session is made, and gives the words back', async () => {
    const t = await setup();
    const text = tagged('Read', note('n~first', 'Pricing'));
    expect(t.eng.send(text)).toBe(true);
    aboutEnded('n~first');
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(0);
    const [uid] = t.eng.restorable();
    expect(uid).toBe(users(t.snap())[0]!.id);
    expect(t.eng.takeBack(uid!)).toBe(text);
    expect(t.snap().att.dropped).toBe('ask.queuedNext.pageEnded');
  });

  it('a first message waits while no tab shows its thing, also when one came and went in one go', async () => {
    const t = await setup();
    expect(t.eng.send(tagged('Read', note('n~load', 'Pricing')))).toBe(true);
    aboutAway('n~load');
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(0);
    aboutBack('n~load');
    aboutAway('n~load');
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(0);
    expect(users(t.snap())[0]!.state).toBe('sending');
    aboutBack('n~load');
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(1);
  });

  it('New waits meanwhile, and a chat that is left keeps the message as not sent', async () => {
    const t = await setup();
    t.eng.send('Build me a small dashboard');
    await t.flush(2000);
    const before = calls(t.agent, 'turn').length;
    aboutAway('n~left');
    t.eng.send(tagged('Read', note('n~left', 'Pricing')));
    await t.flush(1000);
    expect(t.eng.newWaits()).toBe(true);
    const row = users(t.snap()).find((u) => u.state === 'sending')!;
    t.eng.newConversation(true);
    expect(t.eng.leftInChat(row.key)).toBe(true);
    aboutBack('n~left');
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(before);
  });

  it('sends a message whose thing was told anew after it had ended', async () => {
    const t = await setup();
    aboutEnded('n~again');
    expect(t.eng.send(tagged('Read', note('n~again', 'Pricing')))).toBe(true);
    await t.flush(1000);
    expect(calls(t.agent, 'turn')).toHaveLength(1);
  });

  it('Send again cannot send a refused follow-up after its thing ended', async () => {
    const t = await setup({ pace: 200 });
    t.eng.send('Build me a small dashboard');
    await t.flush(250);
    const real = (t.agent as any).command.bind(t.agent);
    let done = false;
    (t.agent as any).command = (...a: unknown[]) => { if (done) return real(...a); done = true; t.agent.log.push(['command', a]); return Promise.reject({ status: 403, code: 'forbidden' }); };
    t.eng.send(tagged('Read', note('n~refused', 'Pricing')));
    await t.flush(50);
    const row = users(t.snap()).find((u) => u.state === 'notSent')!;
    aboutEnded('n~refused');
    t.eng.resend(row.id);
    await t.flush(50);
    expect(calls(t.agent, 'command')).toHaveLength(1);
    expect(t.eng.restorable()).toEqual([row.id]);
    const now = users(t.snap()).find((u) => u.id === row.id)!;
    expect([canResend(now), canEdit(now)], 'only Edit helps').toEqual([false, true]);
  });

  it('takes the same words with another selection for the same message', async () => {
    const t = await setup({ pace: 400 });
    t.eng.send('Build me a small dashboard');
    await t.flush(450);
    t.eng.send(tagged('Make this shorter', note('n~dup', 'Pricing', 'selected text')));
    await t.flush(10);
    expect(t.eng.send(tagged('Make this shorter', note('n~dup', 'Pricing', 'selected part')))).toBe(false);
    expect(t.snap().dup).toMatchObject({ earlier: false });
    expect(calls(t.agent, 'command')).toHaveLength(1);
  });

  it.each([false, true])('Retry of joined messages, each with its own thing (the second one ended: %s)', async (ended) => {
    const t = await setup({ script: [[{ k: 'fail', code: 'provider_error' }]] });
    const id = (x: string) => `n~retry-${x}-${String(ended)}`;
    const one = tagged('First', note(id('a'), 'One')), two = tagged('Second', note(id('b'), 'Two')), three = tagged('Third', note(id('c'), 'Three'));
    expect(t.eng.send(one)).toBe(true);
    await t.flush(2000);
    const eng = t.eng as any, store = eng.owner, conv: C.Conv = eng.conv;
    const uid = conv.turns[0]!.users[0]!;
    const first = { ...conv.users[uid]!, commandId: 'c1' };
    const follow = { ...first, id: 'follow', key: 'k2', commandId: 'c2', text: two };
    // It reached the same turn later and is no part of the Retry: what it named does not count.
    const late = { ...first, id: 'late', key: 'k3', commandId: 'c3', text: three };
    const turn = { ...conv.turns[0]!, users: [uid, 'follow', 'late'], batch: ['c1', 'c2'] };
    eng.conv = { ...conv, users: { ...conv.users, [uid]: first, follow, late }, turns: [turn] };
    store.identified.set(first.turnId, turn);
    aboutEnded(id('c'));
    if (ended) aboutEnded(id('b'));
    expect(await t.eng.retryMsg(uid)).toBe(!ended);
    await t.flush(2000);
    expect(calls(t.agent, 'turn')).toHaveLength(ended ? 1 : 2);
    if (ended) { expect(store.identified.get(first.turnId).retryNote).toBe('ask.queuedNext.pageEnded'); return; }
    // The joined message waits once more while its second thing ends.
    const joined = Object.values((eng.conv as C.Conv).users).find((u) => u.text === `${one}\n\n${two}`)!;
    const call = vi.fn(async () => undefined);
    await eng.postMessage(joined, call);
    aboutEnded(id('b'));
    await expect(eng.postMessage(joined, call)).rejects.toThrow();
    expect(call).toHaveBeenCalledTimes(1);
  });
});

describe('the message box', () => {
  let words = '';
  const Box = ({ eng, sees }: { eng: AskEngine; sees: PageSees }) => {
    const snap = useSyncExternalStore(eng.subscribe, eng.getSnapshot, eng.getSnapshot);
    return <Composer eng={eng} snap={snap} computer="atlas" draft={words} setDraft={(v) => { words = v; }} note={null} onDismissNote={() => undefined} flash={false} inputRef={{ current: null }} onTyping={() => undefined} sees={sees} />;
  };
  const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  const wire = (t: Awaited<ReturnType<typeof setup>>) => calls(t.agent, 'turn').map((x) => parseAskMessage((x[1] as string[])[1]!));

  /** A picture waits for the running reply, so Send queues it beside `sees`. */
  async function queue(sees: PageSees) {
    const t = await setup({ pace: 200 });
    t.eng.send('Build me a small dashboard');
    await t.flush(250);
    words = 'Look at this';
    const ui = render(<Box eng={t.eng} sees={sees} />);
    act(() => { t.eng.attach([image()], words); });
    await t.flush();
    send();
    await t.flush();
    expect(screen.getByText(strings['ask.queuedNext.on'])).toBeInTheDocument();
    return { t, ui };
  }

  it('a queued message goes with what was open when it was queued', async () => {
    const { t, ui } = await queue(note('n~q1', 'Pricing', 'selected text'));
    ui.rerender(<Box eng={t.eng} sees={note('n~q2', 'Roadmap')} />);
    expect(screen.getByText('Pricing · selected text')).toBeInTheDocument();
    expect(screen.queryByText('Roadmap')).toBeNull();
    await t.flush(6000);
    expect(wire(t)).toHaveLength(2);
    expect(wire(t)[1]).toMatchObject({ text: 'Look at this', contextLabel: 'Pricing · selected text' });
  });

  it('and is held back at once when that ends', async () => {
    const { t, ui } = await queue(note('n~q3', 'Pricing'));
    ui.rerender(<Box eng={t.eng} sees={note('n~q4', 'Roadmap')} />);
    act(() => { aboutEnded('n~q3'); });
    expect(screen.getByText(strings['ask.queuedNext.pageEnded'])).toBeInTheDocument();
    await t.flush(6000);
    expect(wire(t)).toHaveLength(1);
    expect(words).toBe('Look at this');
  });

  it.each([['a tab is back', true], ['it was taken back', false]])('it stays while no tab shows its thing, and the line still names it: %s', async (how, back) => {
    const id = `n~away-${how}`;
    const { t } = await queue(note(id, 'Pricing'));
    act(() => { aboutAway(id); });
    await t.flush(6000);
    expect(wire(t), 'the turn is over').toHaveLength(1);
    expect(screen.getByText(strings['ask.queuedNext.on'])).toBeInTheDocument();
    expect(screen.getByText('Pricing')).toBeInTheDocument();
    act(() => { (back ? aboutBack : aboutEnded)(id); });
    await t.flush(3000);
    expect(wire(t)).toHaveLength(back ? 2 : 1);
    if (!back) expect(screen.getByText(strings['ask.queuedNext.pageEnded'])).toBeInTheDocument();
  });

  it('words given back by Stop go with what was open then, never with an earlier message\'s selection', async () => {
    const { t, ui } = await queue(note('n~q7', 'Pricing', 'selected text'));
    await t.flush(6000);
    expect(wire(t)).toHaveLength(2);
    words = 'Look again';
    ui.rerender(<Box eng={t.eng} sees={note('n~q8', 'Roadmap')} />);
    act(() => { setQueued(heldKey(t.eng, t.snap().conv.sid), 'stopped'); });
    expect(screen.queryByText('Pricing · selected text')).toBeNull();
    ui.rerender(<Box eng={t.eng} sees={note('n~q7', 'Pricing', 'selected part')} />);
    expect(screen.queryByText('Pricing · selected part'), 'opened later').toBeNull();
  });

  it('its words deleted before Stop: the next words go with what is open then, beside the picture that stayed', async () => {
    const { t, ui } = await queue(note('n~q9', 'Pricing'));
    const open = note('n~q10', 'Roadmap');
    words = '';
    ui.rerender(<Box eng={t.eng} sees={open} />);
    act(() => { setQueued(heldKey(t.eng, t.snap().conv.sid), 'stopped'); });
    words = 'And this one';
    ui.rerender(<Box eng={t.eng} sees={open} />);
    expect(screen.queryByText('Pricing')).toBeNull();
    expect(screen.getByText('Roadmap')).toBeInTheDocument();
    expect(t.snap().att.items).toHaveLength(1);
  });

  it('taken out of the queue and queued again, it goes with what is open then', async () => {
    const { t, ui } = await queue(note('n~q5', 'Pricing'));
    fireEvent.click(screen.getByRole('button', { name: strings['ask.queuedNext.cancel'] }));
    ui.rerender(<Box eng={t.eng} sees={note('n~q6', 'Roadmap')} />);
    expect(screen.queryByText('Pricing')).toBeNull();
    send();
    await t.flush(6000);
    expect(wire(t)[1]).toMatchObject({ text: 'Look at this', contextLabel: 'Roadmap' });
  });

  it('a chat about a thing names it once, and what is selected with each message', async () => {
    const t = await setup();
    const say = async (text: string, sees: PageSees) => {
      words = text;
      const ui = render(<Box eng={t.eng} sees={sees} />);
      await t.flush();
      send();
      await t.flush(3000);
      ui.unmount();
    };
    await say('What is missing?', note('n~s', 'Pricing', 'selected text'));
    await say('And now?', note('n~s', 'Pricing'));
    await say('Improve it', note('n~s', 'Pricing', 'selected part'));
    await say('Another note', note('n~other', 'Roadmap', 'selected text'));
    expect(wire(t).map((m) => m.contextLabel)).toEqual(['Pricing · selected text', null, 'Pricing · selected part', null]);
    render(<Box eng={t.eng} sees={note('n~s', 'Pricing')} />);
    expect(screen.getByText('This chat is about “Pricing”')).toBeInTheDocument();
  });
});
