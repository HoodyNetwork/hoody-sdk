// The options under "More" in New browsers, how they are sent, and the answer to "What will start". The Board's own start
// (board/parts/browserStart) knows fewer options, so a start with these goes through a route of its own.
// A proxy's password is not among them: it stands in "One with all options", where it is wiped.
import { api, defineRoute, isRecord, outcomeOf } from '@core';
import { requireShape, targetOf, validIndex, type Address, type Machine } from '../logic';

export const LOOKS = ['usual', 'dark', 'contrast', 'calm'] as const;
export const ALLOW = ['geolocation', 'notifications', 'camera', 'microphone', 'clipboard-read'] as const;
export interface More {
  engine: 'chromium' | 'firefox';
  /** Id of a ready identity, '' for the usual one. */
  profile: string;
  locale: string;
  zone: string;
  proxy: string;
  phone: boolean;
  look: typeof LOOKS[number];
  allow: readonly typeof ALLOW[number][];
  /** The only sites it may open, one a line. */
  only: string;
  /** Sites can't learn the computer's own address through WebRTC. */
  hideAddress: boolean;
  /** Agents move and type like a person. */
  natural: boolean;
  display: boolean;
}
export const USUAL: More = { engine: 'chromium', profile: '', locale: '', zone: '', proxy: '', phone: false, look: 'usual', allow: [], only: '', hideAddress: false, natural: false, display: true };
export const changed = (more: More) => (Object.keys(USUAL) as (keyof More)[]).filter(key => key === 'allow' ? more.allow.length > 0 : more[key] !== USUAL[key]).length;

export type MoreFault = 'proxy' | 'only' | 'firefox';
/** The sites as the program wants them: "https://example.com". Null when a line is none, or when there is none at all. A name without a
 *  dot is a slip ("github"), unless it is localhost or written out with its http:// or https://. */
export function sitesOnly(text: string): string[] | null {
  const lines = text.split(/[\s,]+/).filter(Boolean);
  const sites = lines.map(line => {
    try {
      const whole = /^https?:\/\//i.test(line), url = new URL(whole ? line : 'https://' + line);
      return url.username || !(whole || url.hostname === 'localhost' || url.hostname.includes('.')) ? '' : url.origin;
    } catch { return ''; }
  });
  return sites.length > 0 && sites.every(Boolean) && sites.length <= 64 ? [...new Set(sites)] : null;
}
export function moreFault(more: More): MoreFault | undefined {
  if (more.proxy.trim() && !/^(?:https?|socks[45]?|socks5h):\/\/\S+$/i.test(more.proxy.trim())) return 'proxy';
  if (more.only.trim() && !sitesOnly(more.only)) return 'only';
  if (more.engine === 'firefox' && (more.phone || more.only.trim())) return 'firefox';
  return undefined;
}

type Query = Record<string, string | boolean>;
/** The window of a browser and the screen its live picture shows (Small.tsx), in pixels. Without a size Chrome opens a window of about
 *  4080 x 4080: cut off in the live picture, and a page too small to read in the stills (seen on hoody.com). */
export const SCREEN = { width: 1100, height: 823 } as const;
const WINDOW = JSON.stringify([`--window-size=${SCREEN.width},${SCREEN.height}`, '--window-position=0,0']);
/** Only what differs from the usual. A phone has its own page size; otherwise the page follows its window. */
export function moreQuery(more: More, name: string): Query {
  const text = (key: string, value: string): Query => value.trim() ? { [key]: value.trim() } : {};
  return {
    start: true, showBrowser: more.display,
    ...(more.engine === 'firefox' ? { browser: 'firefox' } : { launchArguments: WINDOW }),
    ...text('sessionName', name), ...text('fingerprintId', more.profile), ...text('locale', more.locale), ...text('timezoneId', more.zone), ...text('proxyServer', more.proxy),
    ...(more.phone ? { viewport: JSON.stringify({ width: 390, height: 844 }), isMobile: true, hasTouch: true } : { noViewport: true }),
    ...(more.look === 'dark' ? { colorScheme: 'dark' } : more.look === 'contrast' ? { forcedColors: 'active' } : more.look === 'calm' ? { reducedMotion: 'reduce' } : {}),
    ...(more.allow.length ? { permissions: more.allow.join(',') } : {}),
    ...(more.hideAddress ? { webrtcPolicy: hiding(more.proxy) } : {}),
    ...(more.natural ? { defaultMotion: 'smooth' } : {}),
  };
}
/** How a browser keeps the computer's address from sites: with a proxy nothing may go past it. */
export const hiding = (proxy: string) => proxy.trim() ? 'disable_non_proxied_udp' : 'default_public_interface_only';
/** The limit on sites goes in the body: as text in the address the program refuses the whole start (tried on hoody.com, 30 December). */
const limitOf = (more: More) => { const only = more.only.trim() ? sitesOnly(more.only) : null; return only ? { allowedOrigins: only } : undefined; };

const KEYS = ['launchArguments', 'showBrowser', 'browser', 'sessionName', 'fingerprintId', 'locale', 'timezoneId', 'proxyServer', 'viewport', 'noViewport', 'isMobile', 'hasTouch', 'colorScheme', 'forcedColors', 'reducedMotion', 'permissions', 'webrtcPolicy', 'defaultMotion', 'checkpointId'];
const CODES = ['VALIDATION_ERROR', 'CHECKPOINT_IN_USE', 'DISPLAY_UNAVAILABLE', 'BROWSER_LAUNCH_ERROR', 'INSTANCE_START_TIMEOUT', 'INSTALL_IN_PROGRESS', 'PORT_IN_USE', 'NOT_SUPPORTED', 'TIMEOUT'];
const kit = { scope: 'kit', kit: 'browser', index: validIndex, secret: true } as const;
const base = { ...kit, method: 'GET', framed: false } as const;
const limited = { ...kit, method: 'POST', body: ['allowedOrigins'], codes: CODES } as const;
export const startRoutes = {
  begin: defineRoute({ ...base, path: '/api/v1/browser/start', change: true, query: ['start', ...KEYS], codes: CODES, timeoutMs: 660_000, guard: ({ query }) => query.start === 'true' }),
  beginLimited: defineRoute<unknown, Record<string, unknown>>({ ...limited, path: '/api/v1/browser/start', query: ['start', ...KEYS], timeoutMs: 660_000, guard: ({ query }) => query.start === 'true' }),
  preview: defineRoute({ ...base, path: '/api/v1/browser/launch-preview', query: KEYS, codes: CODES }),
  previewLimited: defineRoute<unknown, Record<string, unknown>>({ ...limited, path: '/api/v1/browser/launch-preview', query: KEYS }),
  profiles: defineRoute({ ...base, path: '/api/v1/browser/fingerprints', query: [] }),
};
/** Starts one browser. `kept`: the saved sign-ins it opens with. */
export async function launch({ computer, index }: Address, more: More, name: string, kept?: string): Promise<void> {
  const at = { target: targetOf({ computer, index }), index, query: { ...moreQuery(more, name), ...(kept ? { checkpointId: kept } : {}) } };
  const body = limitOf(more);
  await (body ? api(startRoutes.beginLimited, { ...at, body }) : api(startRoutes.begin, at));
}
export type Begun = 'started' | { pending: true } | { cause: unknown };
export async function begin(at: Address, more: More, name: string): Promise<Begun> {
  try {
    await launch(at, more, name);
    return 'started';
  } catch (cause) {
    return outcomeOf(cause, true) === 'pending' ? { pending: true } : { cause };
  }
}

export interface Preview { engine: string; version: string; locale: string; zone: string; proxy: string; warnings: string[] }
/** What a start with these would launch. Nothing is started. A number nobody uses is asked, so no running browser answers. */
export async function previewOf(computer: Machine, index: number, more: More): Promise<Preview> {
  const { start: _start, ...query } = moreQuery(more, '');
  const at = { target: targetOf({ computer, index }), index, query };
  const body = limitOf(more);
  const answer = await (body ? api(startRoutes.previewLimited, { ...at, body }) : api(startRoutes.preview, at));
  requireShape(isRecord(answer) && isRecord(answer.effective));
  const e = answer.effective;
  const text = (value: unknown) => typeof value === 'string' ? value : '';
  return { engine: text(e.engine) || text(e.browser), version: text(e.chromiumVersion), locale: text(e.locale), zone: text(e.timezoneId), proxy: isRecord(e.proxy) ? text(e.proxy.server) : '',
    warnings: Array.isArray(answer.warnings) ? answer.warnings.flatMap(row => isRecord(row) && typeof row.code === 'string' && row.code !== 'INSTANCE_RUNNING' ? [text(row.message) || row.code] : []) : [] };
}
export interface Profile { id: string; about: string; usual: boolean }
export async function profilesOn(computer: Machine): Promise<Profile[]> {
  const answer = await api(startRoutes.profiles, { target: targetOf({ computer, index: 1 }), index: 1 });
  requireShape(isRecord(answer) && Array.isArray(answer.fingerprints));
  return answer.fingerprints.flatMap(row => {
    if (!isRecord(row) || typeof row.id !== 'string' || row.error) return [];
    const sum = isRecord(row.summary) ? row.summary : {};
    const size = isRecord(sum.viewport) ? `${String(sum.viewport.width)} × ${String(sum.viewport.height)}` : '';
    return [{ id: row.id, usual: row.id === answer.defaultId, about: typeof row.description === 'string' && row.description ? row.description : [size, sum.locale, sum.timezoneId].filter(Boolean).join(', ') }];
  });
}
