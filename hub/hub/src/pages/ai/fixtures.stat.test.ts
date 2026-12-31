// The sample's answer to "what is this path?" (core fileStat), which a path's menu in a chat asks for: a file and a folder of the
// sample computer are told apart, and a path that is not there is refused with the files program's own 404.
import { describe, expect, it } from 'vitest';
import { fileStatRoute, kindOfStat, statProblem, type FixtureRequest } from '@core';
import fixtures from './fixtures';

const stat = async (path: string): Promise<{ status?: number; body?: unknown }> => {
  const rule = fixtures.states.default.rules!.find((r) => r.route === fileStatRoute);
  if (!rule) throw new Error('no fixture rule for the route');
  const req = { path: `/api/v1/files/stat${path}`, query: {} } as unknown as FixtureRequest;
  return (typeof rule.answer === 'function' ? await rule.answer(req) : rule.answer) as { status?: number; body?: unknown };
};

describe('the sample files program names what a path is', () => {
  it('a file, a folder, and a path that is not there', async () => {
    expect(kindOfStat((await stat('/home/ada/projects/relay-cli/src/cache.ts')).body)).toBe('file');
    expect(kindOfStat((await stat('/home/ada/projects/relay-cli/src')).body)).toBe('folder');
    expect(kindOfStat((await stat('/')).body)).toBe('folder');
    expect(statProblem({ status: (await stat('/home/ada/projects/relay-cli/src/gone.ts')).status })).toBe('missing');
  });
});
