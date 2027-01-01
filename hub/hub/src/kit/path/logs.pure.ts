// The address of the Logs page, light (no texts, no imports), so a page that only links there does not load the words of the
// "Logs" entry: Home would wait for them before its first drawing. The page's own links.ts hands it on; Home takes it from @kit/pure.

/** `/logs` with the keys that have a value. */
export const logsAddress = (o: Record<string, string | undefined>): string => {
  const s = Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`).join('&');
  return s ? `/logs?${s}` : '/logs';
};

export interface LogsLinkOptions {
  computer?: string;
  source?: 'everything' | 'visits' | 'bots' | 'changes' | 'scripts' | 'programs' | 'account' | 'helper' | 'decisions';
  severity?: 'problems' | 'failed';
  window?: '15m' | '1h' | '24h' | '7d';
  program?: string;
  port?: number;
  /** Which of the program's two outputs opens: 'errors' for one that failed. Left out: its normal output. */
  output?: 'errors';
  script?: string;
  exec?: string;
  search?: string;
  /** A web address by its host name ("notes.example.com"): the calls to it. The log keeps the whole address of every call, so its host finds them. */
  host?: string;
  /** One Bot, by the id of its web address (bu_…): the calls to it. `host` is then only the name shown (its calls are logged without one). */
  bot?: string;
  /** The port that address opens: Logs offers what the program on it wrote. Alone: the calls to that port's own web address. */
  behind?: number;
  /** One scheduled web request, by the id of its schedule: its runs with what came back. */
  call?: string;
  /** Where the thing itself stands ("/domains/addresses?address=…"): Logs names its page and leads back there. */
  from?: string;
}

/** Any Logs address: the keys Logs reads (src, sev, win, q, program, port, chan, script, exec, bot, host, behind, call, from, computer). A script or
 *  run alone opens the Scripts source, a web address alone the visits of the last day. */
export function logsLinkFor(o: LogsLinkOptions): string {
  const source = o.source ?? (o.script || o.exec ? 'scripts' : o.program ? 'programs' : o.bot ? 'bots' : o.host || o.behind !== undefined ? 'visits' : undefined);
  const win = o.window ?? (o.host || o.behind !== undefined ? '24h' : undefined);
  return logsAddress({
    computer: o.computer, src: source === 'everything' ? undefined : source, sev: o.severity, win: win === '1h' ? undefined : win,
    q: o.search, program: o.program, port: o.port === undefined ? undefined : String(o.port), chan: o.output === 'errors' ? 'err' : undefined, script: o.script, exec: o.exec,
    bot: o.bot, host: o.host, behind: o.behind === undefined ? undefined : String(o.behind), call: o.call, from: o.from,
  });
}
