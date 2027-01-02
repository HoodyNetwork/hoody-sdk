// The routes of the schedules page, declared once (kits: cron, exec, curl; the daemon overview; the agent's loops).
import { defineRoute, timerFileRoute, timerRoute } from '@core';
import type { RawCronRun } from './logic';
import { READ_TIMEOUT_MS, readBodyOk } from './readTime';

// ── Declared routes ──────────────────────────────────────────────────────────────────

const CRON = '/api/v1/cron';
const ENTRY = `${CRON}/users/:user/entries`;
const EDIT = ['schedule', 'command', 'name', 'comment', 'expires_at', 'enabled'] as const;
// Why a save was refused. Its body may hold a key, so core drops the whole refusal but the codes named here (words: parts/words.ts saveRefused).
const CRON_NO = ['ENTRY_EXISTS', 'INVALID_SCHEDULE', 'INVALID_COMMAND', 'INVALID_NAME', 'INVALID_EXPIRES_AT', 'EXPIRES_IN_PAST', 'ENTRY_NOT_FOUND', 'PRECONDITION_FAILED'];

export const routes = {
  // commands (cron kit)
  health: defineRoute({ method: 'GET', path: `${CRON}/health`, scope: 'kit', kit: 'cron', index: 1 }),
  info: defineRoute({ method: 'GET', path: `${CRON}/info`, scope: 'kit', kit: 'cron', index: 1 }),
  entries: defineRoute({ method: 'GET', path: `${CRON}/entries`, scope: 'kit', kit: 'cron', index: 1, query: ['page', 'limit'], framed: false, maxBytes: 4 * 1048576 }),
  create: defineRoute({ method: 'POST', path: ENTRY, scope: 'kit', kit: 'cron', index: 1, body: [...EDIT], secret: ['command'], codes: CRON_NO }),
  edit: defineRoute({ method: 'PATCH', path: `${ENTRY}/:id`, scope: 'kit', kit: 'cron', index: 1, body: [...EDIT, 'clear_expiration', 'expected_revision'], secret: ['command'], codes: CRON_NO }),
  remove: defineRoute({ method: 'DELETE', path: `${ENTRY}/:id`, scope: 'kit', kit: 'cron', index: 1, query: ['expected_revision'] }),
  run: defineRoute({ method: 'POST', path: `${ENTRY}/:id/run`, scope: 'kit', kit: 'cron', index: 1, body: ['expected_revision'], idem: true }),
  runs: defineRoute<{ runs: RawCronRun[] }>({ method: 'GET', path: `${CRON}/runs`, scope: 'kit', kit: 'cron', index: 1, query: ['user', 'entry_id', 'limit', 'before', 'run_id', 'key'] }),
  describe: defineRoute<{ next_runs?: string[]; error?: string }>({ method: 'POST', path: `${CRON}/schedule/describe`, scope: 'kit', kit: 'cron', index: 1, body: ['schedule'] }),
  // scripts (exec kit)
  execList: defineRoute({ method: 'GET', path: '/api/v1/exec/schedules/list', scope: 'kit', kit: 'exec', index: 1 }),
  execTrigger: defineRoute({ method: 'POST', path: '/api/v1/exec/schedules/trigger', scope: 'kit', kit: 'exec', index: 1, body: ['scriptPath', 'force', 'wait'], idem: true }),
  execHistory: defineRoute({ method: 'GET', path: '/api/v1/exec/schedules/history', scope: 'kit', kit: 'exec', index: 1, query: ['scriptPath', 'limit', 'idem', 'runId'], framed: false }),
  // web requests (curl kit)
  curlList: defineRoute({ method: 'GET', path: '/api/v1/curl/schedule', scope: 'kit', kit: 'curl', index: 1, framed: false, maxBytes: 4 * 1048576 }),
  // The folder its saved schedules stand in, one {id}.json each, through the files program: what is saved while it stands still.
  curlSaved: defineRoute({ method: 'GET', path: '/api/v1/files/hoody/storage/hoody-curl/schedules', scope: 'kit', kit: 'files', index: 1, maxBytes: 4 * 1048576 }),
  // How a one-time timer ended, from the file its script keeps (kit/onceTimer.ts). The list waits for it, so not for long.
  once: defineRoute({ method: 'GET', path: '/api/v1/files/*parts', scope: 'kit', kit: 'files', index: 1, maxBytes: 4096, timeoutMs: 5000 }),
  // What is true of a repeating timer: by the agent, or by the timer's own file (kit/repeatTimer.ts).
  timer: timerRoute,
  conf: timerFileRoute,
  // The address and the data may hold a key. The program answers the id of the schedule it made, or of the same one it already had.
  curlCreate: defineRoute({ method: 'POST', path: '/api/v1/curl/schedule', scope: 'kit', kit: 'curl', index: 1, body: ['cron', 'request'], secret: ['request'], codes: ['SCHEDULE_EXISTS', 'INVALID_URL', 'INVALID_CRON_EXPRESSION'] }),
  curlEdit: defineRoute({ method: 'PATCH', path: '/api/v1/curl/schedule/:id', scope: 'kit', kit: 'curl', index: 1, body: ['cron'] }),
  curlRemove: defineRoute({ method: 'DELETE', path: '/api/v1/curl/schedule/:id', scope: 'kit', kit: 'curl', index: 1 }),
  curlToggle: defineRoute({ method: 'PATCH', path: '/api/v1/curl/schedule/:id/toggle', scope: 'kit', kit: 'curl', index: 1, body: ['enabled'] }),
  userEntries: defineRoute({ method: 'GET', path: `${ENTRY}`, scope: 'kit', kit: 'cron', index: 1, query: ['page', 'limit'], framed: false, maxBytes: 4 * 1048576 }),
  entryGet: defineRoute({ method: 'GET', path: `${ENTRY}/:id`, scope: 'kit', kit: 'cron', index: 1, framed: false }),
  loopPatch: defineRoute({ method: 'PATCH', path: '/sessions/:sid/loops/:loop', scope: 'agent', realm: 'realm', body: ['paused'] }),
  loopRun: defineRoute({ method: 'POST', path: '/sessions/:sid/loops/:loop/run-now', scope: 'agent', realm: 'realm', idem: true }),
  loopDelete: defineRoute({ method: 'DELETE', path: '/sessions/:sid/loops/:loop', scope: 'agent', realm: 'realm' }),
  loops: defineRoute({ method: 'GET', path: '/loops', scope: 'agent', realm: 'list', framed: false }),
  // The time in the words of a new AI task, read by the AI chosen for it (readTime.ts): one answer, no tools, only that body.
  readTime: defineRoute({
    method: 'POST', path: '/completions', scope: 'agent', realm: 'none',
    body: ['model', 'system', 'messages', 'settings', 'timeout_ms'], maxBytes: 64 * 1024, timeoutMs: READ_TIMEOUT_MS + 5000,
    guard: (req) => readBodyOk(req.body),
  }),
  // the daemon's overview gates which sources are read
  overview: defineRoute({ method: 'GET', path: '/api/v1/daemon/programs/overview', scope: 'kit', kit: 'daemon', index: 1 }),
} as const;

