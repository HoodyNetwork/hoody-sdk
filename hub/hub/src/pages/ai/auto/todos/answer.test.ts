// The answer to a to-do's question leaves the browser, on the real core over a fake fetch: one POST with its words to that to-do.
import { boot, calls, onFetch, settle } from '@core/test/env';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnswerStore } from './answer';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
beforeEach(() => { boot({ realm: R1 }); });

describe('a to-do\'s answer', () => {
  it('is sent once, with the words, and then the field is empty', async () => {
    onFetch(() => ({ status: 200, body: { status: 'ok' } }));
    const done = vi.fn();
    const store = createAnswerStore({ id: 'todo_a', realm: R1, done });
    store.write('  Use the staging key  ');
    await store.send();
    await settle();
    const sent = calls.filter((c) => c.method === 'POST');
    expect(sent.map((c) => new URL(c.url).pathname.split('/todos/')[1])).toEqual(['todo_a/messages']);
    expect(sent[0]!.body).toEqual({ text: 'Use the staging key' });
    expect(store.view()).toEqual({ text: '', phase: 'sent', refusal: null });
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('that was not sent is found again after a reload, under its own question only', async () => {
    const again = (question: string) => createAnswerStore({ id: 'todo_c', realm: R1, question, done: vi.fn() });
    const store = again('Which key?');
    store.write('The staging key');
    expect(again('Which key?').view()).toMatchObject({ text: 'The staging key', phase: 'idle' });
    expect(again('Which port?').view().text).toBe('');
    onFetch(() => ({ status: 200, body: { status: 'ok' } }));
    await store.send();
    expect(again('Which key?').view()).toMatchObject({ text: '', phase: 'idle' });
  });

  it('that was on its way at the reload is said to be uncertain', () => {
    onFetch(() => ({ status: 200, body: { status: 'ok' }, delayMs: 5000 }));
    const again = () => createAnswerStore({ id: 'todo_d', realm: R1, question: 'Which key?', done: vi.fn() });
    const store = again();
    store.write('The staging key');
    void store.send();
    expect(again().view()).toMatchObject({ text: 'The staging key', phase: 'unsure' });
  });
});
