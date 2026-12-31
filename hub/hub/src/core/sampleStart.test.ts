// Vitest: how the sample Hub starts. Without a request it is the same on every day; the page's own block can ask for today and for one joined world.
import { sampleNow, sampleStartOf } from './sampleStart';
import { WORLD_NOW } from './world';

describe('the start of the sample Hub', () => {
  it('keeps one fixed date when the page asks for nothing', () => {
    const start = sampleStartOf(undefined);
    expect(start).toEqual({ today: false, joined: false });
    expect(sampleNow(start, Date.parse('2027-03-01T10:00:00Z'))).toBe(Date.parse('2026-10-23T09:00:00Z'));
    expect(WORLD_NOW).toBe(Date.parse('2026-10-23T09:00:00Z'));
  });

  it('is of today, in steps of ten minutes, when the page asks for it', () => {
    const start = sampleStartOf('{"today":true,"joined":true}');
    expect(start).toEqual({ today: true, joined: true });
    expect(sampleNow(start, Date.parse('2027-03-01T10:07:31Z'))).toBe(Date.parse('2027-03-01T10:00:00Z'));
  });

  it.each(['', 'not json', 'null', '[]', '{"today":1}'])('counts %j as no request', (text) => {
    expect(sampleStartOf(text)).toEqual({ today: false, joined: false });
  });
});
