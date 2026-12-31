// Vitest: two places an address goes to. A press on a kind of failure searches for its path, never the host with the computer's ids;
// Explain on a program's output reads the lines without the values behind "?" and "#".
import { describe, expect, it } from 'vitest';
import { searchPath } from './address';
import { payload } from './explain';

const ID = 'a1b2c3d4e5f6a1b2c3d4e5f6';
const KEY = 'tok_9f8e7d6c5b4a';

describe('where an address goes', () => {
  it.each([
    [`https://${ID}.example.test/download/report.pdf`, '/download/report.pdf'],
    ['/archive/:n/report.pdf', '/archive'],
    ['/users/:id', '/users'],
    ['/:n', '/'],
    ['/in/[REDACTED]/x', '/in/'],
    ['/a/:name', '/a/:name'],
    ['', ''],
  ])('a kind of failure at %s is searched by %s', (template, wanted) => { expect(searchPath(template)).toBe(wanted); });

  it('Explain on a program\'s output: names stay, values do not', () => {
    const { text, shown } = payload({ subject: `Output of web, search "/in?code=${KEY}"`, snapshot: `listening on :3000\nGET /api/x?token=${KEY}&page=2 failed, see https://h.test/back#state=${KEY}\n` });
    expect(shown).toBe(2);
    expect(text).toContain('| listening on :3000\n');
    expect(text).toContain('/api/x?token=…&page=… failed, see https://h.test/back#state=…');
    expect(text).not.toContain(KEY);
  });
});
