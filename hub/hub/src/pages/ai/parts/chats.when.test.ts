// A chat's age is counted once: the menu's short form and the page's words name the same number for the same moment. The day groups
// count days of the calendar, and the words under a group never contradict its name.
import { describe, expect, it } from 'vitest';
import { ageOf } from '../menu/list.logic';
import { chatRows, sessionOf, whenLabel, type ChatRow, type Session } from './chats.logic';

const HOUR = 3_600_000;
const iso = (t: number) => new Date(t).toISOString();
const sess = (id: string, at: number) => sessionOf({ id, realm: 'global', cwd: '/home/ada', first_message: `do ${id}`, started_at: iso(at), last_request_at: iso(at) }) as Session;
const rowsAt = (now: number, ats: number[]): ChatRow[] =>
  chatRows({ sessions: ats.map((at, i) => sess(`s${i}`, at)), gates: [], bots: [], delegates: new Map(), states: new Map(), now });

describe('a chat\'s age', () => {
  it('48 minutes are 48 in the menu and on the page', () => {
    const now = new Date(2026, 10, 12, 14, 0).getTime(), at = now - 48 * 60_000;
    expect(ageOf(at, now)).toBe('48m');
    expect(rowsAt(now, [at])[0]!.when).toBe('48 minutes ago');
  });

  it('for every hour of the day and every age up to 8 days: the menu\'s number, and nothing its group contradicts', () => {
    for (let h = 0; h < 24; h++) {
      const now = new Date(2026, 10, 12, h, 17).getTime();
      const ats = Array.from({ length: 8 * 24 }, (_, k) => now - k * HOUR - 7 * 60_000);
      for (const r of rowsAt(now, ats)) {
        const about = JSON.stringify({ at: r.at, h, group: r.group, when: r.when });
        expect(Number.parseInt(r.when ?? '', 10), about).toBe(Number.parseInt(ageOf(r.at, now)!, 10));
        if (r.group === 'today') expect(r.when, about).toMatch(/(minutes?|hours?) ago$/);
        if (r.group === 'yesterday') expect(r.when, about).toMatch(/((minutes?|hours?) ago|^1 day ago)$/);
        if (r.group === 'week') expect(r.when, about).toMatch(/^[1-6] days? ago$/);
      }
    }
  });

  it('a clock a little ahead reads as now, no time gives no words', () => {
    const now = Date.UTC(2026, 10, 12);
    expect(whenLabel(now + 90_000, now)).toBe('now');
    expect(ageOf(now + 90_000, now)).toBe('now');
    expect(whenLabel(null, now)).toBe('');
    expect(ageOf(null, now)).toBeNull();
  });
});
