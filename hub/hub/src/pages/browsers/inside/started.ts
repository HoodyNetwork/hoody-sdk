// What a running browser was started with, as it says itself (its metadata), and the restart that changes it.
// Only what somebody chose counts: the program names where each option came from.
import { api, defineRoute, isRecord } from '@core';
import { check, type Entry } from '../data';
import { generationOf, requireShape, targetOf, validIndex } from '../logic';
import { ALLOW, hiding, sitesOnly, type More } from './start';

export interface StartedWith {
  more: More;
  /** Its proxy has a name and password. They are never told, and stay until the proxy changes. */
  login: boolean;
  /** Its proxy has a list of sites that go past it. It belongs to that proxy, never to the next one. */
  bypass: boolean;
  /** What else its limit on sites lets through (data:, chrome:): no site to show, kept when the list changes. */
  onlyMore: readonly string[];
  /** It has a proxy whose address is not to be shown. */
  hidden: boolean;
  /** Everything it may do without asking, also what this page has no box for. */
  permits: readonly string[];
  /** How many more options were chosen (by an agent, on a Board) that this page has no field for. */
  others: number;
  /** The program knows the limit on sites. */
  limits: boolean;
}
/** Options with a field here, or that every start of ours sets: the size of the window, the display, the kept sign-ins. */
const KNOWN = new Set(['browser', 'stealth', 'display', 'showBrowser', 'viewport', 'launchArguments', 'checkpointId', 'fingerprintId', 'locale', 'timezoneId', 'proxy',
  'isMobile', 'hasTouch', 'colorScheme', 'forcedColors', 'reducedMotion', 'permissions', 'webrtcPolicy', 'defaultMotion', 'allowedOrigins']);
const LOOK = [['dark', 'colorScheme', 'dark'], ['contrast', 'forcedColors', 'active'], ['calm', 'reducedMotion', 'reduce']] as const;
const HIDES: readonly unknown[] = ['disable_non_proxied_udp', 'default_public_interface_only'];
const strings = (value: unknown) => Array.isArray(value) ? value.filter((row): row is string => typeof row === 'string') : [];

export function startedOf(value: unknown): StartedWith | undefined {
  if (!isRecord(value) || !isRecord(value.optionSources)) return undefined;
  const from = value.optionSources;
  const chose = (key: string) => from[key] === 'explicit';
  const text = (key: string, option = key) => { const it = value[key]; return chose(option) && typeof it === 'string' ? it : ''; };
  const server = chose('proxy') && isRecord(value.proxy) && typeof value.proxy.server === 'string' ? value.proxy.server : '';
  // The ids in an address of one's own computer never show.
  const hidden = /[a-f\d]{24}/i.test(server);
  const looks = LOOK.filter(([, key, on]) => chose(key) && value[key] === on);
  const permits = chose('permissions') ? strings(value.permissions) : [];
  const hides = chose('webrtcPolicy') && HIDES.includes(value.webrtcPolicy);
  const limit = chose('allowedOrigins') ? strings(value.allowedOrigins) : [];
  const sites = limit.filter(site => /^https?:/.test(site)), onlyMore = limit.filter(site => !sites.includes(site));
  const others = Object.entries(from).filter(([key, who]) => who === 'userProfile' || (who === 'explicit' && !KNOWN.has(key))).length
    + LOOK.filter(([, key]) => chose(key)).length - Math.min(1, looks.length)
    + permits.filter(id => !ALLOW.some(row => row === id)).length
    + Number(chose('webrtcPolicy') && !hides) + onlyMore.length;
  return {
    login: !!server && isRecord(value.proxy) && value.proxy.hasAuth === true, bypass: !!server && isRecord(value.proxy) && !!value.proxy.bypass, onlyMore, hidden, permits, others, limits: 'allowedOrigins' in from,
    more: {
      engine: value.browserName === 'firefox' ? 'firefox' : 'chromium',
      profile: text('fingerprintId'), locale: text('locale'), zone: text('timezoneId'), proxy: hidden ? '' : server,
      phone: chose('isMobile') && value.isMobile === true,
      look: looks[0]?.[0] ?? 'usual',
      allow: ALLOW.filter(id => permits.includes(id)),
      // A name without a dot keeps its https://, as sitesOnly takes it.
      only: sites.map(site => site.replace(/^https:\/\/(?=[^/]*\.)/, '')).join('\n'),
      hideAddress: hides, natural: value.defaultMotion === 'smooth', display: value.headless !== true,
    },
  };
}

/** What the restart sets and what it clears. Everything that stays the same is not named, so the browser keeps it as it is,
 *  a proxy's password and an agent's own options with it. */
export function changeOf(was: StartedWith, to: More): { set: Record<string, unknown>; unset: string[] } {
  const set: Record<string, unknown> = {}, unset: string[] = [], old = was.more;
  const text = (key: string, before: string, now: string) => {
    if (now.trim() === before) return;
    if (now.trim()) set[key] = now.trim(); else unset.push(key);
  };
  text('fingerprintId', old.profile, to.profile);
  text('locale', old.locale, to.locale);
  text('timezoneId', old.zone, to.zone);
  text('proxyServer', old.proxy, to.proxy);
  // A new proxy never gets the name and password of the one before, nor its list of sites that go past it.
  if (set.proxyServer && was.login) unset.push('proxyUsername', 'proxyPassword');
  if (set.proxyServer && was.bypass) unset.push('proxyBypass');
  if (to.phone !== old.phone) {
    if (to.phone) Object.assign(set, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    else { set.noViewport = true; unset.push('isMobile', 'hasTouch'); }
  }
  if (to.look !== old.look) for (const [look, key, on] of LOOK) {
    if (look === to.look) set[key] = on; else if (look === old.look) unset.push(key);
  }
  if (to.allow.join() !== old.allow.join()) {
    const all = [...was.permits.filter(id => !ALLOW.some(row => row === id)), ...to.allow];
    if (all.length) set.permissions = all; else unset.push('permissions');
  }
  if (to.only.trim() !== old.only) {
    const only = to.only.trim() ? sitesOnly(to.only) : null;
    if (only) set.allowedOrigins = [...only, ...was.onlyMore]; else unset.push('allowedOrigins');
  }
  const through = to.proxy || (was.hidden ? 'hidden' : '');
  if (to.hideAddress && (!old.hideAddress || hiding(to.proxy) !== hiding(old.proxy))) set.webrtcPolicy = hiding(through);
  else if (!to.hideAddress && old.hideAddress) unset.push('webrtcPolicy');
  if (to.natural !== old.natural) { if (to.natural) set.defaultMotion = 'smooth'; else unset.push('defaultMotion'); }
  if (to.display !== old.display) set.showBrowser = to.display;
  return { set, unset };
}
export const isSame = ({ set, unset }: ReturnType<typeof changeOf>) => !unset.length && !Object.keys(set).length;

export const changeRoute = defineRoute<unknown, Record<string, unknown>>({
  scope: 'kit', kit: 'browser', index: validIndex, secret: true, method: 'POST', path: '/api/v1/browser/restart', query: ['start'], timeoutMs: 660_000,
  body: ['expectedGeneration', 'unset', 'fingerprintId', 'locale', 'timezoneId', 'proxyServer', 'viewport', 'noViewport', 'isMobile', 'hasTouch', 'colorScheme', 'forcedColors', 'reducedMotion', 'permissions', 'allowedOrigins', 'webrtcPolicy', 'defaultMotion', 'showBrowser'],
  codes: ['VALIDATION_ERROR', 'INSTANCE_CHANGED', 'CHECKPOINT_IN_USE', 'DISPLAY_UNAVAILABLE', 'NOT_SUPPORTED', 'TIMEOUT'],
  guard: ({ body, query }) => query.start === 'false' && isRecord(body) && generationOf(body.expectedGeneration),
});
export async function startAgain(entry: Entry, was: StartedWith, to: More) {
  const { set, unset } = changeOf(was, to);
  const generation = entry.session?.generation;
  requireShape(generation);
  try {
    await api(changeRoute, { target: targetOf(entry), index: entry.index, recovers: true, query: { start: false }, body: { expectedGeneration: generation, ...set, ...(unset.length ? { unset } : {}) } });
  } finally {
    // Also after a refusal: some options only the new browser can check, and then the old one is gone.
    await check(entry);
  }
}
