// Fake-API states of the logs page for hub:dev, hub:shots, tests and specs. Every name comes from
// core's fixture world (atlas, support-desk, the world's programs and scripts). A state is a
// `world` (what the computer holds and how its reads go, world.ts) and the `computer` the page
// shows; data.ts answers every read from it through the page's real controller.
import { defineFixtures } from '@app/fixtures';
import { answers, containersRoute, fixtureWorld as W, ipLookupRoute, providers, reply, worldColours, type FixtureRequest, type FixtureRule } from '@core';
import { loadCatalogue7k, sampleCalls, sampleWebCalls } from '@kit';
import type { Row } from './fake-kit';
import { fixtureApi, type World } from './world';
import { installFixtureApi } from './fixtureApiSeam';

// The page reaches the fixture api through the seam only (fixtureApiSeam.ts): installed when these fixtures load.
installFixtureApi(fixtureApi);

const NOW = Date.now();
const MIN = 60_000;
const atlas = W.computer('atlas');
const running = { id: atlas.id, projectId: atlas.project_id, name: atlas.name, running: true };
const stopped = { ...running, running: false };

const FREE = 'hoody-ai/hoody-free';
const programNames = W.programs.filter((p) => p.computer === 'atlas').map((p) => p.program);
const botNames = W.bots.filter((b) => b.computer === 'atlas').map((b) => b.name);
const PATHS: Record<string, string[]> = {
  files: ['/download/report.pdf', '/upload', '/list', '/download/backup.tar.gz', '/share/ada'],
  terminal: ['/session', '/session/resize', '/ws'],
  agent: ['/api/v1/sessions', '/api/v1/chat', '/health'],
  browser: ['/tab/1', '/tab/2/screenshot'],
  screen: ['/stream', '/input'],
};
const METHOD = ['GET', 'GET', 'GET', 'POST', 'PUT', 'DELETE'];
const hex = (n: number, len: number) => (Math.imul(n + 1, 2654435761) >>> 0).toString(16).padStart(8, '0').repeat(Math.ceil(len / 8)).slice(0, len);

/** `count` kit rows over the last `spanMin` minutes (ids ascending), about one row in ten a problem; `burst` failures land in one minute `burstAgoMin` ago. */
function visits(count: number, spanMin = 58, o: { burst?: number; burstAgoMin?: number; long?: boolean } = {}): Row[] {
  const rows: Row[] = [];
  const step = (spanMin * MIN) / count;
  for (let i = 0; i < count; i++) {
    const service = programNames[i % programNames.length] === 'terminal' ? 'terminal' : (programNames[(i * 7) % programNames.length] as string);
    const status = i % 23 === 5 ? 500 : i % 11 === 3 ? 404 : i % 29 === 7 ? 403 : i % 37 === 9 ? 429 : 200;
    const path = (PATHS[service] || ['/'])[i % (PATHS[service] || ['/']).length] as string;
    rows.push({
      id: 0, tsMs: Math.round(NOW - spanMin * MIN + i * step), level: 'info', status, source: 'edge', kind: 'request', serviceName: service,
      method: METHOD[i % METHOD.length] as string, url: o.long && i % 5 === 0 ? `${path}?token_ref=${hex(i, 48)}&redirect=/very/long/path/${hex(i + 1, 64)}/${hex(i + 2, 64)}` : path,
      durationMs: 12 + ((i * 37) % 480), traceId: hex(i, 32), clientIp: `93.184.216.${1 + ((i * 13) % 250)}`,
    });
  }
  if (o.burst) {
    const at = NOW - (o.burstAgoMin ?? 14) * MIN;
    for (let i = 0; i < o.burst; i++) {
      rows.push({ id: 0, tsMs: at + i * 1200, level: 'error', status: 500, source: 'edge', kind: 'request', serviceName: 'files', method: 'GET', url: '/download/report.pdf', durationMs: 900 + i * 7, traceId: hex(900 + i, 32), clientIp: `203.0.113.${(i * 7) % 250}` });
    }
  }
  rows.sort((a, b) => a.tsMs - b.tsMs);
  rows.forEach((r, i) => { r.id = i + 1; });
  return rows;
}

/** An hour with one real story: an app was started again after an edit, and from then on what it asks its database for fails; a missing
 *  file and wrong passwords go on beside it. The page's own sample. */
function storyHour(): Row[] {
  const rows: Row[] = [];
  const put = (min: number, serviceName: string, method: string, url: string, status: number, durationMs: number, ip = '93.184.216.34'): void => {
    // As the proxy writes it: a program of Hoody's has a name, a person's own website only its address with the port.
    const own = serviceName === 'api';
    rows.push({ id: 0, tsMs: Math.round(NOW - min * MIN), level: status >= 500 ? 'error' : 'info', status, source: 'edge', kind: 'request', ...(own ? {} : { serviceName }), method, url: own ? `https://${'6f1d'.repeat(6)}-${'a27c'.repeat(6)}-http-8000.swift-otter.computers.hoody.com${url}` : url, durationMs, traceId: hex(rows.length, 32), clientIp: ip });
  };
  const calm: [string, string, string][] = [
    ['api', 'GET', '/'], ['api', 'GET', '/api/projects'], ['api', 'GET', '/assets/app.js'], ['files', 'GET', '/list'], ['api', 'POST', '/api/events'],
    ['terminal', 'GET', '/session'], ['api', 'GET', '/api/me'], ['notes', 'GET', '/api/v1/notes/notebooks'], ['agent', 'GET', '/api/v1/agent/sessions'], ['browser', 'GET', '/tab/1/screenshot'],
  ];
  for (let i = 0; i < 300; i++) {
    const [service, method, url] = calm[(i * 7 + (i >> 3)) % calm.length] as [string, string, string];
    // A little uneven, as real visits are.
    put(59.5 - i * 0.197 + Math.sin(i * 1.7) * 0.6, service, method, url, 200, 8 + ((i * 37) % 160), `93.184.216.${1 + ((i * 13) % 40)}`);
  }
  for (let i = 0; i < 38; i++) put(21.2 - i * 0.3 - (i > 20 ? 6 : 0) + Math.sin(i) * 0.1, 'api', 'POST', '/api/search', 500, 2010 + i * 9, `93.184.216.${1 + ((i * 11) % 40)}`);
  for (let i = 0; i < 9; i++) put(20.4 - i * 2.1, 'api', 'GET', '/api/projects/42/export?token=tok_9f8e7d6c5b4a', 502, 5003 + i, `93.184.216.${3 + i}`);
  for (let i = 0; i < 12; i++) put(57 - i * 4.7, 'api', 'GET', '/favicon.ico', 404, 3, `93.184.216.${1 + i}`);
  for (let i = 0; i < 7; i++) put(38.5 - i * 0.4, 'api', 'POST', '/login', 401, 41 + i, '203.0.113.77');
  for (let i = 0; i < 3; i++) put(9 - i * 2.2, 'files', 'GET', '/download/build.zip', 404, 12, '93.184.216.9');
  const kept = rows.filter((r) => r.tsMs < NOW);
  kept.sort((a, b) => a.tsMs - b.tsMs).forEach((r, i) => { r.id = i + 1; });
  return kept;
}

/** The day of the web addresses that open the port of `web`, before the story's hour: calm calls, a picture that is missing and a page that
 *  failed for a while. The proxy writes the host the visitor used. */
function addressDay(): Row[] {
  const calls: [string, string, number, number][] = [['GET', '/', 200, 46], ['GET', '/style.css', 200, 6], ['GET', '/december', 200, 58], ['GET', '/feed.xml', 200, 21], ['GET', '/images/cover.png', 404, 4], ['GET', '/november', 200, 61], ['POST', '/subscribe', 200, 180]];
  return Array.from({ length: 56 }, (_, i): Row => {
    const failed = i > 35 && i < 39;
    const [method, path, status, ms] = failed ? ['GET', '/december', 502, 5004] as const : calls[(i * 5 + (i >> 2)) % calls.length] as [string, string, number, number];
    const host = i % 9 === 4 ? 'www.ada.dev' : 'release-notes.link.example';
    return {
      id: 0, tsMs: Math.round(NOW - (22.5 * 60 - i * 22.6 +Math.sin(i * 1.7) * 5) * MIN), level: failed ? 'error' : 'info', status, source: 'edge', kind: 'request', method, url: `https://${host}${path}`,
      durationMs: ms + ((i * 37) % 24), traceId: hex(5000 + i, 32), clientIp: `93.184.216.${1 + ((i * 13) % 40)}`,
    };
  });
}

/** An afternoon at an app on a laptop, shared through a tunnel (Tunnels, port 5173): the calls to the computer's own address of that port. */
function sharedPort(): Row[] {
  const calls: [string, number][] = [['/', 34], ['/src/main.tsx', 12], ['/src/App.tsx', 9], ['/src/styles.css', 7], ['/api/draft', 88]];
  return Array.from({ length: 20 }, (_, i): Row => {
    const [path, ms] = calls[i % calls.length] as [string, number];
    return {
      id: 0, tsMs: Math.round(NOW - (380 - i * 11) * MIN), level: 'info', status: 200, source: 'edge', kind: 'request', method: 'GET', url: `https://${'6f1d'.repeat(6)}-${'a27c'.repeat(6)}-http-5173.swift-otter.computers.hoody.com${path}`,
      durationMs: ms + ((i * 7) % 11), traceId: hex(7000 + i, 32), clientIp: '93.184.216.34',
    };
  });
}

/** A day of calls to one Bot's web address, under the id its link has on the Bots page (bots/fixtures.ts linkId): "chief", by a program with a key. */
function chiefCalls(): Row[] {
  return Array.from({ length: 24 }, (_, i): Row => {
    const failed = i === 15 || i === 16;
    return {
      id: 0, tsMs: Math.round(NOW - (22 * 60 - i * 55) * MIN), level: failed ? 'error' : 'info', status: failed ? 502 : 200, source: 'edge', kind: 'request', serviceName: 'bots', method: i % 6 ? 'POST' : 'GET',
      url: i % 6 ? '/v1/chat/completions' : '/v1/models', durationMs: i % 6 ? 1400 + ((i * 371) % 2600) : 38, traceId: hex(9000 + i, 32), clientIp: '93.184.216.34',
      data: { bot_label: 'chief-my-app-bot', bot_door: 'openai', bot_exposure: 'bu_636869656600000000000000', bot_caller_name: 'my-app chat', bot_result: failed ? 'failed' : 'ok' },
    };
  });
}

/** The story's changes: the restart just before the failures, and two calm ones. */
const storyChanges = ([[22, 'program.restarted'], [44, 'ssh_key.replaced'], [52, 'computer.started']] as const).map(([min, event_type], i) => ({
  id: `chg${i + 21}`, created_at: new Date(NOW - min * MIN).toISOString(), event_type, resource_type: 'computer', resource_id: atlas.name,
}));

/** A healthy computer's hour with the Hub open: visits that went well, and three minutes ago the refusals Hoody's own programs gave
 *  their callers (a deleted note, comments not there yet) and visits whose caller left (499). None is a problem (rules.ts answered). */
function refusals(): Row[] {
  const note = '/api/v1/notes/notebooks/a1b2c3d4e5f6a7b8c9d0e1f2/nodes/a1b2c3d4e5f6a7b8c9d0e1f1';
  const told: [number, string, string][] = [
    ...Array.from({ length: 7 }, (): [number, string, string] => [409, 'notes', `${note}/comment-anchors`]),
    [404, 'notes', note], [499, 'agent', '/api/v1/agent/acp/agents'], [499, 'notes', '/api/v1/notes/notebooks'],
  ];
  const row = (tsMs: number, i: number, status: number, serviceName: string, url: string): Row => ({
    id: 0, tsMs, level: 'info', status, source: 'edge', kind: 'request', serviceName, method: 'GET', url, durationMs: 4 + i, traceId: hex(i, 32), clientIp: '93.184.216.34',
  });
  const rows = Array.from({ length: 40 }, (_, i) => row(NOW - (55 - i) * MIN, i, 200, 'notes', '/api/v1/notes/notebooks')).concat(told.map((x, i) => row(NOW - 3 * MIN + i * 100, 40 + i, ...x)));
  return rows.map((r, i) => ({ ...r, id: i + 1 }));
}

/** `count` failed POSTs whose address needs more than one line in the list at every width, among visits that went well: what
 *  "Failed only" leaves is a list shorter than its pane, with rows taller than the list's first guess. */
function longFailures(count: number): Row[] {
  const rows: Row[] = Array.from({ length: 12 }, (_, i) => ({
    id: 0, tsMs: NOW - (50 - i) * MIN, level: 'info', status: 200, source: 'edge', kind: 'request', serviceName: 'files', method: 'GET', url: '/list', durationMs: 14 + i, traceId: hex(i, 32), clientIp: '93.184.216.34',
  }));
  for (let i = 0; i < count; i++) {
    rows.push({
      id: 0, tsMs: NOW - (30 * MIN) + i * 1000, level: 'error', status: 500, source: 'edge', kind: 'request', serviceName: 'agent', method: 'POST',
      url: `/api/v1/agent/sessions/${Array.from({ length: 12 }, () => 'messages/attachments').join('/')}`.slice(0, 200), durationMs: 900 + i, traceId: hex(700 + i, 32), clientIp: '93.184.216.34',
    });
  }
  return rows.map((r, i) => ({ ...r, id: i + 1 }));
}

/** Bot calls (data.bot_label and the door and result the Bot call row names). */
function botCalls(from: number, n: number): Row[] {
  const out: Row[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      id: 0, tsMs: NOW - (50 - i * 4) * MIN, level: i % 6 === 2 ? 'error' : i % 6 === 4 ? 'warn' : 'info', status: i % 6 === 2 ? 502 : 200, source: 'edge', kind: 'request', serviceName: 'bots', method: 'POST',
      url: '/bots/' + (botNames[i % botNames.length] as string), durationMs: 800 + i * 53, traceId: hex(300 + i, 32),
      data: { bot_label: botNames[i % botNames.length], bot_door: i % 2 ? 'link' : 'chat', bot_exposure: i % 2 ? 'public' : 'private', bot_caller_name: i % 2 ? 'Visitor' : 'Ada', bot_result: i % 6 === 2 ? 'failed' : 'answered', ...(i % 6 === 2 ? { bot_limit: { scope: 'bot', kind: 'daily', max: 200, retry_at: '2026-10-31T00:00:00Z' } } : {}) },
    });
  }
  return out.map((r, i) => ({ ...r, id: from + i }));
}

function decisions(from: number): Row[] {
  return [0, 1, 2].map((i) => ({ id: from + i, tsMs: NOW - (20 + i * 9) * MIN, level: i === 1 ? 'warn' : 'info', source: 'backend', kind: 'decision', url: i === 1 ? '/admin' : '/', data: { decision: i === 1 ? 'refused' : 'allowed' } }));
}

function merged(base: Row[]): Row[] {
  const all = [...base, ...botCalls(0, 8), ...decisions(0)].sort((a, b) => a.tsMs - b.tsMs);
  all.forEach((r, i) => { r.id = i + 1; });
  return all;
}

const changes = ['computer.started', 'computer.renamed', 'realm.assigned', 'ssh_key.replaced', 'computer.stopped', 'program.started'].map((event_type, i) => ({
  id: `chg${i + 1}`, created_at: new Date(NOW - (25 + i * 130) * MIN).toISOString(), event_type, resource_type: i === 2 ? 'realm' : 'computer', resource_id: atlas.name,
}));
const account = [['POST', 200, '/users/auth/login'], ['GET', 200, '/users/auth/activity'], ['POST', 401, '/users/auth/login'], ['DELETE', 200, '/keys/ci-deploy'], ['POST', 500, '/billing/topup']].map(([method, status_code, path], i) => ({
  id: `act${i + 1}`, created_at: new Date(NOW - (10 + i * 70) * MIN).toISOString(), method, status_code, path, ip_address: `93.184.216.${40 + i}`,
}));
const helper = Array.from({ length: 24 }, (_, i) => ({
  seq: i + 1, time: new Date(NOW - (60 - i * 2) * MIN).toISOString(), level: i % 9 === 4 ? 'error' : i % 5 === 2 ? 'warn' : 'info', component: i % 2 ? 'session' : 'tools',
  message: i % 9 === 4 ? 'tool call failed: the command exited with status 2' : i % 5 === 2 ? 'model answered slowly (6.2 s)' : 'turn finished',
}));

const programs = [
  { id: 1, name: 'web', port_range: undefined, ready_port: 3000 },
  { id: 2, name: 'api', port_range: { start: 8000, end: 8003 } },
  { id: 3, name: 'worker', port_range: undefined },
  // The Programs page's sample programs, with their numbers: a program's log opened from there is that program's.
  { id: 4, name: 'nightly-sync', port_range: undefined },
  { id: 5, name: 'backup', port_range: undefined },
  { id: 6, name: 'docs-preview', port_range: undefined },
  { id: 7, name: 'report-builder', port_range: undefined },
  { id: 8, name: 'legacy-cron', port_range: undefined },
  { id: 9, name: 'mystery', port_range: undefined },
  { id: 10, name: 'cron-sync', port_range: undefined },
  { id: 100, name: 'hoody-agent', port_range: undefined, hoody_kit: true },
  { id: 101, name: 'hoody-terminal', port_range: undefined, hoody_kit: true },
  { id: 106, name: 'hoody-files', port_range: undefined, hoody_kit: true },
  { id: 120, name: 'hoody-exec', port_range: undefined, hoody_kit: true },
];
const endOf = (minutes: number, exit_code: number, failure?: string) => ({ final: true, exit_code, ended_at: NOW - minutes * MIN, ...(failure ? { failure } : {}) });
const STANDS: Record<number, object> = {
  3: { status: 'fatal', last_result: endOf(15, 1, 'launch_failed') },
  4: { status: 'exited', last_result: endOf(120, 2) },
  5: { status: 'exited', last_result: endOf(500, 0) },
  6: { status: 'stopped' }, 7: { status: 'stopped' }, 8: { status: 'stopped', enabled: false }, 9: { status: 'unknown', states_known: false }, 10: { status: 'stopped' },
  120: { status: 'fatal', last_result: endOf(5, 1) },
};
const programsOverview = { programs: programs.map((p) => ({ states_known: true, hoody_kit: false, instances: [], status: 'running', ...p, ...STANDS[p.id] })) };
const programLogs: Record<string, string> = {
  '1:stdout': Array.from({ length: 60 }, (_, i) => `[${new Date(NOW - (60 - i) * 30_000).toISOString().slice(11, 19)}] GET /health 200 ${3 + (i % 5)}ms`).join('\n'),
  '1:stderr': 'warning: deprecated option "legacy_cache" ignored\nwarning: slow query (1.2 s)\n',
  '2:stdout': Array.from({ length: 40 }, (_, i) => `request ${i + 1} handled in ${10 + i} ms`).join('\n'),
  '2:stderr': 'error: DATABASE_URL is empty after the restart\nerror: POST /api/search: could not reach the database at 127.0.0.1:5432\nerror: GET /api/projects/42/export: could not reach the database at 127.0.0.1:5432\n',
  '3:stdout': 'worker started\nwaiting for jobs\n',
  '3:stderr': Array.from({ length: 12 }, (_, i) => `error: job ${i + 40} failed: connection refused`).join('\n'),
  '4:stdout': 'nightly-sync started\nreading 1,204 records from the api\nwriting to the archive\n',
  '4:stderr': 'warning: 3 records without a date, skipped\nerror: archive.db is locked by another process\nerror: could not write 1,201 records after 5 tries\nnightly-sync stopped with exit code 2\n',
  '5:stdout': 'backup started\n412 files copied\nbackup finished\n',
  '5:stderr': '',
  '6:stdout': 'building docs\npreview ready on port 4000\nstopped\n',
  '6:stderr': '',
  '7:stdout': 'waiting for the first report\n',
  '7:stderr': '',
  '8:stdout': 'legacy-cron: 4 jobs loaded\n',
  '8:stderr': 'warning: this program is switched off\n',
  '9:stdout': 'starting\n',
  '9:stderr': '',
  '10:stdout': 'cron-sync started\n4 schedules read\nstopped\n',
  '10:stderr': '',
  '100:stdout': 'agent server listening\n',
  '100:stderr': '',
  '101:stdout': 'terminal server listening\n',
  '101:stderr': '',
  '106:stdout': 'files server listening\n',
  '106:stderr': '',
  '120:stdout': 'exec server starting\n',
  '120:stderr': 'error: the address is already in use\nexec server stopped with exit code 1\n',
};
const runs = {
  'deploy-site.sh': Array.from({ length: 14 }, (_, i) => ({
    executionId: `run${String(i + 1).padStart(4, '0')}`, receivedAt: new Date(NOW - (12 + i * 41) * MIN).toISOString(), method: 'POST', path: 'deploy-site.sh', status: i % 5 === 1 ? 500 : 200,
    durationMs: 4200 + i * 310, outcome: i % 5 === 1 ? 'failed' : 'ok', error: i % 5 === 1 ? 'exit status 2' : undefined,
  })),
  // The Schedules page's sample scripts: the log opened from a schedule is that script's.
  'nightly-digest.ts': [{ executionId: 'dig0001', receivedAt: new Date(NOW - 180 * MIN).toISOString(), method: 'GET', path: 'nightly-digest.ts', status: 200, durationMs: 12_000, outcome: 'ok', error: undefined }],
  'queue-drain.ts': Array.from({ length: 48 }, (_, i) => ({
    executionId: `drn${String(i + 1).padStart(4, '0')}`, receivedAt: new Date(NOW - (6 + i * 10) * MIN).toISOString(), method: 'GET', path: 'queue-drain.ts', status: i === 0 ? 500 : 200,
    durationMs: 8000 + ((i * 370) % 900), outcome: i === 0 ? 'failed' : 'ok', error: i === 0 ? 'exit status 1' : undefined,
  })),
  // The Scripts page's sample scripts: the calls of a day.
  'daily-digest.ts': Array.from({ length: 30 }, (_, i) => ({
    executionId: `day${String(i + 1).padStart(4, '0')}`, receivedAt: new Date(NOW - (22 + i * 46) * MIN).toISOString(), method: 'GET', path: 'daily-digest.ts', status: 200,
    durationMs: 2100 + ((i * 430) % 1300), outcome: 'ok', error: undefined,
  })),
  'builds/[id].ts': Array.from({ length: 60 }, (_, i) => ({
    executionId: `bld${String(i + 1).padStart(4, '0')}`, receivedAt: new Date(NOW - (2 + i * 23) * MIN).toISOString(), method: 'GET', path: 'builds/[id].ts', status: i % 21 === 0 ? 500 : 200,
    durationMs: 120 + ((i * 37) % 210), outcome: i % 21 === 0 ? 'failed' : 'ok', error: i % 21 === 0 ? 'the build service did not answer' : undefined,
  })),
};
const runOutput = Object.fromEntries(runs['deploy-site.sh'].map((r, i) => [r.executionId, {
  lines: ['building site…', 'copying 212 files', i % 5 === 1 ? 'error: upload failed: connection reset' : 'done in 4.2 s'], totalLines: 3,
}]));

const models = { items: [{ spec: FREE, display_name: 'Hoody Free', source: 'provider' }, { spec: 'openai/gpt-5', display_name: 'GPT-5', source: 'provider', cost_in: 1.25, cost_out: 10 }] };
const answer = { status: 'ok', model: FREE, stop_reason: 'end_turn', text: 'The same download failed **18 times** in two minutes, all on `files-1`.\n\n- **HTTP 507** means the disk behind the Files program ran out of space, around 14:02.\n- Nothing else in these lines failed.\n\nFree some space, then try the download again.' };

/**
 * The computer's agent as the Explain drawer's model chooser reads it (core provider routes): Hoody AI included and
 * ready, OpenAI's key not set, so GPT-5 reads "needs a key" and Hoody Free ready.
 */
const st = (state: string) => ({ state, via: state === 'ready' ? 'included' : 'stored_key', methods: state === 'ready' ? [] : ['api_key'], alternatives: {}, output_cap: true, shares_with: [] });
// GET /ip/lookup: a country for each public address, by its last number (about one in seven has none), so the fixture
// states show flags, a few bare addresses and the loading slot.
const COUNTRIES = ['FR', 'US', 'DE', 'SG', 'JP', 'BR', 'GB', 'IN', 'AU', 'ZA'];
const ipLookup = reply(ipLookupRoute, (req: FixtureRequest) => ({
  status: 200,
  body: {
    data: Object.fromEntries(
      (req.query.ip ?? '').split(',').filter(Boolean).map((ip) => {
        const n = Number(ip.split('.')[3]);
        return [ip, n % 7 === 6 ? null : { ip, country: COUNTRIES[n % COUNTRIES.length] }];
      }),
    ),
  },
}));

const providerRules: FixtureRule[] = [
  ipLookup,
  reply(providers.providerRoutes.version, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null })),
  reply(providers.providerRoutes.providers, answers.ok({ providers: [
    { id: 'hoody-ai', prefix: 'hoody-ai/', display_name: 'Hoody AI', status: st('ready') },
    { id: 'openai', prefix: 'openai/', display_name: 'OpenAI', status: st('needs_key') },
  ] })),
  reply(providers.providerRoutes.models, (req: FixtureRequest) => answers.ok({ models: req.query.ready === 'true' ? models.items.filter((m) => m.spec === FREE).map((m) => ({ spec: m.spec, display_name: m.display_name })) : models.items.map((m) => ({ spec: m.spec, display_name: m.display_name })) })),
];

/**
 * The model picker's benchmark for Explain: the real chat catalogue (catalogue7k 'freeOnly': 206 providers, 7,078
 * models, only Hoody Free ready), on the chooser's reads and on the page's own /models read alike. Loaded on demand, so
 * the fixture stays out of every chunk but this dev-only one.
 */
const { catalogue7k, okBody } = await loadCatalogue7k();
// Built on the first request or read of the explain7k state only: most files that load these fixtures never show it.
let reads7kOnce: ReturnType<typeof catalogue7k> | undefined;
const reads7k = () => (reads7kOnce ??= catalogue7k('freeOnly'));
const rules7k: FixtureRule[] = [
  ipLookup,
  reply(providers.providerRoutes.version, () => reads7k().version),
  reply(providers.providerRoutes.providers, () => reads7k().providers),
  reply(providers.providerRoutes.models, (req: FixtureRequest) => (req.query.ready === 'true' ? reads7k().ready : reads7k().models)),
  reply(providers.providerRoutes.auth, (req: FixtureRequest) => reads7k().auth(req.path.split('/')[2] ?? '')),
];
type Model7k = { spec: string; display_name: string; source: 'provider' | 'fusion' };
let models7kItems: Model7k[] | undefined;
const models7k: { readonly items: Model7k[] } = {
  get items() {
    return (models7kItems ??= (okBody(reads7k().models)?.models ?? []).map((m) => ({ spec: m.spec, display_name: m.display_name, source: m.source })));
  },
};

/** The Schedules page's sample web requests: the log opened from one is that request's. */
const webRequests = [
  { id: 'c1', name: 'ping-api', cron: '0 */5 * * * *', enabled: true, request: { url: 'https://api.example.com/health?token=hidden', method: 'GET' } },
  { id: 'c2', cron: '0 0 9 * * MON-FRI', enabled: true, request: { url: 'https://hooks.example.org/daily', method: 'POST' } },
];

function world(kit: Row[], extra: Partial<World> = {}): World {
  return {
    kit, changes, account, helper, programs, programsOverview, programLogs, runs, runOutput, webRequests, webCalls: sampleCalls(sampleWebCalls(NOW)), models, agents: { items: [{ name: 'general', is_configured_default: true }] }, complete: answer,
    helperExport: '', delayMs: 120, ...extra,
  };
}

const many = merged(visits(320, 58, { burst: 40 }));
const state = (w: World, computer: unknown = running, rules: FixtureRule[] = providerRules) => ({ computer: { data: computer }, world: { data: w }, rules });
/** The computer list with atlas (the one shown) in this state, as the API names it. */
const atlasIs = (status: string): FixtureRule => reply(containersRoute, answers.ok({ data: { computers: W.computers.map((c) => (c.name === 'atlas' ? { ...c, status } : c)) } }));

export default defineFixtures({
  default: 'story',
  states: {
    // Line 300 is opened by its number in tests and pictures: it has to stay among the newest 200, the first page read.
    story: state(world(merged([...addressDay(), ...sharedPort(), ...chiefCalls(), ...storyHour()]), { changes: storyChanges, liveEveryMs: 2500, liveMax: 40 })),
    tenThousand: state(world(merged(visits(10_000, 58, { burst: 60 })), { delayMs: 30 })),
    many: state(world(many)),
    quiet: state(world(merged(visits(40)))),
    refusals: state(world(refusals(), { changes: [] })),
    long: state(world(merged(visits(120, 58, { long: true })))),
    manyRows: state(world(merged(visits(1900, 58, { burst: 60 })), { delayMs: 60 })),
    // More than the 2,000 rows the list keeps: Show older ends in Show newer.
    pastWindow: state(world(merged(visits(2300)), { delayMs: 10 })),
    failedOne: state(world(longFailures(1), { changes: [], account: [], helper: [] })),
    failedTwo: state(world(longFailures(2), { changes: [], account: [], helper: [] })),
    failedThirty: state(world(longFailures(30), { changes: [], account: [], helper: [] })),
    empty: state(world([], { changes: [], account: [], helper: [] })),
    loading: { computer: { data: running }, world: { pending: true } },
    error: state(world(many, { faults: { logs: { status: 500, code: 'internal_error' }, stats: { status: 500 } } })),
    private: state(world(many, { faults: { logs: { status: 403 }, stats: { status: 403 } } })),
    blocked: state(world(many, { faults: { logs: { kind: 'unreachable' }, stats: { kind: 'unreachable' } } })),
    rate: state(world(many, { faults: { logs: { status: 429, retryAfterMs: 20 } } })),
    quota: state(world(many, { faults: { logs: { code: 'audit_quota_exceeded', retryAfterMs: 600_000 } } })),
    oldKit: state(world(many, { oldKit: true })),
    partial: state(world(many, { faults: { changes: { status: 500 } } })),
    stopped: { computer: { data: stopped }, world: { data: world(many) } },
    // The computer is being made, or failed: no `computer` answer of the page's own, so the shell's list says it, as live.
    computerStarting: { world: { data: world(many) }, rules: [atlasIs('creating'), ...providerRules] },
    computerFailed: { world: { data: world(many) }, rules: [atlasIs('failed'), ...providerRules] },
    noComputer: { computer: { data: null }, world: { data: world(many) } },
    live: state(world(many, { liveEveryMs: 2500, liveMax: 20 })),
    exportFails: state(world(many, { failAfter: { logs: 4 } })),
    explainLost: state(world(many, { faults: { complete: { kind: 'pending', pending: true } } })),
    explainBusy: state(world(many, { faults: { complete: { status: 429, code: 'rate_limited' } } })),
    explain7k: state(world(many, { models: models7k }), running, rules7k),
    helperOld: state(world(many, { faults: { helper: { status: 404 } } })),
    scriptsOld: state(world(many, { noRuns: true })),
    // The computer's colour (core worldColours): atlas blue, on the Computer filter's option.
    colours: state(world(many), { ...running, color: worldColours.atlas }),
  },
});
