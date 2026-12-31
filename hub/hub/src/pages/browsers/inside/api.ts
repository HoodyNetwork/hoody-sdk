// What an opened browser can be asked beside its live picture (hoody-browser's openapi.yaml), and how each answer is read.
//
//   - Nothing here is asked before the person opens its window: every one of these calls counts as use of the browser,
//     except the kept sign-ins.
//   - Cookie and storage values never enter React: of cookies only the site and a count are kept, and a sign-in file goes
//     from the answer straight into the saved file.
//   - Every call names the run it is meant for (instanceGeneration). After a restart it is refused, not applied.
import { api, defineRoute, download, isRecord, isoTime, save, type RouteSpec } from '@core';
import { MOST, check, input, routes, type Entry } from '../data';
import { generationOf, natural, requireShape, siteOf, targetOf, validIndex, type Address } from '../logic';

const base = { scope: 'kit', kit: 'browser', index: validIndex, secret: true } as const;
const pinned = ['start', 'instanceGeneration'];
const guard: RouteSpec['guard'] = ({ query }) => query.start === 'false' && generationOf(query.instanceGeneration);
/** Codes with words of their own (inside/strings.en.json, err.*). */
export const CODES = ['NOT_SUPPORTED', 'TAB_BUSY', 'REQUIRES_RESTART', 'BODY_UNAVAILABLE', 'REQUEST_PENDING', 'RELOAD_SENDS_FORM', 'NAVIGATION_ERROR',
  'CHECKPOINT_IN_USE', 'VALIDATION_ERROR', 'INSTANCE_CHANGED', 'TIMEOUT', 'PAGE_TOO_LARGE'] as const;
const read = (path: string, query: string[] = []) => defineRoute({ ...base, method: 'GET', framed: false, path: '/api/v1/browser' + path, query: [...pinned, ...query], guard, codes: CODES, timeoutMs: 120_000, maxBytes: MOST });
const remove = (path: string) => defineRoute({ ...base, method: 'DELETE', path: '/api/v1/browser' + path, query: pinned, guard, codes: CODES });
const write = (path: string, keys: string[]) => defineRoute<unknown, Record<string, unknown>>({
  ...base, method: 'POST', path: '/api/v1/browser' + path, query: ['start'], body: ['instanceGeneration', ...keys], codes: CODES, timeoutMs: 120_000,
  guard: ({ body, query }) => query.start === 'false' && isRecord(body) && generationOf(body.instanceGeneration),
});

export const inside = {
  report: read('/fingerprint-report'),
  viewport: read('/viewport'),
  resize: write('/viewport', ['viewport']),
  change: defineRoute({
    ...base, method: 'GET', framed: false, change: true, path: '/api/v1/browser/restart', query: ['start', 'expectedGeneration', 'locale', 'timezoneId', 'proxyServer'], codes: CODES, timeoutMs: 660_000,
    guard: ({ query }) => query.start === 'false' && generationOf(query.expectedGeneration),
  }),
  html: read('/html'),
  text: read('/text'),
  markdown: read('/markdown'),
  pdf: read('/pdf', ['printBackground']),
  picture: read('/screenshot', ['fullPage']),
  pdfText: write('/pdf-text', ['artifactId']),
  cookies: read('/cookies'),
  bring: write('/storage-state', ['cookies', 'origins']),
  kept: defineRoute({ ...base, method: 'GET', framed: false, path: '/api/v1/browser/checkpoints', query: [] }),
  forget: defineRoute({ ...base, method: 'DELETE', path: '/api/v1/browser/checkpoints/:id', codes: CODES }),
  separate: read('/contexts'),
  addSeparate: write('/contexts', []),
  openIn: write('/tab/new', ['url', 'active', 'contextId']),
  endSeparate: remove('/contexts/:id'),
  requests: read('/network', ['limit']),
  request: read('/network/:id', ['body', 'maxChars']),
  keepBody: write('/network/:id/artifact', ['body']),
  har: read('/network/har'),
  rules: read('/network/rules'),
  addRule: write('/network/rules', ['block', 'rules']),
  endRules: remove('/network/rules'),
  endRule: remove('/network/rules/:id'),
  conditions: read('/network/conditions'),
  setConditions: write('/network/conditions', ['offline', 'latencyMs', 'downloadKbps', 'uploadKbps', 'reset']),
  speed: read('/performance', ['reload', 'cpuSlowdown']),
  challenges: read('/challenges'),
  watch: write('/challenges', ['onChallenge']),
  clearHistory: defineRoute({ ...base, method: 'DELETE', path: '/api/v1/browser/history', query: ['start'], codes: CODES }),
  endFile: remove('/artifacts/:id'),
};

type Extra = { query?: Record<string, string | number | boolean>; id?: string };
const generation = (entry: Entry) => { const value = entry.session?.generation; requireShape(value); return value; };
const ask = (entry: Entry, { query, id }: Extra = {}) => {
  const opts = input(entry, generation(entry));
  return { ...opts, query: { ...opts.query, ...query }, ...(id ? { params: { id } } : {}) };
};
const tell = (entry: Entry, body: Record<string, unknown> = {}, id?: string) => ({
  target: targetOf(entry), index: entry.index, query: { start: false }, body: { instanceGeneration: generation(entry), ...body }, ...(id ? { params: { id } } : {}),
});
const text = (value: unknown) => typeof value === 'string' ? value : '';
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
const records = (value: unknown) => { requireShape(Array.isArray(value)); return value.map(row => { requireShape(isRecord(row)); return row; }); };

// Identity
export interface Seen {
  platform: string; browser: string; mobile: boolean; languages: string; zone: string; screen: string; page: string;
  graphics: string; cores: number | null; memory: number | null; touch: number | null; automated: boolean | null; scheme: string; url: string;
}
export async function seenBySites(entry: Entry): Promise<Seen> {
  const answer = await api(inside.report, ask(entry));
  requireShape(isRecord(answer) && isRecord(answer.values));
  const v = answer.values;
  const hints = isRecord(v.userAgentData) ? v.userAgentData : {};
  const screen = isRecord(v.screen) ? v.screen : {};
  const pair = (a: unknown, b: unknown) => number(a) && number(b) ? `${number(a)} × ${number(b)}` : '';
  return {
    platform: text(hints.platform) || text(v.platform), browser: text(v.userAgent), mobile: hints.mobile === true,
    languages: Array.isArray(v.languages) ? v.languages.map(text).filter(Boolean).join(', ') : text(v.language), zone: text(v.timeZone),
    screen: pair(screen.width, screen.height), page: pair(v.innerWidth, v.innerHeight), graphics: text(v.webglRenderer),
    cores: number(v.hardwareConcurrency), memory: number(v.deviceMemory), touch: number(v.maxTouchPoints),
    automated: typeof v.webdriver === 'boolean' ? v.webdriver : null, scheme: text(v.colorScheme), url: siteOf(answer.url),
  };
}
export interface Size { width: number; height: number }
export async function pageSize(entry: Entry): Promise<Size | null> {
  const answer = await api(inside.viewport, ask(entry));
  requireShape(isRecord(answer));
  if (answer.viewport === null) return null;
  requireShape(isRecord(answer.viewport) && natural(answer.viewport.width) && natural(answer.viewport.height));
  return { width: answer.viewport.width, height: answer.viewport.height };
}
export const setPageSize = (entry: Entry, viewport: Size | null) => api(inside.resize, tell(entry, { viewport }));
/** Restarts it with these set and everything else as it was. Empty ones stay as they are. */
export async function restartWith(entry: Entry, { locale, zone, proxy }: { locale: string; zone: string; proxy: string }) {
  await api(inside.change, { target: targetOf(entry), index: entry.index, recovers: true, query: {
    start: false, expectedGeneration: generation(entry), ...(locale ? { locale } : {}), ...(zone ? { timezoneId: zone } : {}), ...(proxy ? { proxyServer: proxy } : {}),
  } });
  await check(entry);
}

// The page as a file
export type Form = 'pdf' | 'markdown' | 'text' | 'html' | 'whole' | 'tables';
function keep(name: string, parts: Blob[] | string[], type: string) {
  const saved = save(name, parts, { maxBytes: MOST, type });
  if ('refused' in saved) throw { code: saved.refused };
}
/** A name for the file, from the site that is open. */
const nameOf = (entry: Entry) => entry.tabs?.find(tab => tab.active)?.site.replace(/[^a-z0-9.-]/gi, '') || 'browser-' + entry.index;
const cell = (value: string) => /[",\n]/.test(value) ? '"' + value.replaceAll('"', '""') + '"' : value;
/** The tables of a page's source as CSV, one after the other. The source is only parsed: no script of it runs. */
export function tablesOf(html: string): string[] {
  return [...new DOMParser().parseFromString(html, 'text/html').querySelectorAll('table')].filter(table => !table.querySelector('table'))
    .map(table => [...table.rows].map(row => [...row.cells].map(c => cell((c.textContent ?? '').replace(/\s+/g, ' ').trim())).join(',')).filter(line => /[^,]/.test(line)))
    .filter(rows => rows.length > 1).map(rows => rows.join('\n'));
}
/** Saves the open page. How many tables, for `tables`; 0 means there was none and nothing was saved. */
export async function savePage(entry: Entry, form: Form): Promise<number> {
  const name = nameOf(entry);
  if (form === 'markdown') {
    const answer = await api(inside.markdown, ask(entry));
    requireShape(isRecord(answer) && typeof answer.markdown === 'string');
    keep(name + '.md', [answer.markdown], 'text/markdown');
    return 1;
  }
  const from = form === 'pdf' ? inside.pdf : form === 'text' ? inside.text : form === 'whole' ? inside.picture : inside.html;
  const answer = await download(from, { ...ask(entry, form === 'pdf' ? { query: { printBackground: true } } : form === 'whole' ? { query: { fullPage: true } } : {}), maxBytes: MOST });
  if (form === 'tables') {
    const tables = tablesOf(await new Blob(answer.parts).text());
    if (tables.length) keep(name + '.csv', [tables.join('\n\n')], 'text/csv');
    return tables.length;
  }
  const [end, type] = form === 'pdf' ? ['.pdf', 'application/pdf'] : form === 'text' ? ['.txt', 'text/plain'] : form === 'whole' ? ['.png', 'image/png'] : ['.html', 'text/html'];
  keep(name + end, answer.parts, type);
  return 1;
}

// Sign-ins
export interface Site { site: string; count: number }
export async function sitesKnown(entry: Entry): Promise<Site[]> {
  const answer = await api(inside.cookies, ask(entry));
  requireShape(isRecord(answer));
  const found = new Map<string, number>();
  for (const row of records(answer.cookies)) {
    // Without the ids in the address of one's own computer.
    const host = text(row.domain).replace(/^\./, ''), site = host && (siteOf('https://' + host) || host.replace(/[a-f\d]{24}/gi, '…'));
    if (site) found.set(site, (found.get(site) ?? 0) + 1);
  }
  return [...found].map(([site, count]) => ({ site, count })).sort((a, b) => b.count - a.count || a.site.localeCompare(b.site));
}
export async function saveSignIns(entry: Entry) {
  const answer = await download(routes.storage, { ...ask(entry), maxBytes: MOST });
  keep('sign-ins-' + nameOf(entry) + '.json', answer.parts, 'application/json');
}
/** Brings the sign-ins of a file. How many cookies arrived. */
export async function bringSignIns(entry: Entry, file: File): Promise<number> {
  let state: unknown;
  try { state = JSON.parse(await file.text()); } catch { throw { code: 'NOT_A_FILE' }; }
  if (!isRecord(state) || !Array.isArray(state.cookies)) throw { code: 'NOT_A_FILE' };
  const answer = await api(inside.bring, tell(entry, { cookies: state.cookies, origins: Array.isArray(state.origins) ? state.origins : [] }));
  requireShape(isRecord(answer) && natural(answer.cookiesAdded));
  return answer.cookiesAdded;
}
export interface Kept { id: string; engine: string; open: boolean }
/** The kept sign-ins of the browser's computer, or null when that computer keeps none. No use of the browser. */
export async function keptOn(at: Address): Promise<Kept[] | null> {
  const answer = await api(inside.kept, { target: targetOf(at), index: at.index });
  requireShape(isRecord(answer));
  if (answer.enabled !== true) return null;
  return records(answer.checkpoints).map(row => ({ id: text(row.checkpointId), engine: text(row.browser), open: row.inUse === true }));
}
export const forgetKept = (at: Address, id: string) => api(inside.forget, { target: targetOf(at), index: at.index, params: { id } });
export interface Separate { id: string; tabs: number }
export async function separateOnes(entry: Entry): Promise<{ rows: Separate[]; most: number }> {
  const answer = await api(inside.separate, ask(entry));
  requireShape(isRecord(answer) && natural(answer.maxExtraContexts));
  return { most: answer.maxExtraContexts, rows: records(answer.contexts).filter(row => row.isDefault !== true).map(row => ({ id: text(row.contextId), tabs: Array.isArray(row.tabIds) ? row.tabIds.length : 0 })) };
}
/** Opens a tab that shares no sign-in with the others. */
export async function openSeparate(entry: Entry) {
  const made = await api(inside.addSeparate, tell(entry));
  requireShape(isRecord(made) && typeof made.contextId === 'string');
  await api(inside.openIn, tell(entry, { active: true, contextId: made.contextId }));
  await check(entry);
}
export async function endSeparate(entry: Entry, id: string) {
  await api(inside.endSeparate, ask(entry, { id }));
  await check(entry);
}

// Network
export interface Asked { id: string; time: number; site: string; path: string; method: string; kind: string; status: number | null; ms: number | null; failure: string }
export async function requestsOf(entry: Entry): Promise<Asked[]> {
  const answer = await api(inside.requests, ask(entry, { query: { limit: 200 } }));
  requireShape(isRecord(answer));
  return records(answer.logs).map(row => ({
    id: text(row.requestId), time: isoTime(row.timestamp) ?? 0, site: siteOf(row.url), path: pathOf(row.url), method: text(row.method), kind: text(row.resourceType),
    status: natural(row.status) ? row.status : null, ms: natural(row.durationMs) ? row.durationMs : null, failure: text(row.failure),
  })).reverse();
}
/** The path alone: what stands behind "?" can hold a secret. */
function pathOf(url: unknown) {
  try { return new URL(text(url)).pathname; } catch { return ''; }
}
export interface Detail { sent: [string, string][]; received: [string, string][]; wait: number | null; body?: string; type?: string; cut?: boolean }
export async function requestOf(entry: Entry, id: string, body = false): Promise<Detail> {
  const answer = await api(inside.request, ask(entry, { id, query: { body: body ? 'response' : 'none', ...(body ? { maxChars: 20_000 } : {}) } }));
  requireShape(isRecord(answer));
  const pairs = (value: unknown): [string, string][] => isRecord(value) ? Object.entries(value).map(([key, v]) => [key, String(v)]) : [];
  const got = isRecord(answer.responseBody) ? answer.responseBody : undefined;
  return {
    sent: pairs(answer.requestHeaders), received: pairs(answer.responseHeaders), wait: isRecord(answer.timing) ? number(answer.timing.waitMs) : null,
    ...(got ? { body: typeof got.text === 'string' ? got.text : '', type: text(got.mimeType), cut: got.truncated === true } : {}),
  };
}
/** Puts what came back into the browser's files. */
export const keepAnswer = (entry: Entry, id: string) => api(inside.keepBody, tell(entry, { body: 'response' }, id));
export async function saveRequests(entry: Entry) {
  const answer = await download(inside.har, { ...ask(entry), maxBytes: MOST });
  keep(nameOf(entry) + '.har', answer.parts, 'application/json');
}
export const KINDS = ['image', 'font', 'media', 'script'] as const;
export type Kind = typeof KINDS[number];
export interface Rule { id: string; kind: Kind | undefined; prefix: string; action: string; hits: number }
export async function rulesOf(entry: Entry): Promise<Rule[]> {
  const answer = await api(inside.rules, ask(entry));
  requireShape(isRecord(answer));
  return records(answer.rules).map(row => {
    const match = isRecord(row.match) ? row.match : {};
    const types = Array.isArray(match.resourceTypes) ? match.resourceTypes : [];
    const prefix = text(match.urlPrefix) || text(match.url) || text(match.urlPattern);
    return { id: text(row.ruleId), action: text(row.action), hits: natural(row.hits) ? row.hits : 0, prefix,
      kind: row.action === 'block' && !prefix && types.length === 1 ? KINDS.find(kind => kind === types[0]) : undefined };
  });
}
export const blockKind = (entry: Entry, kind: Kind) => api(inside.addRule, tell(entry, { block: [kind] }));
export const blockAddress = (entry: Entry, urlPrefix: string) => api(inside.addRule, tell(entry, { rules: [{ action: 'block', match: { urlPrefix } }] }));
export const endRule = (entry: Entry, id: string) => api(inside.endRule, ask(entry, { id }));
export const endRules = (entry: Entry) => api(inside.endRules, ask(entry));
/** What a connection can be. The numbers are the ones developer tools use for a phone. */
export const LINKS = {
  normal: { reset: true },
  fast: { offline: false, latencyMs: 150, downloadKbps: 1600, uploadKbps: 750 },
  slow: { offline: false, latencyMs: 400, downloadKbps: 400, uploadKbps: 400 },
  offline: { offline: true },
} as const;
export type Link = keyof typeof LINKS;
export async function linkOf(entry: Entry): Promise<Link | 'other'> {
  const answer = await api(inside.conditions, ask(entry));
  requireShape(isRecord(answer) && isRecord(answer.instance));
  const { offline, latencyMs, downloadKbps } = answer.instance;
  if (offline === true) return 'offline';
  if (!latencyMs && !downloadKbps) return 'normal';
  return (['fast', 'slow'] as const).find(id => LINKS[id].latencyMs === latencyMs && LINKS[id].downloadKbps === downloadKbps) ?? 'other';
}
export const setLink = (entry: Entry, link: Link) => api(inside.setConditions, tell(entry, LINKS[link]));

// Speed
export const METRICS = ['largestContentfulPaint', 'firstContentfulPaint', 'timeToFirstByte', 'totalBlockingTime', 'cumulativeLayoutShift', 'interactionToNextPaint'] as const;
export type Metric = typeof METRICS[number];
export type Rating = 'good' | 'needs-improvement' | 'poor';
export interface Speed { site: string; rows: { id: Metric; value: number | null; rating: Rating | undefined }[]; requests: number | null; bytes: number | null; slowest: { site: string; path: string; ms: number }[] }
export async function speedOf(entry: Entry, again?: 'plain' | 'phone'): Promise<Speed> {
  const answer = await api(inside.speed, ask(entry, again ? { query: { reload: true, ...(again === 'phone' ? { cpuSlowdown: 4 } : {}) } } : {}));
  requireShape(isRecord(answer) && isRecord(answer.metrics));
  const metrics = answer.metrics;
  const requests = isRecord(answer.requests) ? answer.requests : {};
  return {
    site: siteOf(answer.url), requests: number(requests.count), bytes: number(requests.transferBytes),
    rows: METRICS.map(id => {
      const row = isRecord(metrics[id]) ? metrics[id] : {};
      return { id, value: number(row.value), rating: (['good', 'needs-improvement', 'poor'] as const).find(r => r === row.rating) };
    }),
    slowest: Array.isArray(requests.slowest) ? records(requests.slowest).slice(0, 3).map(row => ({ site: siteOf(row.url), path: pathOf(row.url), ms: Math.round(number(row.durationMs) ?? 0) })) : [],
  };
}

// CAPTCHAs, files, history
export interface Watch { on: boolean; now: number }
export async function watchOf(entry: Entry): Promise<Watch> {
  const answer = await api(inside.challenges, ask(entry));
  requireShape(isRecord(answer));
  return { on: answer.onChallenge === 'handoff', now: records(answer.challenges).filter(row => row.interactive === true).length };
}
export const setWatch = (entry: Entry, on: boolean) => api(inside.watch, tell(entry, { onChallenge: on ? 'handoff' : 'off' }));
export const clearHistory = (entry: Entry) => api(inside.clearHistory, { target: targetOf(entry), index: entry.index, query: { start: false } });
export const endFile = (entry: Entry, id: string) => api(inside.endFile, ask(entry, { id }));
/** The words of a PDF the browser holds, saved as a text file. False when it has none (a scan). */
export async function savePdfText(entry: Entry, file: { id: string; name: string }): Promise<boolean> {
  const answer = await api(inside.pdfText, tell(entry, { artifactId: file.id }));
  requireShape(isRecord(answer));
  const words = records(answer.pages).map(page => text(page.text)).join('\n').trim();
  if (words) keep(file.name.replace(/\.pdf$/i, '') + '.txt', [words], 'text/plain');
  return !!words;
}
