// parts/AnswerBox.tsx: files that go with an answer to a Bot. Each goes up by itself, the answer leaves with the ids of what stands in the
// box and never before all of them are up, and a file that is there does not go up again.
// drawn: which files are named above the box, and what the line below says, is only there once the box is drawn
// eslint-disable-next-line no-restricted-imports -- a router harness for the links of the box, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { CoreQueryProvider, queryClient } from '@core';
import { bump } from '@core/ctx';
import { boot, calls, onFetch, type Call, type Reply } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { PageNavHoldContext, type PageNavHold } from '@kit/navhold';
import { Activity, createRef, useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import kit from '@kit/agent/Conversation.strings.en.json';
import { filesHeld } from './add/boxFiles';
import { registerTargets } from './data';
import { AnswerBox, type AnswerBoxHandle, type AnswerBoxProps, type AnswerFile } from './parts/AnswerBox';
import own from './parts/AnswerBox.strings.en.json';
import { settleSent } from './parts/sentAnswers';
import strings from './strings.en.json';

const REALM = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const KEY = `c1~${REALM}~chief`;
const files = { accept_owner: true, allowed_kinds: ['image', 'text', 'csv'], supported_kinds: ['image', 'text', 'csv'], any_type_owner: false, max_file_bytes: 10_485_760, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 268_435_456, vision_fallback: 'agent' };
const wire = { id: 'chief', uid: 'bot-1', name: 'Chief', files, turn_running: false, queued: 0, session_id: '', revision: 4, guardrail_revision: 1 };
const isUpload = (c: Call) => c.method === 'POST' && /\/bots\/chief\/files\?/.test(c.url);
const ups = () => calls.filter(isUpload);
const nameOf = (c: Call) => new URL(c.url, 'https://x.example').searchParams.get('name');
let answer: (c: Call, n: number) => Reply;
let view: Reply;
const id = (n: number) => `bf_7KQ2M9T4XW1HB4${String(n).padStart(2, '0')}`;
const taken = (c: Call, n: number): Reply => ({ status: 200, body: { file: { id: id(n), ref: `f${n}`, name: nameOf(c), kind: 'csv', media_type: 'text/csv', size: 4, state: 'staged' } } });

beforeEach(() => {
  boot({ realm: REALM });
  act(() => bump('account'));
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
  answer = taken;
  view = { status: 200, body: wire };
  onFetch(reply);
});
const reply = (c: Call): Reply => {
  if (isUpload(c)) return answer(c, ups().length);
  if (/\/version/.test(c.url)) return { status: 200, body: { api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [{ name: 'bot_files', supported: true, available: true }] } };
  if (/\/bots\/chief(\?|$)/.test(c.url)) return view;
  return { status: 404, body: { code: 'not_found' } };
};

/** Set: the box stands in a page the shell keeps, and `leave` puts that page to rest. */
let kept: PageNavHold | null = null;
async function draw(over: Partial<AnswerBoxProps> = {}) {
  const onSend = vi.fn<(files: readonly AnswerFile[]) => boolean>(() => true);
  const ref = createRef<AnswerBoxHandle>();
  let set: (p: Partial<AnswerBoxProps>) => void = () => undefined;
  let leave: () => void = () => undefined;
  let back: () => void = () => undefined;
  function Page() {
    const [text, setText] = useState('');
    const [more, setMore] = useState<Partial<AnswerBoxProps>>(over);
    const [isHere, setHere] = useState(true);
    set = setMore;
    leave = () => setHere(false);
    back = () => setHere(true);
    const drawn = <AnswerBox ref={ref} botKey={KEY} place="card-1" wants="file" folder="/work" stage="open" label="Your answer" text={text} onText={setText} max={2000} onSend={onSend} {...more} />;
    if (kept) return <PageNavHoldContext value={kept}><Activity mode={isHere ? 'visible' : 'hidden'}>{drawn}</Activity></PageNavHoldContext>;
    return isHere ? drawn : null;
  }
  const router = createRouter({ routeTree: createRootRoute({ component: Page }), history: createMemoryHistory({ initialEntries: ['/feed'] }) });
  const { container } = render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
  await act(async () => { await router.load(); });
  return { container, onSend, ref, now: (p: Partial<AnswerBoxProps>) => act(async () => { set({ ...over, ...p }); }), leave: () => act(async () => { leave(); }), back: () => act(async () => { back(); }) };
}
const csv = (name: string, text = 'a,b\n') => new File([text], name, { type: 'text/csv' });
const chooser = () => screen.findByRole('button', { name: own['answer.file'] });
const give = async (root: HTMLElement, ...chosen: File[]) => {
  await chooser();
  await act(async () => { fireEvent.change(root.querySelector('input[type=file]')!, { target: { files: chosen } }); });
  for (const f of chosen) await waitFor(() => expect(box()?.textContent).toContain(f.name));
};
const box = () => screen.queryByRole('list', { name: kit['agent.attList'] });
const press = (name: string) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const send = () => press(strings['say.send']);
/** Uploads wait until the returned function is called. */
const slow = () => {
  let free: () => void = () => undefined;
  const held = new Promise<void>((r) => { free = r; });
  onFetch(async (c, signal) => {
    if (isUpload(c)) await Promise.race([held, new Promise<void>((r) => { signal?.addEventListener('abort', () => r()); })]);
    return reply(c);
  });
  return () => act(async () => { free(); await held; });
};

describe('an answer with files', () => {
  it('sends each file by itself with a key of its own, and the answer with their ids, in order', async () => {
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'), csv('b.csv', 'c,d\n'));
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledExactlyOnceWith([{ id: id(1), name: 'a.csv' }, { id: id(2), name: 'b.csv' }]));
    expect(ups().map(nameOf)).toEqual(['a.csv', 'b.csv']);
    expect(new Set(ups().map((c) => c.headers['idempotency-key'])).size).toBe(2);
    expect(new TextDecoder().decode(ups()[0]!.raw as Uint8Array)).toBe('a,b\n');
  });

  it('keeps the answer back when one fails, says which, and Try again sends only that one, under the key it had', async () => {
    answer = (c, n) => (n === 2 ? { status: 503, body: { code: 'service_unavailable' } } : taken(c, n));
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'), csv('b.csv'));
    await send();
    await screen.findByText(own['answer.failed'].replace('{{name}}', 'b.csv'));
    expect(onSend).not.toHaveBeenCalled();
    expect(box()!.textContent).toContain('a.csv');
    await press(strings['action.tryAgain']);
    await waitFor(() => expect(onSend).toHaveBeenCalledExactlyOnceWith([{ id: id(1), name: 'a.csv' }, { id: id(3), name: 'b.csv' }]));
    expect(ups().map(nameOf)).toEqual(['a.csv', 'b.csv', 'b.csv']);
    expect(ups()[2]!.headers['idempotency-key']).toBe(ups()[1]!.headers['idempotency-key']);
  });

  it('leaves out a file that was taken out of the box before Send', async () => {
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'), csv('b.csv'));
    await act(async () => { fireEvent.click(within(box()!).getAllByRole('button', { name: /a\.csv/ }).at(-1)!); });
    await waitFor(() => expect(box()!.textContent).not.toContain('a.csv'));
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    expect(ups().map(nameOf)).toEqual(['b.csv']);
  });

  it('goes up under a new key when the Bot has let go of it since', async () => {
    answer = (c, n) => ({ status: 200, body: { file: { ...(taken(c, n).body as { file: object }).file, state: n === 1 ? 'expired' : 'staged' } } });
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'));
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledExactlyOnceWith([{ id: id(2), name: 'a.csv' }]));
    expect(ups()[0]!.headers['idempotency-key']).not.toBe(ups()[1]!.headers['idempotency-key']);
  });

  it('sends nothing any more once the page is left', async () => {
    let let1: () => void = () => undefined;
    const held = new Promise<void>((r) => { let1 = r; });
    onFetch(async (c) => {
      if (isUpload(c)) await held;
      return reply(c);
    });
    const { container, onSend, leave } = await draw();
    await give(container, csv('a.csv'), csv('b.csv'));
    await send();
    await leave();
    await act(async () => { let1(); await held; });
    expect(onSend).not.toHaveBeenCalled();
    expect(ups()).toHaveLength(1);
  });

  it('hands the files to one of the answers of the question, and says when there is none', async () => {
    const { container, ref } = await draw();
    await chooser();
    const go = vi.fn(() => true);
    expect(ref.current!.sendWith(go)).toBe(false);
    await give(container, csv('a.csv'));
    await act(async () => { expect(ref.current!.sendWith(go)).toBe(true); });
    await waitFor(() => expect(go).toHaveBeenCalledExactlyOnceWith([{ id: id(1), name: 'a.csv' }]));
  });

  /** Uploads wait until `free`. */
  it('says that nothing went when the answer was not taken, and Try again sends the words that stand there by then', async () => {
    const { container, onSend, ref } = await draw();
    const choice = vi.fn<(files: readonly AnswerFile[]) => boolean>(() => false);
    await give(container, csv('a.csv'));
    await act(async () => { ref.current!.sendWith(choice); });
    await screen.findByText(own['answer.notYet']);
    expect(box()!.textContent).toContain('a.csv');
    answer = () => ({ status: 503, body: { code: 'service_unavailable' } });
    await give(container, csv('b.csv'));
    await act(async () => { ref.current!.sendWith(choice); });
    await screen.findByText(own['answer.failed'].replace('{{name}}', 'b.csv'));
    answer = taken;
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Both of them' } });
    await press(strings['action.tryAgain']);
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    expect(onSend.mock.calls[0]![0].map((f) => f.name)).toEqual(['a.csv', 'b.csv']);
    expect(choice).toHaveBeenCalledOnce();
    expect(screen.queryByText(own['answer.notYet'])).toBeNull();
  });
  it.each([['alone', false], ['beside a good one', true]])('lets no answer of the question go past a file it could not add, %s', async (_name, isBeside) => {
    const { container, ref } = await draw();
    if (isBeside) await give(container, csv('a.csv'));
    await chooser();
    await act(async () => { fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File([new Uint8Array([0, 1, 2, 255])], 'tool.bin', { type: 'application/octet-stream' })] } }); });
    await waitFor(() => expect(container.textContent).toContain('tool.bin'));
    const choice = vi.fn<(files: readonly AnswerFile[]) => boolean>(() => true);
    let isKept = false;
    await act(async () => { isKept = ref.current!.sendWith(choice); });
    expect(isKept).toBe(true);
    expect(choice).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });
  it('stands in the way of no answer where this Bot takes no files, and says so with what lifts it', async () => {
    view = { status: 200, body: { ...wire, files: { ...files, accept_owner: false } } };
    const { ref } = await draw();
    // Once for the button that is off, and once to be read by everybody.
    await waitFor(() => expect(screen.getAllByText(strings['files.add.why.owner']).length).toBeGreaterThan(1));
    expect(screen.getByRole('button', { name: strings['files.add.cure.owner'] })).toBeEnabled();
    expect(ref.current!.sendWith(() => true)).toBe(false);
  });
  it('goes with what was pressed last, also on the way', async () => {
    const free = slow();
    const { container, ref } = await draw();
    await give(container, csv('a.csv'));
    const first = vi.fn(() => true);
    const last = vi.fn(() => true);
    await act(async () => { ref.current!.sendWith(first); });
    await act(async () => { expect(ref.current!.sendWith(last)).toBe(true); });
    await free();
    await waitFor(() => expect(last).toHaveBeenCalledExactlyOnceWith([{ id: id(1), name: 'a.csv' }]));
    expect(first).not.toHaveBeenCalled();
    expect(ups()).toHaveLength(1);
  });

  it('goes without a file that was taken out on the way, also when that one fails', async () => {
    answer = (c, n) => (n === 1 ? { status: 503, body: { code: 'service_unavailable' } } : taken(c, n));
    const free = slow();
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'), csv('b.csv'));
    await send();
    await act(async () => { fireEvent.click(within(box()!).getAllByRole('button', { name: /a\.csv/ }).at(-1)!); });
    await free();
    await waitFor(() => expect(onSend).toHaveBeenCalledExactlyOnceWith([{ id: id(2), name: 'b.csv' }]));
  });

  it('ends on the way when it is told to, and keeps the files', async () => {
    const free = slow();
    const { container, onSend, ref } = await draw();
    await give(container, csv('a.csv'));
    await send();
    await act(async () => { ref.current!.stop(); });
    await free();
    expect(onSend).not.toHaveBeenCalled();
    expect(box()!.textContent).toContain('a.csv');
    expect(screen.queryByText(own['answer.halted'])).toBeNull();
  });

  it('says so when it is back and its sending ended with the card', async () => {
    const free = slow();
    const { container, leave, back, onSend } = await draw({ place: 'card-halted' });
    await give(container, csv('a.csv'));
    await send();
    await leave();
    await free();
    await back();
    expect(await screen.findByText(own['answer.halted'])).toBeTruthy();
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
  });

  it('a page left while its files go up does not stay as it is, and one with nothing on its way does', async () => {
    const forget = vi.fn();
    kept = { location: null, owns: () => true, hidden: () => true, forget };
    const free = slow();
    const { container, leave, back, onSend } = await draw({ place: 'card-rest' });
    await give(container, csv('a.csv'));
    await leave();
    expect(forget).not.toHaveBeenCalled();
    await back();
    await send();
    await leave();
    expect(forget).toHaveBeenCalledOnce();
    await free();
    expect(onSend).not.toHaveBeenCalled();
    kept = null;
  });

  it('keeps no file once the question takes no answer any more', async () => {
    const { container, now } = await draw();
    await give(container, csv('a.csv'));
    expect(filesHeld()).toBe(true);
    await now({ stage: 'over' });
    expect(filesHeld()).toBe(false);
  });

  it('has the files again after an Undo, and sends them anew', async () => {
    const { container, onSend, now } = await draw();
    await give(container, csv('a.csv'));
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    await now({ stage: 'sent' });
    expect(box()).toBeNull();
    await now({ stage: 'open' });
    await waitFor(() => expect(box()?.textContent).toContain('a.csv'));
    await send();
    await waitFor(() => expect(onSend).toHaveBeenCalledTimes(2));
    expect(ups()).toHaveLength(2);
  });
});

describe('the files of an answer that comes back', () => {
  const answered = async (place: string) => {
    const r = await draw({ place });
    await give(r.container, csv('a.csv'));
    await send();
    await waitFor(() => expect(r.onSend).toHaveBeenCalledOnce());
    await r.now({ stage: 'sent', sent: { key: `${place}-1`, names: ['a.csv'] } });
    return r;
  };
  it('stand in the box also when it was off the screen meanwhile', async () => {
    const { leave, now, back } = await answered('card-away');
    await leave();
    act(() => settleSent((place) => place === 'another'));
    await now({ stage: 'open' });
    await back();
    await waitFor(() => expect(box()?.textContent).toContain('a.csv'));
  });
  it('are let go of once it can not come back, and the browser asks nobody to stay', async () => {
    const { leave } = await answered('card-gone');
    await leave();
    expect(filesHeld()).toBe(true);
    act(() => settleSent((place) => place === 'card-gone'));
    expect(filesHeld()).toBe(false);
  });
  it('are named after a reload, once, and Send waits until somebody has decided', async () => {
    const { container, now } = await draw({ place: 'card-reload', stage: 'sent', sent: { key: 'k-9', names: ['log.csv'] } });
    await now({ stage: 'open', sent: { key: 'k-9', names: ['log.csv'] } });
    await waitFor(() => expect(container.textContent).toContain('log.csv'));
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'Here' } });
    expect(screen.getByRole('button', { name: strings['say.send'] })).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('what it takes', () => {
  it('ends the upload of a file that is taken out, and goes on with the next at once', async () => {
    slow();
    const { container, onSend } = await draw();
    await give(container, csv('a.csv'), csv('b.csv'));
    await send();
    await waitFor(() => expect(ups()).toHaveLength(1));
    onFetch(reply);
    await act(async () => { fireEvent.click(within(box()!).getAllByRole('button', { name: /a\.csv/ }).at(-1)!); });
    // The first one is still held back by the network.
    await waitFor(() => expect(onSend).toHaveBeenCalledOnce());
    expect(onSend.mock.calls[0]![0].map((f) => f.name)).toEqual(['b.csv']);
  });
  it('sends up no further file once one stands there that is no photo', async () => {
    const free = slow();
    const { container, onSend } = await draw({ wants: 'photo' });
    await screen.findByRole('button', { name: own['answer.photo'] });
    const png = new File([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC'), (c) => c.charCodeAt(0))], 'p.png', { type: 'image/png' });
    await act(async () => { fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [png] } }); });
    await waitFor(() => expect(box()?.textContent).toContain('p.png'));
    await send();
    await waitFor(() => expect(ups()).toHaveLength(1));
    await act(async () => { fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [csv('n.csv')] } }); });
    await waitFor(() => expect(box()?.textContent).toContain('n.csv'));
    await free();
    await waitFor(() => expect(container.textContent).toContain(own['answer.onlyPhotos'].replace('{{name}}', 'n.csv')));
    expect(ups().map(nameOf)).toEqual(['p.png']);
    expect(onSend).not.toHaveBeenCalled();
  });
  it('no other file than a photo where a photo is asked for: it says so and Send waits', async () => {
    const { container, onSend } = await draw({ wants: 'photo' });
    await screen.findByRole('button', { name: own['answer.photo'] });
    expect([...container.querySelectorAll('input[type=file]')].some((x) => x.getAttribute('accept') === 'image/jpeg,image/png,image/gif')).toBe(true);
    await act(async () => { fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [csv('a.csv')] } }); });
    await screen.findAllByText(own['answer.onlyPhotos'].replace('{{name}}', 'a.csv'));
    expect(screen.queryByRole('button', { name: strings['say.send'] })?.getAttribute('aria-disabled') ?? 'true').toBe('true');
    expect(onSend).not.toHaveBeenCalled();
    expect(ups()).toHaveLength(0);
  });

  it('words alone while the Bot can not be read, and says so', async () => {
    view = { status: 404, body: { code: 'bot_not_found' } };
    const { onSend } = await draw();
    await screen.findByText(own['answer.away']);
    fireEvent.change(screen.getByRole('textbox', { name: 'Your answer' }), { target: { value: 'In words' } });
    await send();
    expect(onSend).toHaveBeenCalledExactlyOnceWith([]);
  });
});
