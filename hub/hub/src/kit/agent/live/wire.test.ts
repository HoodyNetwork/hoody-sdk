// What leaves the browser for the decision model: the exact list of fields, and that a title carries no key, address, path or command.
import { describe, expect, it } from 'vitest';
import { activityIds, askable, type Family } from './activities';
import { labelsOf, NONE_LABEL, questionOf, readingOf, SENT_FIELDS, sentTitle, sentTool, stateOf, TIME_LEVELS, TITLE_MAX, type Known } from './wire';

const known = (o: Partial<Known> = {}): Known => ({
  title: 'Build the landing page', doing: 'tool', tools: new Map([['read_file', 3], ['bash', 1]]), families: ['read', 'run'], files: ['.tsx', '.css'],
  ranMs: 4 * 60_000 + 10_000, stepMs: 12_400, steps: { done: 2, total: 5 }, ...o,
});
/** Every path in a value; a list's entries share one path. */
const pathsOf = (v: unknown, at = ''): string[] =>
  Array.isArray(v) ? (v.length === 0 ? [`${at}[]`] : v.flatMap((x) => pathsOf(x, `${at}[]`)))
    : v !== null && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => pathsOf(x, at ? `${at}.${k}` : k)) : [at];

describe('what is sent', () => {
  it('exactly these fields', () => {
    expect([...SENT_FIELDS]).toEqual(['title', 'doing', 'tools[].name', 'tools[].times', 'files[]', 'minutes_running', 'seconds_in_step', 'steps.done', 'steps.total']);
    expect([...new Set(pathsOf(stateOf(known())))].sort()).toEqual([...SENT_FIELDS].sort());
    expect(stateOf(known())).toEqual({
      title: 'Build the landing page', doing: 'tool', tools: [{ name: 'read_file', times: 3 }, { name: 'bash', times: 1 }], files: ['.tsx', '.css'],
      minutes_running: 4, seconds_in_step: 12, steps: { done: 2, total: 5 },
    });
  });
  it('nothing else the host may have put in the facts', () => {
    const extra = { ...known(), message: 'SECRET-TEXT', command: 'SECRET-TEXT', path: 'SECRET-TEXT', bot: 'SECRET-TEXT', session: 'SECRET-TEXT' } as Known;
    const body = questionOf(extra, true);
    expect(JSON.stringify(body)).not.toContain('SECRET-TEXT');
    expect(Object.keys(body).sort()).toEqual(['questions', 'state']);
    expect(Object.keys(body.questions).sort()).toEqual(['activity', 'time']);
    expect(Object.keys(questionOf(known(), false).questions)).toEqual(['activity']);
  });
  it('the words of the questions are fixed: no fact is written into them', () => {
    expect(questionOf(known({ title: 'AAA' }), true).questions).toEqual(questionOf(known({ title: 'BBB' }), true).questions);
  });
});

describe('a title', () => {
  it('goes as it is when it is plain words', () => {
    for (const t of ['Build the landing page', 'Fix the login bug', 'Übersetze den Text für Ada', '修复登录问题', 'Compare 3 hotels in Rome', 'Plan week 12']) expect(sentTitle(t)).toBe(t);
  });
  it('loses addresses, paths, names of files, mail addresses, numbers and ids', () => {
    expect(sentTitle('Read https://example.com/a?token=1 and sum it up')).toBe('Read and sum it up');
    expect(sentTitle('Open example.com:8443 now')).toBe('Open now');
    expect(sentTitle('Fix src/app/login.tsx today')).toBe('Fix .tsx today');
    expect(sentTitle('Fix /etc/nginx/nginx.conf')).toBe('Fix');
    expect(sentTitle('Fix C:\\Users\\ada\\report.docx')).toBe('Fix .docx');
    expect(sentTitle('Clean ~/projects/atlas')).toBe('Clean');
    expect(sentTitle('Write to ada@example.com about it')).toBe('Write to about it');
    expect(sentTitle('Ping 192.168.1.20 every day')).toBe('Ping every day');
    expect(sentTitle('Call +49 170 1234567 for Ada')).toBe('Call for Ada');
    expect(sentTitle('Look at order 550e8400-e29b-41d4-a716-446655440000 again')).toBe('Look at order again');
    expect(sentTitle('Run `rm old` first')).toBe('Run first');
  });
  it('goes whole when it reads as a command', () => {
    for (const t of ['npm run build', 'git push origin main', '$ ls', 'curl example.com', 'python3 train.py', 'make test && make install', 'cat a | grep b', 'deploy --force now', 'FOO=$(whoami) x']) expect(sentTitle(t), t).toBe('');
  });
  it('loses keys', () => {
    const key = `sk-${'aB3dE5fG7hJ9kL1m'.repeat(3)}`;
    const out = sentTitle(`Use ${key} for the page`);
    expect(out).toBe('Use for the page');
    // An id goes whole, never in pieces.
    for (const id of ['abcDEF123456789xyz', 'ab123456c', 'a1b2c3d4e5f6', '9a1be4c07d2f4c11']) expect(sentTitle(`Use token ${id} please`), id).toBe('Use token please');
  });
  it('is one short line', () => {
    expect(sentTitle('One\ntwo\t three')).toBe('One two three');
    expect([...sentTitle('word '.repeat(100))].length).toBeLessThanOrEqual(TITLE_MAX);
  });
});

describe('a tool name', () => {
  it('goes when it is a plain name, else "other"', () => {
    expect(sentTool('read_file')).toBe('read_file');
    expect(sentTool('mcp.browser-open')).toBe('mcp.browser-open');
    for (const n of ['', 'read file', 'a/b', 'x'.repeat(65), 'https://example.com', 'tool_12345678', '../x']) expect(sentTool(n), n).toBe('other');
  });
  it('the last eight, those without a plain name counted together', () => {
    const tools = new Map(Array.from({ length: 12 }, (_, i): [string, number] => [`t${'abcdefghijkl'[i]}`, 1]));
    expect(stateOf(known({ tools })).tools).toHaveLength(8);
    expect(stateOf(known({ tools: new Map([['a b', 1], ['c d', 2]]) })).tools).toEqual([{ name: 'other', times: 3 }]);
  });
});

describe('the labels', () => {
  const sets: Family[][] = [['read'], ['write'], ['run'], ['web'], ['browser'], ['image'], ['read', 'write', 'run'], ['other']];
  it('only activities that can be true after the tools seen, and "none of these"; within the agent\'s limit of 255', () => {
    for (const f of sets) {
      const c = questionOf(known({ families: f }), false).questions.activity!.criteria as Record<string, null>;
      const ids = Object.keys(c);
      expect(ids.at(-1)).toBe(NONE_LABEL);
      expect(ids.length).toBeGreaterThan(1);
      expect(ids.length).toBeLessThanOrEqual(255);
      expect(ids.slice(0, -1)).toEqual(activityIds().filter((id) => askable(id, f)));
    }
    expect(labelsOf(['read'])).not.toContain('publishing');
    expect(labelsOf(['read'])).not.toContain('writing_code');
    // "Waiting for you" is the host's to say, never the model's.
    expect(labelsOf(['read', 'write', 'run', 'web', 'browser', 'screen', 'image', 'ask'])).not.toContain('waiting_you');
  });
});

describe('the answer', () => {
  const answer = (choice: string, confidence: number, time?: number[]): unknown => ({
    answers: {
      activity: { type: 'choice', choice, confidence, probabilities: { [choice]: 1 } },
      ...(time ? { time: { type: 'score', score: time.indexOf(Math.max(...time)), confidence: Math.max(...time), probabilities: Object.fromEntries(time.map((p, i) => [String(i), p])) } } : {}),
    },
  });
  const k = known({ families: ['write'] });
  it('names an activity, or none', () => {
    expect(readingOf(answer('writing_code', 0.9), k, false)).toEqual({ activity: 'writing_code', time: null });
    expect(readingOf(answer(NONE_LABEL, 0.9), k, false)).toEqual({ activity: null, time: null });
    expect(readingOf(answer('writing_code', 0.3), k, false)).toEqual({ activity: null, time: null });
    expect(readingOf(answer('writing_code', 0.9, [0, 0.8, 0.2, 0, 0]), k, true)).toEqual({ activity: 'writing_code', time: [0, 0.8, 0.2, 0, 0] });
  });
  it('is no answer when it names a label that was not offered, or leaves a question out', () => {
    expect(readingOf(answer('publishing_a_book', 0.9), k, false)).toBeNull();
    expect(readingOf(answer('searching_web', 0.9), k, false)).toBeNull();
    expect(readingOf(answer('writing_code', 0.9), k, true)).toBeNull();
    for (const raw of [null, {}, 'x', { answers: {} }, { answers: { activity: { choice: 'writing_code' } } }]) expect(readingOf(raw, k, false)).toBeNull();
  });
  it('the time levels stand without a gap', () => {
    TIME_LEVELS.forEach((l, i) => { if (i > 0) expect(l.lo).toBe(TIME_LEVELS[i - 1]!.hi); });
    expect(TIME_LEVELS.map((l) => l.hi)).toEqual([2, 5, 15, 60, Infinity]);
  });
});
