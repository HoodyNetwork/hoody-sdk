import { WORLD_NOW, answers, boardFixtureRoute, buyerFixtures, computerStatsRoute, containersRoute, defineFixtures, fixtureWorld, isRecord, portAddress, reply } from '@core';
import { routes } from './data';
import { insideReplies } from './inside/sample';
import { startRoutes } from './inside/start';
import { changeRoute } from './inside/started';
import { stillRoute } from './stills';

const when = (minutes: number) => new Date(WORLD_NOW + minutes * 60000).toISOString();
const recordingId = 'rec_' + 'b'.repeat(48);
const artifactId = 'art_' + 'c'.repeat(32);
const handoffId = 'hof_' + 'a'.repeat(48);
const timeline = '{"events":[]}';
type Mode = 'running' | 'stopped' | 'captcha' | 'pending' | 'error' | 'loading';
interface Script { mode: Mode; urls?: string[]; minutes?: number; name?: string; kept?: boolean; firefox?: boolean; bare?: boolean; agents?: number; unused?: number; approval?: boolean; /** Left out: none. 'old': a program that does not say. */ proxy?: string; /** What was chosen when it started, beside the proxy. */ chosen?: Record<string, unknown> }
function sessions(of: (computer: string) => Script) {
  return fixtureWorld.computers.flatMap(computer => replies(of(computer.name)).map((rule): ReturnType<typeof reply> => ({
    ...rule, when: req => req.target?.container.id === computer.id,
  })));
}
const same = (mode: Mode) => sessions(() => ({ mode }));
/** The default sample, a small farm: two wait for the person, four are in use (one without a display), one is free, one computer is off. */
const WORLD: Readonly<Record<string, Script>> = {
  dune: { mode: 'running', urls: ['https://docs.hoody.com/'], minutes: 48, name: 'docs-check', agents: 1, proxy: 'socks5://fra1.proxy.example:1080' },
  ember: { mode: 'captcha', urls: ['https://github.com/'], minutes: 7, name: 'issue-triage', approval: true },
  fjord: { mode: 'running', urls: ['https://duckduckgo.com/'], minutes: 95, name: 'link-check', unused: 34 * 60 },  harbor: { mode: 'running', urls: ['https://feeds.example.org/'], minutes: 60 * 9, name: 'news-reader', bare: true, agents: 1, proxy: 'http://203.0.113.24:8080' },
  atlas: { mode: 'running', urls: ['https://github.com/octo-lab/paint-server', 'https://docs.hoody.com/', 'https://hoody.com/'], minutes: 192, name: 'release-notes', kept: true, agents: 1, proxy: 'socks5://sgp1.proxy.example:1080',
    chosen: { locale: 'de-DE', timezoneId: 'Europe/Berlin', colorScheme: 'dark', allowedOrigins: ['https://docs.hoody.com', 'https://github.com', 'https://hoody.com'] } },
  borealis: { mode: 'captcha', urls: ['https://example.org/'], minutes: 12, name: 'price-check' },
  granite: { mode: 'running', urls: ['https://status.example.org/'], minutes: 60 * 52, name: 'error-watch', firefox: true, kept: true, agents: 0 },
};
/** Memory in use and in all, in GB. One computer is nearly full. */
const MEMORY: Readonly<Record<string, readonly [number, number]>> = { atlas: [5.1, 8], borealis: [2.2, 4], dune: [3.4, 8], ember: [3.6, 4], fjord: [1.9, 4], granite: [6.2, 16], harbor: [1.4, 4] };
const memoryReply = reply(computerStatsRoute, req => {
  const computer = fixtureWorld.computers.find(c => req.path.includes(c.id));
  const [usage, total] = MEMORY[computer?.name ?? ''] ?? [1, 4];
  return answers.ok({ data: { memory: { usage: Math.round(usage * 1024 ** 3), total: total * 1024 ** 3 } } });
});
// Computer colours are API data the page shows, not Hub colours.
const COLOURS: Readonly<Record<string, string>> = { atlas: '#3B82F6', borealis: '#f59e0b', cedar: '#14b8a6', dune: '#84cc16', ember: '#EF4444', fjord: '#10B981', granite: '#f97316', harbor: '#64748b' };
const everyComputer = reply(containersRoute, () => answers.ok({ data: { computers: fixtureWorld.computers.map(c => ({ ...c, ...(WORLD[c.name] ? { status: 'running' } : {}), color: COLOURS[c.name] })) } }));
/** The picture "Save picture" saves in the sample: a plain page with the address on it. Null where nothing can be drawn (tests). */
function samplePicture(url: string): Uint8Array | null {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.fillStyle = 'white';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.fillStyle = 'black';
  pen.font = '600 40px sans-serif';
  pen.fillText(url, 64, 112);
  return Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1] ?? ''), c => c.charCodeAt(0));
}
function replies({ mode, urls = ['https://hoody.com/', 'about:blank'], minutes = 15, name = '', kept = false, firefox = false, bare = false, agents, unused, approval = false, proxy, chosen = {} }: Script): ReturnType<typeof reply>[] {
  let start: Record<string, unknown> = { ...chosen, ...(proxy && proxy !== 'old' ? { proxy: { server: proxy, bypass: null, hasAuth: true } } : {}) };
  const again = () => {
    held = recording = recorded = false;
    generation = generation.endsWith('f') ? 'gen_1234567890abcde0' : 'gen_1234567890abcdef';
    active = 1;
    tabs = [{ id: 1, url: 'about:blank' }];
    return answers.ok({ meta: { instanceGeneration: generation } });
  };
  let running = mode !== 'stopped';
  let generation = 'gen_1234567890abcdef';
  let active = 1;
  let next = urls.length + 1;
  let tabs = urls.map((url, i) => ({ id: i + 1, url }));
  let recording = false;
  let recorded = false;
  let held = mode === 'captcha';
  const handoff = () => ({
    handoffId, tabId: active, reason: approval ? 'approval' : 'verification', private: true, expiresAt: when(10), remainingSec: 600,
    ...(mode === 'captcha' && !approval ? { challengeId: 'ch_' + generation + ':1' } : {}),
  });
  const record = () => ({ instanceGeneration: generation, mode: 'events', recordingId, state: recording ? 'active' : 'stopped', eventCount: 0 });
  return [
    reply(routes.status, ({ target }) => mode === 'error' ? answers.refused(503, 'UNAVAILABLE') : answers.ok({
      state: running ? 'running' : 'stopped', routed: true, attached: false, instanceGeneration: running ? generation : null,
      tabs: running ? tabs.length : 0, browserName: running ? firefox ? 'firefox' : 'chromium' : null, uptimeSec: running ? minutes * 60 : null,
      headless: running ? bare : null, handoff: held ? handoff() : null,
      ...(running && (agents !== undefined || unused !== undefined) ? {
        idle: { maxIdleMinutes: 60, held: unused === undefined, cdpClients: agents ?? 0, remainingSec: unused === undefined ? null : 3600 - unused },
      } : {}),
      cdpUrl: running && !firefox && target ? portAddress(target.project, target.container, 1, 'cdp') : null,
    }, mode === 'loading' ? 60000 : 0)),
    reply(routes.metadata, () => answers.ok({ instanceGeneration: generation, sessionName: name, browserFullVersion: firefox ? '146.0.1' : '143.0.7499.40', checkpointId: kept ? 'cp_' + 'd'.repeat(32) : null,
      ...(proxy === 'old' ? {} : { proxy: null, headless: bare, browserName: firefox ? 'firefox' : 'chromium', ...start,
        optionSources: { allowedOrigins: 'default', ...Object.fromEntries(Object.keys(start).map(key => [key, 'explicit'])) } }) })),
    reply(routes.tabs, () => answers.ok(tabs.map(tab => ({ ...tab, isActive: active === tab.id })))),
    reply(routes.open, ({ body }) => {
      active = next++;
      tabs.push({ id: active, url: isRecord(body) && typeof body.url === 'string' ? body.url : 'about:blank' });
      return answers.ok({ instanceGeneration: generation, tabId: active, created: true });
    }),
    reply(routes.activate, ({ body }) => {
      if (isRecord(body) && typeof body.tabId === 'number') active = body.tabId;
      return answers.ok({ instanceGeneration: generation, tabId: active, isActive: true });
    }),
    reply(routes.visit, ({ body }) => {
      const url = isRecord(body) && typeof body.url === 'string' ? body.url : 'about:blank';
      tabs = tabs.map(tab => tab.id === active ? { ...tab, url } : tab);
      return answers.ok({ instanceGeneration: generation, tabId: active, url });
    }),
    reply(routes.move, () => answers.ok({ instanceGeneration: generation, tabId: active, navigated: true })),
    reply(routes.close, () => {
      const closed = active;
      tabs = tabs.filter(t => t.id !== closed);
      active = tabs[0]?.id ?? 1;
      return answers.ok({ closed, remaining: tabs.length });
    }),
    reply(routes.stop, () => {
      if (mode === 'pending') return answers.lost();
      running = false;
      held = recording = recorded = false;
      return answers.ok({ meta: { instanceGeneration: generation } });
    }),
    reply(routes.restart, again),
    reply(changeRoute, ({ body }) => {
      const { expectedGeneration: _run, unset, proxyServer, showBrowser, ...set } = isRecord(body) ? body : {};
      const gone = Array.isArray(unset) ? unset.map(key => key === 'proxyServer' ? 'proxy' : key) : [];
      start = { ...Object.fromEntries(Object.entries(start).filter(([key]) => !gone.includes(key))), ...set, ...(proxyServer ? { proxy: { server: proxyServer, bypass: null, hasAuth: false } } : {}) };
      if (typeof showBrowser === 'boolean') bare = !showBrowser;
      return again();
    }),
    reply(routes.take, () => {
      held = true;
      return answers.ok({ ...handoff(), instanceGeneration: generation, state: 'ready' });
    }),
    reply(routes.give, () => {
      held = false;
      return answers.ok({ ...handoff(), instanceGeneration: generation, state: 'completed' });
    }),
    reply(routes.handoff, () => answers.ok({ ...handoff(), instanceGeneration: generation, state: held ? 'ready' : 'completed' })),
    reply(routes.clear, answers.ok({ cleared: true })),
    reply(routes.storage, answers.ok({ cookies: [], origins: [] })),
    reply(routes.copy, answers.ok({ cookiesAdded: 0, originsWritten: 0, localStorageItemsWritten: 0 })),
    reply(routes.record, () => { recording = true; return answers.ok(record()); }),
    reply(routes.recording, () => answers.ok(record())),
    reply(routes.finish, () => { recording = false; recorded = true; return answers.ok(record()); }),
    reply(routes.files, () => answers.ok({ instanceGeneration: generation, count: recorded ? 1 : 0,
      artifacts: recorded ? [{ artifactId, state: 'ready', name: 'events.json', size: timeline.length, expiresAt: when(30) }] : [] })),
    reply(routes.file, answers.bytes(new TextEncoder().encode(timeline), 'application/json')),
    reply(routes.picture, () => {
      const shot = samplePicture(tabs.find(tab => tab.id === active)?.url ?? '');
      return shot ? answers.bytes(shot, 'image/png') : answers.refused(409, 'TAB_BUSY');
    }),
    // The tiles keep their drawn pages.
    reply(stillRoute, answers.refused(409, 'TAB_BUSY')),
    reply(routes.console, answers.ok({ logs: [{ type: 'info', timestamp: when(-3), text: 'Queue restored, 3 jobs' }, { type: 'error', timestamp: when(-2), text: 'GET /api/repos/paint-server/traffic 403' }] })),
    ...insideReplies(() => generation, firefox),
    reply(routes.history, () => answers.ok({ entries: tabs.map((tab, i) => ({ timestamp: when(-3 - i * 7), url: tab.url, title: ['Release 2.4.0', 'Connect to a browser', 'Hoody'][i % 3] })) })),
    reply(boardFixtureRoute('browser', 'GET', '/api/v1/browser/devtools-url'), answers.refused(404, 'NOT_FOUND')),
    reply(startRoutes.preview, ({ query }) => answers.ok({ valid: true, warnings: [], effective: { engine: query.browser ?? 'chromium', locale: query.locale ?? null, timezoneId: query.timezoneId ?? null, proxy: query.proxyServer ? { server: query.proxyServer } : null } })),
    reply(startRoutes.profiles, answers.ok({ defaultId: 'default', truncated: false, fingerprints: [
      { id: 'default', description: null, summary: { viewport: { width: 1920, height: 1080 } } }, { id: 'kiosk-1080p', description: null, summary: { viewport: { width: 1920, height: 1080 }, locale: 'en-US' } }] })),
    reply(startRoutes.previewLimited, ({ query }) => answers.ok({ valid: true, warnings: [], effective: { engine: 'chromium', locale: query.locale ?? null, timezoneId: query.timezoneId ?? null, proxy: query.proxyServer ? { server: query.proxyServer } : null } })),
    ...[startRoutes.begin, startRoutes.beginLimited].map(route => reply(route, () => {
      running = true;
      return answers.ok({ instanceGeneration: generation, browserName: 'chromium' });
    })),
    reply(boardFixtureRoute('browser', 'GET', '/api/v1/browser/start'), () => {
      running = true;
      return answers.ok({ instanceGeneration: generation, browserName: 'chromium' });
    }),
  ];
}
export default defineFixtures({
  default: 'many',
  states: {
    many: [everyComputer, memoryReply, ...sessions(name => WORLD[name] ?? { mode: 'stopped' })],
    one: same('running'), headless: sessions(() => ({ mode: 'running', bare: true })), stopped: same('stopped'), captcha: same('captcha'), pending: same('pending'),
    error: same('error'), loading: same('loading'),
    empty: [reply(containersRoute, answers.ok({ data: { computers: [] } }))],
    eligible: buyerFixtures('eligible'),
  },
});
