// Vitest: a door of the open note (Comments, Versions, Share). Notes is asked for a sign of life first; it opens then, and a Notes that
// does not answer is told, never passed over in silence.
import { act, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useNoteHead } from './noteHead';

const AT = 'https://notes.test';
const NOTE = 'a1b2c3d4e5f6a7b8c9d0e1f1';
const silent = vi.fn();
let sent: Record<string, unknown>[] = [];

function Page() {
  const frame = useRef<HTMLIFrameElement>(null);
  const { head, open } = useNoteHead(frame, `${AT}/notebook/u/${NOTE}`, false, silent);
  return <><iframe ref={frame} title="note" />{head?.doors.map((d) => <button key={d} onClick={() => open(d)}>{d}</button>)}</>;
}
// happy-dom gives a frame that loads nothing no window; a browser's frame always has one.
const noteWindow = { postMessage: (m: Record<string, unknown>) => { sent.push(m); } } as unknown as Window;
const says = (doors: string[]) => act(() => {
  const source = noteWindow;
  window.dispatchEvent(new MessageEvent('message', { source, origin: AT, data: { type: 'hoody.notes.head', v: 1, can: ['show'], nodeId: NOTE, kind: 'page', doors, comments: 0 } }));
});
const press = (door: string) => act(() => screen.getByRole('button', { name: door }).click());

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];
  silent.mockReset();
  vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue(noteWindow as never);
  render(<Page />);
  sent = [];
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('opens the door once Notes has answered', () => {
  says(['comments', 'versions']);
  press('versions');
  expect(sent).toEqual([{ v: 1, type: 'hoody.notes.show', nodeId: NOTE }]);
  says(['comments', 'versions']);
  expect(sent.at(-1)).toEqual({ v: 1, type: 'hoody.notes.open', nodeId: NOTE, door: 'versions' });
  act(() => { vi.advanceTimersByTime(10_000); });
  expect(silent).not.toHaveBeenCalled();
});

it('says so when Notes does not answer', () => {
  says(['comments']);
  press('comments');
  act(() => { vi.advanceTimersByTime(3_000); });
  expect(silent).not.toHaveBeenCalled();
  act(() => { vi.advanceTimersByTime(2_000); });
  expect(silent).toHaveBeenCalledTimes(1);
  // An answer that comes too late opens nothing behind the person's back.
  says(['comments']);
  expect(sent.filter((m) => m.type === 'hoody.notes.open')).toEqual([]);
});

it('keeps the way back of a note reached by a link: the door goes out alone', () => {
  says(['back', 'comments']);
  press('comments');
  expect(sent).toEqual([{ v: 1, type: 'hoody.notes.open', nodeId: NOTE, door: 'comments' }]);
});
