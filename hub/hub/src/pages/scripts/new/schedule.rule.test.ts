// Vitest: the New script wizard has one schedule rule. What Where accepts (spaces as typed) is, normalised,
// what the build prompt and the header write accept, and the other way round; named fields get the same answer everywhere.
import { describe, expect, it } from 'vitest';
import { normSchedule, withSchedule } from '../logic';
import { buildPrompt } from './prompt';
import { cronOk } from './StepWhere.pure';

const CODE = 'export default () => new Response("ok");';
const later = (typed: string): { prompt: boolean; header: boolean } => {
  const s = normSchedule(typed);
  return { prompt: buildPrompt('d', { address: '/notes', schedule: s, exec: 1 }).ok, header: 'text' in withSchedule(CODE, s) };
};

describe('one schedule rule across the wizard', () => {
  it('a padded, multi-space expression proceeds in its normalised form', () => {
    expect(cronOk(' 0  8 * * * ')).toBe(true);
    expect(normSchedule(' 0  8 * * * ')).toBe('0 8 * * *');
    expect(later(' 0  8 * * * ')).toEqual({ prompt: true, header: true });
  });

  it('Where and the later steps agree, named fields included', () => {
    for (const typed of ['0 8 * * *', '\t0 8 * *  1', '0 8 * * MON', '0 8 1 JAN *', '0 8 * *', 'a 8 * * *', '0 8 * * * *', '0 8 * * MON\n// @token x']) {
      const ok = cronOk(typed);
      expect({ typed, ...later(typed) }).toEqual({ typed, prompt: ok, header: ok });
    }
  });
});
