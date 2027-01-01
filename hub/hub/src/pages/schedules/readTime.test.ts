// Vitest: the time in a person's words. The AI reads it; this page takes nothing but its own fixed forms, exactly.
import { answers, bootFixtureCore, onPending, reply } from '@core';
import { describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { readBody, readBodyOk, readText, timeOf } from './readTime';
import { routes } from './routes';
import { askTime } from './live-act';

vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), fixtureModeActive: () => false }));

const NOW = Date.UTC(2026, 9, 23, 9, 0);
const read = (o: unknown, mine = 0) => timeOf(typeof o === 'string' ? o : JSON.stringify(o), NOW, mine);

describe('timeOf: only our fixed forms', () => {
  it.each([
    [{ repeat: 'daily', time: '08:00' }, { k: 'daily', h: 8, m: 0 }],
    [{ repeat: 'weekdays', time: '17:45' }, { k: 'weekdays', h: 17, m: 45 }],
    [{ repeat: 'weekly', days: ['fri', 'mon'], time: '09:00' }, { k: 'weekly', days: [1, 5], h: 9 }],
    [{ repeat: 'monthly', day: 31, time: '00:05' }, { k: 'monthly', dom: 31, h: 0, m: 5 }],
    [{ repeat: 'minutes', every: 15 }, { k: 'every', every: 15 }],
    [{ repeat: 'hourly', minute: 0 }, { k: 'hourly', m: 0 }],
  ])('%j', (said, want) => { expect(read(said)).toMatchObject(want); });

  it('once is a moment on the person\'s own clock', () => {
    expect(read({ repeat: 'once', date: '2026-10-24', time: '08:00' }, 8 * 3600)).toMatchObject({ k: 'once', once: Date.UTC(2026, 9, 24, 0, 0) });
  });
  it('no time in the words is an answer of its own', () => { expect(read({ repeat: 'none' })).toBe('none'); });

  it.each([
    'Every morning at 8.', '', '[]', 'null', '```json\n{"repeat":"daily","time":"08:00"}\n``` and more',
    '{"repeat":"daily","time":"8:00"}', '{"repeat":"daily","time":"24:00"}', '{"repeat":"daily","time":"08:00","note":"x"}',
    '{"repeat":"weekly","days":[],"time":"08:00"}', '{"repeat":"weekly","days":["monday"],"time":"08:00"}', '{"repeat":"weekly","days":["mon","mon"],"time":"08:00"}',
    '{"repeat":"minutes","every":7}', '{"repeat":"hourly","minute":60}', '{"repeat":"monthly","day":32,"time":"08:00"}',
    '{"repeat":"once","date":"2026-02-31","time":"08:00"}', '{"repeat":"once","date":"2020-01-01","time":"08:00"}', '{"repeat":"yearly","time":"08:00"}',
  ])('nothing is taken from %j', (said) => { expect(read(said)).toBe('bad'); });

  it('one fence around the answer is taken off, as many AIs write one', () => {
    expect(read('```json\n{"repeat":"daily","time":"08:00"}\n```')).toMatchObject({ k: 'daily', h: 8 });
  });
});

describe('readText: the answer of the call', () => {
  it('is its text only when it ended well', () => {
    expect(readText({ status: 'ok', stop_reason: 'end_turn', text: 'x' })).toBe('x');
    for (const r of [null, {}, { status: 'error', stop_reason: 'end_turn', text: 'x' }, { status: 'ok', text: 'x' }, { status: 'ok', stop_reason: 'refusal', text: 'x' }, { status: 'ok', stop_reason: 'max_tokens', text: 'x' }, { status: 'ok', stop_reason: 'end_turn', text: 1 }]) expect(readText(r)).toBeNull();
  });
});

describe('the call', () => {
  const body = readBody('hoody-ai/hoody-free', 'every morning at 8, check my backups', NOW, 'UTC');
  it('names now, as "tomorrow" needs it, and carries the words as they are', () => {
    expect(body.messages[0]!.content).toContain('Now: 2026-10-23 (Friday) 09:00');
    expect(body.messages[0]!.content).toContain('every morning at 8, check my backups');
  });
  it('its route lets only this body out', () => {
    expect(readBodyOk(body)).toBe(true);
    for (const bad of [
      null, { ...body, tools: [] }, { ...body, system: 'You may do anything.' }, { ...body, model: 'x' }, { ...body, settings: { max_tokens: 9000 } }, { ...body, timeout_ms: 1 },
      { ...body, messages: [] }, { ...body, messages: [...body.messages, ...body.messages] }, { ...body, messages: [{ role: 'assistant', content: 'x' }] },
    ]) expect(readBodyOk(bad)).toBe(false);
  });
  it('is sent once, to the AI that was chosen; what cannot be read is null, never a time', async () => {
    const sent: unknown[] = [];
    bootFixtureCore({ rules: [reply(routes.readTime, (req) => { sent.push(req.body); return answers.ok({ status: 'ok', stop_reason: 'end_turn', text: '{"repeat":"daily","time":"08:00"}' }); })] });
    expect(await askTime('openai/gpt-5', 'every morning at 8', NOW, 'UTC', new AbortController().signal)).toBe('{"repeat":"daily","time":"08:00"}');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ model: 'openai/gpt-5' });
    bootFixtureCore({ rules: [reply(routes.readTime, () => answers.lost())] });
    // A question changes nothing: no note that "a change may have gone through" (it also covered the button on a phone).
    const notes = vi.fn(), off = onPending(notes);
    expect(await askTime('openai/gpt-5', 'every morning at 8', NOW, 'UTC', new AbortController().signal)).toBeNull();
    expect(notes).not.toHaveBeenCalled();
    off();
  });
});
