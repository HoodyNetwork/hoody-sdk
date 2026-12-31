// Vitest: the name "Run a program" makes for a command that is kept running (name.pure.ts).
import { describe, expect, it } from 'vitest';
import { nameFor } from './name.pure';

describe('nameFor', () => {
  it.each([
    ['node server.js', '', 'server'],
    ['python3 -u bots/reply.py --fast', '', 'reply'],
    ['PORT=3000 ./bin/api --verbose', '', 'api'],
    ['npm run dev', '', 'npm-run'],
    ['bun start', '', 'bun-start'],
    ['/usr/bin/redis-server', '', 'redis-server'],
    ['node server.js', '/home/user/my-site/', 'my-site'],
    ['node server.js', '/', 'server'],
    ['', '', 'program'],
    ['日本語', '', 'program'],
  ])('%s in %s is %s', (command, folder, name) => {
    expect(nameFor(command, folder)).toBe(name);
  });

  it('always keeps to the daemon\'s rule for a name', () => {
    for (const c of ['"my app"/x y', './-weird-', '$(date)', 'bash -c "a;b"', '..']) expect(nameFor(c)).toMatch(/^[A-Za-z0-9][A-Za-z0-9._-]*$/);
  });
});
