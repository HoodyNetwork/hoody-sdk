// Vitest: the message form hands the Bot exactly one text, led by the task, and offers no second send while the first is unknown.
// Before Send it says what a message does to the Bot's own waiting request (an approval declined, a question skipped), and while
// the open list is out of date Send waits.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, within } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { GATE_SEND } from '@kit';
import { useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Change, Delegate, TaskMessageAnswer } from './data';
import { MessageTaskDrawer } from './parts/MessageTask';
import strings from './strings.en.json';
import voice from './voice/voiceWords.strings.en.json';

afterEach(() => cleanup());

const TASK: Delegate = { sessionId: '9a1be4c07d2f4c11', title: 'Read deploy log', state: 'working', computerId: 'c1', model: 'm', waitingOn: null, startedAt: 'x' };
type Send = Change<TaskMessageAnswer, { sessionId: string; text: string }>;
const fake = (over: Partial<Send> = {}): Send & { run: ReturnType<typeof vi.fn> } => ({
  run: vi.fn(async () => ({ outcome: 'done' as const, data: { queued: false } })),
  outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
  readBack: vi.fn(async () => false), dismiss: vi.fn(), reset: vi.fn(),
  held: () => (over.outcome === 'pending' ? [{ identity: {}, hold: 'h1' }] : []),
  ...over,
}) as Send & { run: ReturnType<typeof vi.fn> };

async function show(ui: ReactNode): Promise<void> {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <>{ui}</> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
}

describe('a request that arrives while the form is open', () => {
  const real = GATE_SEND.now;
  afterEach(() => { GATE_SEND.now = real; });
  it.each([
    ['an approval', false, 'say.heldDeclines'],
    ['a question', true, 'say.heldQuestion'],
  ] as const)('%s: the first Send, also held down, sends nothing and says so; the words stay; a later one sends', async (_name, question, words) => {
    let now = 1000;
    GATE_SEND.now = () => now;
    const send = fake();
    let arrive: () => void = () => undefined;
    function Form() {
      const [gate, setGate] = useState<string | null>(null);
      arrive = () => setGate('g1~1');
      return <MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines={gate !== null} question={question} gateId={gate} />;
    }
    await show(<Form />);
    const dialog = await screen.findByRole('dialog');
    const box = within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] });
    await userEvent.type(box, 'raise the limit');
    act(() => arrive());
    const press = () => userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    await press();
    expect(within(dialog).getByText(strings[words])).toBeInTheDocument();
    // Enter held on the button: a pause of half a second, then one press after another.
    now += 500;
    for (let i = 0; i < 5; i++) { now += 30; await press(); }
    expect(send.run).not.toHaveBeenCalled();
    expect(box).toHaveValue('raise the limit');
    now += GATE_SEND.heldKeyMs;
    await press();
    expect(send.run).toHaveBeenCalledTimes(1);
  });
  it('before the first letter: the first Send is held back as well, and the words stay', async () => {
    let now = 1000;
    GATE_SEND.now = () => now;
    const send = fake();
    let arrive: () => void = () => undefined;
    function Form() {
      const [gate, setGate] = useState<string | null>(null);
      arrive = () => setGate('g1~1');
      return <MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines={gate !== null} gateId={gate} />;
    }
    await show(<Form />);
    const dialog = await screen.findByRole('dialog');
    act(() => arrive());
    const box = within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] });
    await userEvent.type(box, 'raise the limit');
    const press = () => userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    await press();
    expect(send.run).not.toHaveBeenCalled();
    expect(within(dialog).getByText(strings['say.heldDeclines'])).toBeInTheDocument();
    expect(box).toHaveValue('raise the limit');
    now += GATE_SEND.heldKeyMs;
    await press();
    expect(send.run).toHaveBeenCalledTimes(1);
  });
  it.each(['refused', 'dropped'] as const)('between Send and its answer, and the message was %s: the next Send is held back, the words stay', async (how) => {
    let now = 1000;
    GATE_SEND.now = () => now;
    const run = vi.fn(async () => ({ outcome: 'failed' as const }));
    let arrive: () => void = () => undefined;
    let refuse: () => void = () => undefined;
    function Form() {
      const [gate, setGate] = useState<string | null>(null);
      const [state, setState] = useState<'idle' | 'running' | 'answered'>('idle');
      arrive = () => setGate('g1~1');
      refuse = () => setState('answered');
      const answer = how === 'refused' ? { outcome: 'failed' as const } : { outcome: 'done' as const, data: { queued: false, dropped: 'access_revoked' } as TaskMessageAnswer };
      const send = fake({ run: (async (...a: []) => { setState('running'); return run(...a); }) as never, running: state === 'running', ...(state === 'answered' ? answer : {}) });
      return <MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines={gate !== null} gateId={gate} />;
    }
    await show(<Form />);
    const dialog = await screen.findByRole('dialog');
    const box = within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] });
    await userEvent.type(box, 'raise the limit');
    const press = () => userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    await press();
    expect(run).toHaveBeenCalledTimes(1);
    act(() => arrive());
    act(() => refuse());
    expect(box).toHaveValue('raise the limit');
    await press();
    expect(run).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText(strings['say.heldDeclines'])).toBeInTheDocument();
    expect(box).toHaveValue('raise the limit');
    now += GATE_SEND.heldKeyMs;
    await press();
    expect(run).toHaveBeenCalledTimes(2);
    // On its way: no longer "Not sent", but what sending does.
    expect(within(dialog).queryByText(strings['say.heldDeclines'])).toBeNull();
    expect(within(dialog).getByText(strings['say.declines'])).toBeInTheDocument();
  });
  it('another request in its place holds the next Send back again; while Send waits the form does not say "Send again"', async () => {
    let now = 1000;
    GATE_SEND.now = () => now;
    const send = fake();
    let arrive: (id: string) => void = () => undefined;
    let offline: (on: boolean) => void = () => undefined;
    function Form() {
      const [gate, setGate] = useState<string | null>(null);
      const [off, setOff] = useState(false);
      arrive = setGate;
      offline = setOff;
      return <MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines={gate !== null} gateId={gate} waitWhy={off ? strings['say.whyOffline'] : undefined} />;
    }
    await show(<Form />);
    const dialog = await screen.findByRole('dialog');
    const box = within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] });
    await userEvent.type(box, 'raise the limit');
    const press = () => userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    act(() => arrive('g1~1'));
    await press();
    act(() => arrive('g2~1'));
    expect(within(dialog).queryByText(strings['say.heldDeclines'])).toBeNull();
    now += GATE_SEND.heldKeyMs;
    await press();
    expect(send.run).not.toHaveBeenCalled();
    expect(within(dialog).getByText(strings['say.heldDeclines'])).toBeInTheDocument();
    act(() => offline(true));
    expect(within(dialog).queryByText(strings['say.heldDeclines'])).toBeNull();
    expect(within(dialog).getByText(strings['say.declines'])).toBeInTheDocument();
    act(() => offline(false));
    now += GATE_SEND.heldKeyMs;
    expect(box).toHaveValue('raise the limit');
    await press();
    expect(send.run).toHaveBeenCalledTimes(1);
  });
  it('one that waited already when the form opened holds nothing back: the form says what sending does', async () => {
    const send = fake();
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines gateId="g1~1" />);
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] }), 'raise the limit');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    expect(send.run).toHaveBeenCalledTimes(1);
  });
});

describe('the message form', () => {
  it('sends the words once, led by the task and its session', async () => {
    const send = fake();
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} />);
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] }), 'raise the limit');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    expect(send.run).toHaveBeenCalledTimes(1);
    expect(send.run).toHaveBeenCalledWith({ sessionId: '9a1be4c07d2f4c11', text: 'For the task “Read deploy log” (session 9a1be4c07d2f4c11): raise the limit' });
  });

  it('while the page is offline it says why and cannot send', async () => {
    const send = fake();
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} declines stale botStale waitWhy={strings['say.whyOffline']} />);
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] }), 'raise the limit');
    // The cause is said, not what it leads to (the reads that fail while offline).
    expect(within(dialog).getByText(strings['say.whyOffline'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['bot.stale'])).toBeNull();
    expect(within(dialog).queryByText(strings['bg.stale'])).toBeNull();
    expect(within(dialog).getByRole('button', { name: strings['task.msgSend'] })).toBeDisabled();
    await userEvent.keyboard('{Enter}');
    expect(send.run).not.toHaveBeenCalled();
  });

  it('while the first is unknown it says so, offers Check and Dismiss, and cannot send again', async () => {
    const send = fake({ outcome: 'pending' });
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} />);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(strings['task.msgMaybe'])).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: strings['task.msgSend'] })).toBeDisabled();
    expect(send.run).not.toHaveBeenCalled();
  });

  it.each([
    ['the open list is out of date (its task may have ended)', { stale: true }, 'bg.stale'],
    ['the Bot is out of date (a request it waits on may not be shown)', { botStale: true }, 'bot.stale'],
    ['both are: the Bot\'s words', { stale: true, botStale: true }, 'bot.stale'],
  ] as const)('while %s Send waits, said so; what is written stays', async (_name, props, words) => {
    const send = fake();
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} {...props} />);
    const dialog = await screen.findByRole('dialog');
    const box = within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] });
    await userEvent.type(box, 'raise the limit');
    expect(within(dialog).getByText(strings[words])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings[words === 'bg.stale' ? 'bot.stale' : 'bg.stale'])).toBeNull();
    expect(within(dialog).getByRole('button', { name: strings['task.msgSend'] })).toBeDisabled();
    await userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    expect(send.run).not.toHaveBeenCalled();
    expect(box).toHaveValue('raise the limit');
  });

  it('a refusal says the message was not sent', async () => {
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake({ outcome: 'failed' })} />);
    expect(await screen.findByText(strings['task.msgFailed'])).toBeInTheDocument();
  });

  it('a message the Bot dropped says it was not sent, in the words for its reason; never "Sent", and Send stays offered', async () => {
    const send = fake({ outcome: 'done', data: { queued: false, dropped: 'access_revoked' } });
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={send} />);
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(voice['textDropped.access_revoked'])).toBeInTheDocument();
    expect(within(dialog).queryByText(strings['task.msgSent'])).toBeNull();
    await userEvent.type(within(dialog).getByRole('textbox', { name: strings['task.msgLabel'] }), 'again');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['task.msgSend'] }));
    expect(send.run).toHaveBeenCalledTimes(1);
  });

  it('a dropped message with a reason the Hub does not know still says it was not sent', async () => {
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake({ outcome: 'done', data: { queued: false, dropped: 'something_new' } })} />);
    expect(await screen.findByText(voice['textDropped.other'])).toBeInTheDocument();
    expect(screen.queryByText(strings['task.msgSent'])).toBeNull();
  });

  it('while the Bot waits on its approval, the form says before Send that sending declines it; not otherwise', async () => {
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake()} declines />);
    expect(await screen.findByText(strings['say.declines'])).toBeInTheDocument();
    cleanup();
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake()} />);
    await screen.findByRole('dialog');
    expect(screen.queryByText(strings['say.declines'])).toBeNull();
  });

  it('while the Bot waits on its own question, the form says sending skips it (never "declines the approval")', async () => {
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake()} declines question />);
    expect(await screen.findByText(strings['say.skipsQuestion'])).toBeInTheDocument();
    expect(screen.queryByText(strings['say.declines'])).toBeNull();
  });

  it('a busy Bot queues it, and the form says so', async () => {
    await show(<MessageTaskDrawer task={TASK} onClose={() => undefined} send={fake({ outcome: 'done', data: { queued: true } })} />);
    expect(await screen.findByText(strings['task.msgQueued'])).toBeInTheDocument();
  });
});
