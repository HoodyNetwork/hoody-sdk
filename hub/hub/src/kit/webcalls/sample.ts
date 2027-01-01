// Sample runs of a scheduled web request, in the shapes of the Curl program. Only fixture files import this.

export interface SampleRun { at: number; status?: string; code?: number; body?: string | number[]; type?: string; error?: string; tookMs?: number }

/** The raw answers as data: the runs by schedule, each job by its id. */
export interface SampleCalls { lists: Record<string, unknown>; jobs: Record<string, unknown> }

/** `runs`: by schedule, newest first. `old`: a program from before a job named its schedule. */
export function sampleCalls(runs: Readonly<Record<string, readonly SampleRun[]>>, old = false): SampleCalls {
  const iso = (ms: number) => new Date(ms).toISOString();
  const jobs = Object.entries(runs).flatMap(([schedule, xs]) => xs.map((x, i) => {
    const status = x.status ?? (x.error ? 'failed' : 'completed');
    const ended = status !== 'running' && status !== 'pending';
    const body = typeof x.body === 'string' ? [...new TextEncoder().encode(x.body)] : x.body ?? [];
    return {
      id: `${schedule}-${xs.length - i}`, schedule_id: schedule, status, url: 'https://api.example.com/health', method: 'GET',
      created_at: iso(x.at), started_at: iso(x.at), completed_at: ended ? iso(x.at + (x.tookMs ?? 200)) : null, error: x.error ?? null,
      response: ended && x.code !== undefined ? { status_code: x.code, headers: {}, body, content_type: x.type ?? 'application/json', total_time: (x.tookMs ?? 200) / 1000 } : null,
    };
  }));
  const list = (schedule: string) => {
    const items = (old ? jobs : jobs.filter((j) => j.schedule_id === schedule)).map(({ id, status, url, method, created_at, completed_at }) => ({
      id, status, url, method, created_at, completed_at, ...(old ? {} : { schedule_id: schedule }),
    }));
    return { items, meta: { total: items.length, page: 1 }, ...(old ? {} : { schedule_id: schedule }) };
  };
  return { lists: Object.fromEntries(Object.keys(runs).map((id) => [id, list(id)])), jobs: Object.fromEntries(jobs.map((j) => [j.id, j])) };
}

/** Two of the Schedules page's requests: one that answers every five minutes and was refused once, one whose last answer was a fault. */
export function sampleWebCalls(now: number): Record<string, SampleRun[]> {
  const MIN = 60_000, DAY = 86_400_000;
  return {
    c1: Array.from({ length: 24 }, (_, i): SampleRun => (i === 3 ? { at: now - 2 * MIN - i * 5 * MIN, code: 503, tookMs: 1240, body: '{"status":"starting","retry_after":30}' }
      : { at: now - 2 * MIN - i * 5 * MIN, code: 200, tookMs: 180 + ((i * 7919) % 90), body: `{"status":"ok","version":"2.4.${i > 12 ? 0 : 1}","queue":${(i * 7) % 5}}` })),
    c2: [
      { at: now - 4 * 60 * MIN, error: 'Could not resolve host: hooks.example.org', tookMs: 5020 },
      { at: now - 4 * 60 * MIN - DAY, code: 200, tookMs: 410, body: '{"ok":true,"access_token":"made-up-1234"}' },
      { at: now - 4 * 60 * MIN - 2 * DAY, code: 200, tookMs: 640, body: [137, 80, 78, 71, 0, 1, 2, 3], type: 'image/png' },
      { at: now - 4 * 60 * MIN - 3 * DAY, code: 204, tookMs: 390 },
    ],
  };
}
