// The living phrase in the conversation's line: only for the one task the line names, the plain words where no phrase fits, and no
// question for a line that names none. The phrase itself and the time left are tested beside their source (kit/agent/live).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@app/testing';
import type { Delegate } from './data';
import type { BotLiveFacts } from './liveInput';
import type { LineSaid } from './parts/ActivityTab';
import { useLiveLine } from './parts/liveLine';

const W = vi.hoisted(() => ({ asked: [] as unknown[], answer: null as unknown }));
vi.mock('./liveInput', () => ({ useBotLiveStatus: (f: unknown) => { W.asked.push(f); return W.answer; } }));

const task = (sessionId: string): Delegate => ({ sessionId, title: 'Rework the site', state: 'working', computerId: 'c-atlas', model: 'm', waitingOn: null, startedAt: '2026-10-23T08:55:00Z' }) as unknown as Delegate;
const one = task('s1');
const PLAIN: LineSaid = { words: 'Working on: Rework the site', name: 'Rework the site', meta: null, more: '', since: 1, task: one };
const answer = (of: Delegate, phrase: string | null, left: string | null) => ({ task: of, live: { phrase, detail: of.title, eta: { running: '7 min', left, why: left && 'From your last 6 tasks like this.' } } });

function Line({ said }: { said: LineSaid | null }) {
  const r = useLiveLine(said, { bot: 'u1', tasks: [one], log: undefined, seen: true });
  return <p><b data-testid="words">{r.said?.words}</b><i data-testid="left">{r.left}</i></p>;
}
const words = () => screen.getByTestId('words').textContent;
const left = () => screen.getByTestId('left').textContent;
const draw = (said: LineSaid | null) => { cleanup(); render(<Line said={said} />); };

describe('the living phrase in the line', () => {
  beforeEach(() => { W.asked = []; W.answer = null; });

  it('takes the place of the plain words and keeps the task\'s name', () => {
    W.answer = answer(one, 'Reading the code', 'about 5 min left');
    draw(PLAIN);
    expect(words()).toBe('Reading the code: Rework the site');
    expect(left()).toBe('about 5 min left');
  });

  it('keeps the plain words where no phrase fits, and says no time that is not known', () => {
    W.answer = answer(one, null, null);
    draw(PLAIN);
    expect(words()).toBe('Working on: Rework the site');
    expect(left()).toBe('');
  });

  it('leaves the plain words beside a request that waits on the person', () => {
    W.answer = answer(one, 'Waiting for a command to finish', null);
    draw({ ...PLAIN, more: '1 task needs approval' });
    expect(words()).toBe('Working on: Rework the site');
  });

  it('is never said of another task than the one the line names', () => {
    W.answer = answer(task('s2'), 'Reading the code', 'about 5 min left');
    draw(PLAIN);
    expect(words()).toBe('Working on: Rework the site');
    expect(left()).toBe('');
  });

  it('asks nothing for a line that names no task', () => {
    W.answer = answer(one, 'Reading the code', 'about 5 min left');
    draw({ ...PLAIN, words: 'Writing…', name: null, task: undefined } as LineSaid);
    expect(words()).toBe('Writing…');
    expect(left()).toBe('');
    expect((W.asked as BotLiveFacts[]).every((f) => f.tasks === undefined)).toBe(true);
  });
});
