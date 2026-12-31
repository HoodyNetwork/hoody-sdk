// Vitest: useKeptWords over a reload of the tab (what stands in its storage and a new mount), another page and back, a window that is let
// go of, a sending, another account and a sign-out.
// drawn: the rule lies in mounting, leaving and drawing anew, which only a drawn hook has
import { boot, microFlush, UID } from '@core/test/env';
import { words } from '@core';
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bump } from '../core/ctx';
import { mentionsKept } from './mention/mention.kept';
import { useKeptWords, type KeptWordsOptions } from './keptWords';

beforeEach(() => { sessionStorage.clear(); boot(); });
afterEach(cleanup);

interface Asked { place: string | null; o?: KeptWordsOptions | undefined }
const open = (place: string | null, o?: KeptWordsOptions) => renderHook((p: Asked) => useKeptWords(p.place, p.o), { initialProps: { place, o } as Asked });
type Box = ReturnType<typeof open>;
const type = (box: Box, text: string) => act(() => box.result.current[1](text));
/** A reload runs no clean-up: what stood in the storage before it stands there after it. */
function reload(box: Box): void {
  const rows = Object.entries({ ...sessionStorage });
  box.unmount();
  sessionStorage.clear();
  for (const [k, v] of rows) sessionStorage.setItem(k, String(v));
}

describe('the words of a box', () => {
  it('stand there after a reload and after another page, and nowhere else', () => {
    const box = open('a');
    type(box, 'Check the log');
    reload(box);
    const after = open('a');
    expect(after.result.current[0]).toBe('Check the log');
    after.unmount();
    expect(open('a').result.current[0]).toBe('Check the log');
    expect(open('b').result.current[0]).toBe('');
  });

  it('are gone once the box is empty again', () => {
    const box = open('a');
    type(box, 'one');
    type(box, '');
    reload(box);
    expect(open('a').result.current[0]).toBe('');
    expect(sessionStorage).toHaveLength(0);
  });

  it('of a form stay over a reload, and go when it is let go of', () => {
    const box = open('a', { form: true });
    type(box, 'Make a site');
    reload(box);
    const after = open('a', { form: true });
    expect(after.result.current[0]).toBe('Make a site');
    after.unmount();
    expect(open('a', { form: true }).result.current[0]).toBe('');
  });

  it('on their way are not offered a second time, and are kept again when they were not sent', () => {
    const box = open('a', { form: true });
    type(box, 'Make a site');
    box.rerender({ place: 'a', o: { form: true, sending: true } });
    expect(words.wordsKept(UID, 'a')).toBeNull();
    expect(box.result.current[0]).toBe('Make a site');
    box.rerender({ place: 'a', o: { form: true, sending: false } });
    expect(words.wordsKept(UID, 'a')?.words).toBe('Make a site');
  });

  it('of a window that stays mounted while closed are not written once it is closed, and the ones of a reload wait for its opening', () => {
    const box = open('a', { form: false });
    box.rerender({ place: 'a', o: { form: true } });
    type(box, 'Make a site');
    box.rerender({ place: 'a', o: { form: true, sending: true } });
    // Closed in one go with the sending done, and the sending's own state a moment after it.
    box.rerender({ place: 'a', o: { form: false, sending: true } });
    box.rerender({ place: 'a', o: { form: false, sending: false } });
    type(box, 'late');
    expect(words.wordsKept(UID, 'a')).toBeNull();
    box.rerender({ place: 'a', o: { form: true } });
    type(box, 'Another one');
    reload(box);
    const after = open('a', { form: false });
    expect(after.result.current[0]).toBe('Another one');
    expect(words.wordsKept(UID, 'a')?.words).toBe('Another one');
  });

  it('what the box began with is not kept, and words from elsewhere come before the ones of a reload', () => {
    const box = open('a', { start: 'Hello' });
    expect(box.result.current[0]).toBe('Hello');
    expect(sessionStorage).toHaveLength(0);
    type(box, 'Hello there');
    reload(box);
    expect(open('a', { start: 'Hello' }).result.current[0]).toBe('Hello there');
    expect(open('a', { start: 'From the page', fresh: true }).result.current[0]).toBe('From the page');
  });

  it('are each place’s own when the box goes from one to the other, and a setter of before writes nothing', () => {
    const box = open('a');
    type(box, 'for a');
    const old = box.result.current[1];
    box.rerender({ place: 'b' });
    expect(box.result.current[0]).toBe('');
    act(() => old('late'));
    expect(box.result.current[0]).toBe('');
    type(box, 'for b');
    box.rerender({ place: 'a' });
    expect(box.result.current[0]).toBe('for a');
  });

  it('go at a sign-out', () => {
    type(open('a'), 'mine');
    act(() => { bump('logout'); });
    expect(sessionStorage).toHaveLength(0);
  });

  it('without a place nothing is kept', () => {
    const box = open(null);
    type(box, 'x');
    expect(box.result.current[0]).toBe('x');
    expect(sessionStorage).toHaveLength(0);
  });

  it('bring back what "@" names, and the box shows only the words', async () => {
    mentionsKept.signIn(UID);
    mentionsKept.add('box|1', [['@notes.txt', { kind: 'file', computer: { id: '4b0217af7c00d449b52d06c9', name: 'atlas' }, path: '/home/user/notes.txt', name: 'notes.txt' }]]);
    const box = open('a', { mentions: 'box|1' });
    type(box, 'Read @notes.txt');
    expect(words.wordsKept(UID, 'a')?.words).toContain('/home/user/notes.txt');
    reload(box);
    mentionsKept.signIn('nobody');
    const after = open('a', { mentions: 'box|1' });
    expect(after.result.current[0].trim()).toBe('Read @notes.txt');
    await act(async () => { await microFlush(); });
    expect(mentionsKept.leaving('box|1', 'Read @notes.txt')).toContain('/home/user/notes.txt');
  });
});
