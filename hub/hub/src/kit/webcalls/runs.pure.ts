// What a scheduled web request got back. The Curl program keeps every run as a job for seven days (its default), and a job names
// the schedule that made it; an older program's job does not. Pure: the answers of `/api/v1/curl/jobs` and `/api/v1/curl/jobs/{id}` as runs.

export interface CallRun {
  id: string;
  /** When it started, epoch ms. */
  at: number;
  state: 'running' | 'done' | 'failed' | 'stopped';
}

/** `old`: the program does not know which schedule made a job, and answered with everybody's. */
export type RunList = { old: true } | { old?: undefined; runs: CallRun[]; total: number };

export interface CallAnswer {
  /** What the other side answered with (200, 404); null when no answer came. */
  code: number | null;
  tookMs: number | null;
  /** Why no answer came, in the program's own words. */
  error?: string;
  /** The answer as text; absent when there is none or it is no text. */
  text?: string;
  /** Only the beginning is in `text`. */
  cut?: true;
  /** Something came that is no text (a picture, an archive). */
  binary?: true;
  /** The answer went into this file; the job itself does not hold it. */
  file?: string;
  /** That file is gone, was changed since, or can't be read. */
  lost?: true;
  bytes: number;
}

/** The most of one answer that is shown. */
export const SHOWN_CHARS = 65_536;
/** Read past that and dropped again: a key the end cuts in two is not known as one. */
const EDGE = 4096;

/** The beginning of a text with what looks like a key hidden. */
function beginning(text: string, mask: (text: string) => string): string {
  const safe = mask(text.slice(0, SHOWN_CHARS + EDGE));
  return safe.slice(0, text.length > SHOWN_CHARS + EDGE ? Math.min(SHOWN_CHARS, Math.max(0, safe.length - EDGE)) : SHOWN_CHARS);
}

const rec = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const time = (v: unknown): number => (typeof v === 'string' ? Date.parse(v) : NaN);
const STATE: Readonly<Record<string, CallRun['state']>> = { pending: 'running', running: 'running', completed: 'done', failed: 'failed', cancelled: 'stopped' };

/** The runs of one schedule, newest first. Only an answer that repeats the schedule is its own: an older program ignores the filter. */
export function runsOf(raw: unknown, schedule: string): RunList {
  const x = rec(raw);
  if (typeof x.schedule_id !== 'string' || x.schedule_id.toLowerCase() !== schedule.toLowerCase()) return { old: true };
  const runs = (Array.isArray(x.items) ? x.items : []).flatMap((item): CallRun[] => {
    const j = rec(item);
    const state = typeof j.status === 'string' ? STATE[j.status] : undefined;
    const at = time(j.created_at);
    return typeof j.id === 'string' && j.id && state && Number.isFinite(at) ? [{ id: j.id, at, state }] : [];
  });
  const total = rec(x.meta).total;
  return { runs, total: typeof total === 'number' && total > runs.length ? total : runs.length };
}

/** The bytes as text; null when they are none (not UTF-8, or with a zero byte). */
function textOf(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

const HIDDEN = '[REDACTED]';
const literal = (s: string): string => s.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
const decoded = (s: string): string => {
  try { return decodeURIComponent(s.replaceAll('+', ' ')); } catch { return s; }
};

/** "=" and a quote mark as they stand in an address, in JSON, in a JSON text inside JSON, and in HTML. */
const IS = '=|%3d|&#x3d;|&#61;';
const QUOTE = `(?:\\\\*["']|&quot;|&#34;|&#39;|&#x27;)`;
/** What may stand behind a name in JSON, each to its own end: a list (also inside a JSON text, its quotes written \"), a flat object, a text
 *  in HTML, in either quotes and inside a JSON text, a number. Three groups: the opening quotes, which stay. */
// A row of backslashes is always read as one: looked at again from each of them, a long row would hold the page for seconds.
const VALUES = [
  `\\[(?:\\\\+["'](?:[^\\\\]|\\\\+(?!["'\\\\]))*\\\\+["']|[^\\]"'\\\\])*\\]`,
  `\\[(?:"(?:\\\\.|[^"\\\\])*"?|[^\\]"])*\\]?`,
  `\\{[^{}]*\\}?`,
  `(&quot;|&#34;|&#39;|&#x27;)(?:(?!&quot;|&#34;|&#39;|&#x27;)[^])*`,
  `(["'])(?:\\\\[^]|(?!\\4)[^\\\\])*`,
  `(\\\\+["'])(?:\\\\{2}(?:\\\\["'])?|(?!\\5)[^])*`,
  `[^\\s,}\\]"'\\\\[{&]+`,
];

/** Hides the request's own values where the answer repeats them (many services do): no key format gives a short one away. The program
 *  keeps the names and writes [REDACTED] for what it holds as a key, in the address, the headers and the body: under such a name any
 *  value goes, in an address, in JSON, in a printed array and in a table, a header's also as a line. Every other value of the address
 *  goes where it stands as in the address. */
function ownHidden(request: unknown): (text: string) => string {
  const r = rec(request);
  const rules: [RegExp, string][] = [];
  const done = new Set<string>();
  const rule = (pattern: string, to: string): void => { rules.push([new RegExp(pattern, 'gi'), to]); };
  const add = (name: string, value: string, from: 'address' | 'header' | 'body'): void => {
    const once = JSON.stringify([from, name, value]);
    if (done.has(once)) return;
    done.add(once);
    // A header reaches many programs as HTTP_X_API_KEY.
    const names = [...new Set([name, decoded(name), ...(from === 'header' ? [`HTTP_${name.replaceAll('-', '_')}`] : [])])].map(literal).join('|');
    const start = `((?:(?<![\\w.-])|(?<=%3f|%26|\\\\u003f|\\\\u0026))(?:${names}))`;
    if (decoded(value) !== HIDDEN) {
      const values = [...new Set([value, decoded(value)])].map(literal).join('|');
      if (from === 'address') rule(`${start}(${IS})(?:${values})(?![\\w.~-])`, `$1$2${HIDDEN}`);
      return;
    }
    rule(`${start}(${IS})[^\\s"'&<>\\\\]+`, `$1$2${HIDDEN}`);
    rule(`${start}(${QUOTE}\\s*(?::|=>)\\s*)(?:${VALUES.join('|')})`, `$1$2$3$4$5${HIDDEN}`);
    // ["name","value"], [name] => value, <td>name</td><td>value</td>
    rule(`(\\[\\s*${QUOTE}(?:${names})${QUOTE}\\s*,\\s*${QUOTE})(?:[^\\\\"'&]|\\\\+(?!["'\\\\])|&(?!(?:quot|#34|#39|#x27);))*(?=${QUOTE}\\s*\\])`, `$1${HIDDEN}`);
    rule(`(\\[(?:${names})\\][ \\t]*=>[ \\t]*)[^\\s][^\\r\\n]*`, `$1${HIDDEN}`);
    rule(`(>\\s*(?:${names})\\s*</(?:t[dh]|dt)>\\s*<(?:t[dh]|dd)[^<>]*>)[^<]+`, `$1${HIDDEN}`);
    // "Invalid key: abc123": one word that can be a key, with a digit in it; "Invalid key: expired" stays.
    rule(from === 'header' ? `${start}(:[ \\t]*)[^\\s][^\\r\\n]*` : `${start}(:[ \\t]*)(?=[^\\s"'<>,;]*\\d)[^\\s"'<>,;]+`, `$1$2${HIDDEN}`);
  };
  const pairs = (list: string, from: 'address' | 'body'): void => {
    for (const part of list.split('&')) {
      const at = part.indexOf('=');
      if (at > 0 && at < part.length - 1) add(part.slice(0, at), part.slice(at + 1), from);
    }
  };
  const body = (v: unknown): void => {
    if (v === null || typeof v !== 'object') return;
    for (const [name, value] of Object.entries(v)) {
      if (value === HIDDEN) add(name, value, 'body');
      else body(value);
    }
  };
  pairs(/^[^?#]*\?([^#]*)/.exec(typeof r.url === 'string' ? r.url : '')?.[1] ?? '', 'address');
  body(r.json);
  body(r.form);
  if (typeof r.data === 'string') {
    try { body(JSON.parse(r.data)); } catch { pairs(r.data, 'body'); }
  }
  for (const [name, value] of Object.entries(rec(r.headers))) if (name && typeof value === 'string' && value) add(name, value, 'header');
  return (text) => rules.reduce((s, [re, to]) => s.replace(re, to), text);
}

/** One job with its answer; `mask` hides what looks like a key in the two texts somebody else wrote, after the request's own values. */
export function answerOf(raw: unknown, mask: (text: string) => string): CallAnswer {
  const j = rec(raw);
  const own = ownHidden(j.request), hide = (text: string): string => mask(own(text));
  const r = rec(j.response);
  const code = typeof r.status_code === 'number' && r.status_code > 0 ? r.status_code : null;
  const from = time(j.started_at), to = time(j.completed_at);
  const tookMs = typeof r.total_time === 'number' && r.total_time >= 0 ? Math.round(r.total_time * 1000) : to >= from ? to - from : null;
  const bytes = Uint8Array.from(Array.isArray(r.body) ? (r.body as number[]) : []);
  const text = bytes.length ? textOf(bytes) : null;
  return {
    code, tookMs, bytes: bytes.length,
    ...(typeof j.error === 'string' && j.error ? { error: hide(j.error) } : {}),
    ...(text === null ? {} : { text: beginning(text, hide) }),
    ...(text !== null && text.length > SHOWN_CHARS ? { cut: true as const } : {}),
    ...(bytes.length && text === null ? { binary: true as const } : {}),
    ...(!bytes.length && typeof j.saved_file === 'string' && j.saved_file ? { file: j.saved_file, ...(j.saved_file_error ? { lost: true as const } : {}) } : {}),
  };
}

/** The scheduled web requests of a computer by name (`GET /api/v1/curl/schedule`): the name given, else method and host, never the
 *  path or the query (they can hold a key). Names that are alike get their rule and the start of their id, or nobody could tell them apart. */
export function requestsOf(raw: unknown): { id: string; name: string }[] {
  const x = rec(raw), list = Array.isArray(raw) ? raw : Array.isArray(x.items) ? x.items : [];
  const all = list.flatMap((item) => {
    const j = rec(item), r = rec(j.request);
    if (typeof j.id !== 'string' || !j.id) return [];
    const named = typeof j.name === 'string' ? j.name.trim() : '';
    const host = /^[a-z][a-z0-9+.-]*:\/\/(?:[^/?#@]*@)?(\[[^\]]+\]|[^/?#:[]+)/i.exec(typeof r.url === 'string' ? r.url : '')?.[1]?.toLowerCase() ?? '';
    const sends = r.data != null || r.json !== undefined || r.form != null;
    const method = typeof r.method === 'string' && /^[a-z]{1,10}$/i.test(r.method) ? r.method.toUpperCase() : sends ? 'POST' : 'GET';
    return [{ id: j.id, name: named || `${method} ${host}`.trim(), rule: typeof j.cron === 'string' ? j.cron.trim() : '' }];
  });
  return all.map(({ id, name, rule }) => ({ id, name: all.some((o) => o.id !== id && o.name === name) ? [name, rule, id.slice(0, 4)].filter(Boolean).join(' · ') : name }));
}

export type CodeTone = 'ok' | 'neutral' | 'danger';
/** 2xx went well, 3xx led elsewhere, everything from 400 on is a refusal or a fault. */
export const toneOfCode = (code: number): CodeTone => (code >= 400 ? 'danger' : code >= 200 && code < 300 ? 'ok' : 'neutral');
