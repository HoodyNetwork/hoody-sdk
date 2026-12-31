// What a computer's own program reported, read into rows of the Inbox: only usable notices, never the platform's own words.
import { expect, it } from 'vitest';
import { dismissProves, reportedOf, rowOf } from './computerNotices';
import { eventOf } from './events';
import { foldTitle } from './feed';

const raw = (over: Record<string, unknown> = {}) => ({ id: 4, display_id: ':1', appname: 'my-cli', summary: 'Build finished', body: '<b>2.2.0</b> is ready', timestamp: 1_767_000_000_000, urgency: 'NORMAL', ...over });
const answer = (...notifications: unknown[]) => ({ success: true, data: { notifications } });
const atlas = { id: 'c0a7150000000000000000a1', name: 'atlas' };

it('reads the notices and leaves out what has no number or no screen', () => {
  expect(reportedOf(answer(raw(), raw({ id: 'x' }), raw({ display_id: null }), null))).toEqual([
    { id: 4, display: '1', app: 'my-cli', title: 'Build finished', text: '2.2.0 is ready', at: 1_767_000_000_000, urgent: false },
  ]);
  for (const bad of [null, 'x', {}, { data: { notifications: {} } }]) expect(reportedOf(bad)).toEqual([]);
});

it('a time no calendar holds is no time', () => {
  const [r] = reportedOf(answer(raw({ timestamp: 1e300 })));
  expect(r && rowOf(atlas, r).at).toBeNull();
});

it('a program that writes the platform\'s own title does not speak for the platform', () => {
  const [r] = reportedOf(answer(raw({ summary: 'Computer failed', urgency: 'CRITICAL' })));
  const row = rowOf(atlas, r!);
  expect(eventOf(row)).toMatchObject({ kind: 'computers', level: 'quiet', security: false });
  expect(eventOf({ ...row, from: undefined }).level).toBe('needs');
});

it('notices alike fold per computer', () => {
  const [r] = reportedOf(answer(raw()));
  expect(foldTitle(rowOf(atlas, r!))).not.toBe(foldTitle(rowOf({ id: 'c0a7150000000000000000b2', name: 'borealis' }, r!)));
});

it('a dismissal is proved by a fresh list of that screen alone', () => {
  const list = reportedOf(answer(raw(), raw({ id: 5, display_id: '2' })));
  expect(dismissProves({ display: '1', ids: [4] }, [[list]])).toBe('not_applied');
  expect(dismissProves({ display: '1', ids: [5] }, [[list]])).toBe('applied');
  expect(dismissProves({ display: '1', ids: [4] }, [[]])).toBeUndefined();
});
