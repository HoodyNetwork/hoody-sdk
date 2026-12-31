// Sample only: the last lines two programs of the sample computer wrote.
import { answers, reply, type FixtureRequest } from '@core';
import { programLogRoute } from './reads';

const LINES: Record<string, string> = {
  '1:stdout': '> bun run server.ts\nListening on http://0.0.0.0:3000\nGET / 200 in 4 ms\nGET /assets/app.js 200 in 1 ms\nGET /api/issues 200 in 12 ms',
  '3:stderr': 'worker: reading jobs from redis://127.0.0.1:6379\nError: connect ECONNREFUSED 127.0.0.1:6379\n    at TCPConnectWrap.afterConnect (node:net:1595:16)\nworker: gave up after 5 tries',
  '10:stdout': 'sync finished, 42 files in 3.1 s',
};
export const programLogRules = [reply(programLogRoute, (r: FixtureRequest) => answers.ok({ logs: LINES[`${/programs\/(\d+)\/logs/.exec(r.path)?.[1] ?? ''}:${String(r.query?.type ?? 'stdout')}`] ?? '' }))];
