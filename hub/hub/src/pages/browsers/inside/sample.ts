// Sample answers for the windows of an opened browser. Changes hold until the page is loaded again.
import { WORLD_NOW, answers, isRecord, reply } from '@core';
import { inside } from './api';

const when = (seconds: number) => new Date(WORLD_NOW - seconds * 1000).toISOString();
const id = (prefix: string, n: number) => prefix + String(n).padStart(32, '0');
const PAGE = '<html><body><h1>Release 2.4.0</h1><table><tr><th>File</th><th>Change</th></tr><tr><td>src</td><td>Move the queue into its own file</td></tr><tr><td>tests</td><td>Cover the empty queue</td></tr></table></body></html>';
const bytes = (text: string, type: string) => answers.bytes(new TextEncoder().encode(text), type);

export function insideReplies(gen: () => string, firefox: boolean): ReturnType<typeof reply>[] {
  const same = (body: Record<string, unknown>) => answers.ok({ instanceGeneration: gen(), ...body });
  const chromiumOnly = (body: Record<string, unknown>) => firefox ? answers.refused(501, 'NOT_SUPPORTED') : same(body);
  let viewport: unknown = null;
  let rules: { ruleId: string; action: string; match: unknown; hits: number }[] = [];
  let made = 0;
  let link = { offline: false, latencyMs: 0, downloadKbps: 0, uploadKbps: 0 };
  let contexts: { contextId: string; isDefault: boolean; tabIds: number[] }[] = [{ contextId: 'ctx_default', isDefault: true, tabIds: [1] }];
  let kept = [{ checkpointId: id('cp_', 1), browser: 'chromium', inUse: true }, { checkpointId: id('cp_', 2), browser: 'chromium', inUse: false }];
  let watch = 'off';
  const site = 'https://github.com';
  const logs = [
    ['/octo-lab/paint-server', 'document', 200, 212], ['/assets/app.css', 'stylesheet', 200, 38], ['/assets/app.js', 'script', 200, 164], ['/assets/avatar.png', 'image', 200, 71],
    ['/api/repos/paint-server/releases', 'fetch', 200, 96], ['/api/repos/paint-server/traffic', 'fetch', 403, 44], ['/assets/inter.woff2', 'font', 200, 29], ['/events', 'eventsource', 200, null],
  ].map(([path, resourceType, status, durationMs], i) => ({ timestamp: when(60 - i), method: 'GET', url: site + path, status, resourceType, tabId: 1, requestId: 'req_' + (i + 1), state: 'finished', durationMs }));
  const metric = (value: number | null, rating?: string) => ({ value, ...(rating ? { rating } : {}) });
  return [
    reply(inside.report, () => chromiumOnly({ tabId: 1, url: site + '/', values: {
      userAgent: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', platform: 'Linux x86_64', userAgentData: { platform: 'Linux', mobile: false },
      languages: ['en-US', 'en'], timeZone: 'Asia/Singapore', screen: { width: 1920, height: 1080 }, innerWidth: 1440, innerHeight: 900, hardwareConcurrency: 8, deviceMemory: 8, maxTouchPoints: 0,
      webdriver: false, colorScheme: 'light', webglRenderer: 'ANGLE (Google, Vulkan 1.3)',
    } })),
    reply(inside.viewport, () => same({ viewport, source: 'creation', tabs: 1, converged: true })),
    reply(inside.resize, ({ body }) => { viewport = isRecord(body) ? body.viewport : null; return same({ viewport }); }),
    reply(inside.change, () => same({ meta: { instanceGeneration: gen() } })),
    reply(inside.html, () => bytes(PAGE, 'text/html')),
    reply(inside.text, () => bytes('Release 2.4.0', 'text/plain')),
    reply(inside.markdown, () => same({ markdown: '# Release 2.4.0', title: 'Release 2.4.0' })),
    reply(inside.pdf, () => firefox ? answers.refused(501, 'NOT_SUPPORTED') : bytes('%PDF-1.7', 'application/pdf')),
    reply(inside.picture, () => bytes('PNG', 'image/png')),
    reply(inside.pdfText, () => same({ pages: [{ number: 1, text: 'Release 2.4.0' }] })),
    reply(inside.cookies, () => answers.ok({ cookies: [['.github.com', 9], ['docs.hoody.com', 3], ['hoody.com', 2], ['.example.org', 1]].flatMap(([domain, n]) => Array.from({ length: Number(n) }, (_, i) => ({ name: 'c' + i, value: '', domain }))) })),
    reply(inside.bring, ({ body }) => answers.ok({ cookiesAdded: isRecord(body) && Array.isArray(body.cookies) ? body.cookies.length : 0, originsWritten: 0, localStorageItemsWritten: 0 })),
    reply(inside.kept, () => answers.ok({ enabled: true, checkpoints: kept, nextAfterCheckpointId: null })),
    reply(inside.forget, ({ path }) => { kept = kept.filter(row => !path.includes(row.checkpointId)); return answers.ok({ deleted: true }); }),
    reply(inside.separate, () => same({ contexts, maxExtraContexts: 4, slotsInUse: contexts.length - 1 })),
    reply(inside.addSeparate, () => { const contextId = 'ctx_' + ++made; contexts = [...contexts, { contextId, isDefault: false, tabIds: [] }]; return same({ contextId }); }),
    reply(inside.openIn, ({ body }) => { contexts = contexts.map(row => isRecord(body) && row.contextId === body.contextId ? { ...row, tabIds: [...row.tabIds, 90 + made] } : row); return same({ tabId: 90 + made, created: true }); }),
    reply(inside.endSeparate, ({ path }) => { contexts = contexts.filter(row => row.isDefault || !path.endsWith(row.contextId)); return same({ deleted: true, closedTabIds: [] }); }),
    reply(inside.requests, () => same({ logs, count: logs.length, dropped: 0 })),
    reply(inside.har, () => bytes('{"log":{"version":"1.2","entries":[]}}', 'application/json')),
    reply(inside.keepBody, () => same({ artifactId: id('art_', 7) })),
    reply(inside.rules, () => same({ rules, maxRules: 100 })),
    reply(inside.addRule, ({ body }) => {
      const asked = isRecord(body) ? body : {};
      const block = Array.isArray(asked.block) ? asked.block.map(type => ({ resourceTypes: [type] })) : [];
      const own = Array.isArray(asked.rules) ? asked.rules.filter(isRecord).map(rule => rule.match) : [];
      rules = [...rules, ...[...block, ...own].map(match => ({ ruleId: 'rule_' + ++made, action: 'block', match, hits: 0 }))];
      return same({ rules });
    }),
    reply(inside.endRules, () => { rules = []; return same({ deleted: 1 }); }),
    reply(inside.endRule, ({ path }) => { rules = rules.filter(rule => !path.endsWith(rule.ruleId)); return same({ deleted: true }); }),
    reply(inside.conditions, () => same({ instance: link, contexts: [], pending: { tabIds: [], others: 0 } })),
    reply(inside.setConditions, ({ body }) => {
      link = isRecord(body) && body.reset === true ? { offline: false, latencyMs: 0, downloadKbps: 0, uploadKbps: 0 } : { ...link, ...(isRecord(body) ? body : {}) };
      return same({ instance: link, contexts: [] });
    }),
    reply(inside.speed, () => same({ url: site + '/', metrics: {
      timeToFirstByte: metric(212, 'good'), firstContentfulPaint: metric(840, 'good'), largestContentfulPaint: metric(2900, 'needs-improvement'), totalBlockingTime: metric(690, 'poor'),
      cumulativeLayoutShift: metric(0.02, 'good'), interactionToNextPaint: metric(null),
    }, requests: { count: 34, transferBytes: 1_840_000, slowest: [{ url: site + '/assets/app.js', durationMs: 164 }, { url: site + '/api/repos/paint-server/releases', durationMs: 96 }] } })),
    reply(inside.challenges, () => chromiumOnly({ onChallenge: watch, challenges: [] })),
    reply(inside.watch, ({ body }) => { watch = isRecord(body) && typeof body.onChallenge === 'string' ? body.onChallenge : 'off'; return same({ onChallenge: watch }); }),
    reply(inside.clearHistory, () => answers.ok({ deleted: 3 })),
    reply(inside.endFile, () => same({ deleted: true })),
    // Last: its address also fits the ones above.
    reply(inside.request, ({ query }) => same({ requestHeaders: { accept: 'text/html', cookie: '***' }, responseHeaders: { 'content-type': 'application/json', 'set-cookie': '***' }, timing: { waitMs: 88 },
      ...(query.body === 'response' ? { responseBody: { mimeType: 'application/json', text: '{\n  "tag": "2.4.0",\n  "draft": false\n}', truncated: false, exact: true } } : {}) })),
  ];
}
