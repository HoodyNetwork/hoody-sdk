// The catalogues measured from the code (not estimated).
//
// Two paths, both measure the page manifests, shell/nav.ts and kit/icons.tsx in memory and check the group label keys
// in all 12 locales:
//   default             reads only: the COMMITTED catalogue.gen.json (what catalogue.ts imports) must equal what the
//                       code measures now, so a new page, nav entry, icon or Home card cannot leave the reader and
//                       FULL stale; and it is runtime data with ids only. Nothing is written.
//   U0_WRITE_OUT=1      also WRITES catalogue.gen.json and measure.out.json beside this file. Run it alone first after
//                       a page, nav or icon change (the other v3 tests import the file it writes), then commit both.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit';
import { ICON_NAMES } from '../../icons';
import { NAV_PLACE } from '../../../shell/nav';
import { discoverPages } from '../../../app/pages';
import { homeCards, isRows } from '../../../pages/home/parts/contributions';
import { ORDER as WEB_WIDGET_ORDER } from '../../../pages/home/widgets/store';
import { HOME_CARD_ORDER } from './catalogue';
import { buildFull } from './documents';

const WRITE = process.env.U0_WRITE_OUT === '1';
const SRC = join(import.meta.dirname, '..', '..', '..');
const GEN = join(import.meta.dirname, 'catalogue.gen.json');
const LOCALES = ['en', 'ar', 'de', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'] as const;
const mods = import.meta.glob('../../../pages/*/page.ts') as Record<string, () => Promise<{ default: PageManifest }>>;

const bytes = (v: unknown) => Buffer.byteLength(JSON.stringify(v), 'utf8');
function strings(dir: string, loc: string): Record<string, unknown> {
  const f = join(dir, `strings.${loc}.json`);
  return existsSync(f) ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, unknown>) : {};
}

/** The runtime catalogue data: ids only, no label texts (the label corpus in 12 locales is megabytes; it stays
 *  test-only data in text.test.ts). */
function checkRuntime(text: string): void {
  const out = JSON.parse(text) as Record<string, unknown[]>;
  expect(Object.keys(out).sort()).toEqual(['commandDestinations', 'destinations', 'iconNames', 'labelKeys', 'nav', 'navIconsUsed', 'pageIds', 'pageStatus', 'widgets']);
  expect(out.nav!.length).toBeGreaterThan(10);
  expect(Buffer.byteLength(text, 'utf8')).toBeLessThan(64 * 1024);
  expect(text).not.toContain('"corpus"');
}

let measured: Promise<{ text: string; sizes: Record<string, number> }> | null = null;
/** The catalogue as the code says it now (once per run). */
function measure() {
  return (measured ??= (async () => {
    // Only pages the Hub has: one that app/pages.ts leaves out is no destination of a theme.
    const has = new Set(discoverPages().pages.map((p) => p.id));
    const pages = (await Promise.all(Object.entries(mods).map(async ([p, load]) => ({ dir: join(SRC, 'pages', p.split('/')[4]!), m: (await load()).default }))))
      .filter((x) => x.m.id !== 'demo' && has.has(x.m.id))
      .sort((a, b) => a.m.id.localeCompare(b.m.id));
    const nav = pages
      .filter((x) => x.m.nav)
      .map((x) => ({ id: x.m.id, group: NAV_PLACE[x.m.id]?.group ?? x.m.nav!.group, order: NAV_PLACE[x.m.id]?.order ?? x.m.nav!.order, icon: x.m.nav!.icon, labelKey: `${x.m.id}:${x.m.nav!.label}` }))
      .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
    const cmdDest = pages.flatMap((x) => (x.m.commands ?? []).filter((c) => c.to).map((c) => ({ id: `${x.m.id}.${c.id}`, labelKey: `${x.m.id}:${c.label}`, to: c.to!, icon: (c as { icon?: string }).icon ?? null })));
    // A quiet row under Needs you is no card a theme could place.
    const widgets = pages.flatMap((x) => (x.m.widgets ?? []).filter((w) => !isRows({ pageId: x.m.id, id: w.id })).map((w) => ({ page: x.m.id, id: w.id, size: w.size, order: w.order })));
    // The false-positive corpus (every label text in 12 locales) is NOT written here: text.test.ts builds it in memory
    // from the strings files, so the runtime JSON carries ids only.

    // The sidebar's group labels (Sidebar.tsx:241-243,348): checked to exist in every locale. `shell:nav.group.build`
    // names the dynamic build label (buildOn with the computer's name, or buildNone).
    const nav12 = LOCALES.map((l) => strings(join(SRC, 'shell', 'navigation'), l));
    const shell12 = LOCALES.map((l) => strings(join(SRC, 'shell'), l));
    for (const s of nav12) for (const k of ['workspace', 'help']) expect(typeof s[k]).toBe('string');
    for (const s of shell12) for (const k of ['nav.group.account', 'nav.group.buildOn', 'nav.group.buildNone']) expect(typeof s[k]).toBe('string');
    const groupLabelKeys = ['shell-navigation:workspace', 'shell:nav.group.build', 'shell:nav.group.account', 'shell-navigation:help'];
    const destinations = { nav: nav.map((n) => n.id), commands: cmdDest.map((c) => c.id) };
    const labelKeys = [...nav.map((n) => n.labelKey), ...cmdDest.map((c) => c.labelKey), ...groupLabelKeys];
    const navIconsUsed = [...new Set([...nav.map((n) => n.icon), ...cmdDest.flatMap((c) => (c.icon ? [c.icon] : []))])].sort();
    const out = {
      pageIds: pages.map((x) => x.m.id),
      pageStatus: Object.fromEntries(pages.map((x) => [x.m.id, x.m.status])),
      nav,
      commandDestinations: cmdDest,
      widgets,
      destinations,
      labelKeys,
      navIconsUsed,
      iconNames: ICON_NAMES,
    };
    const text = JSON.stringify(out);
    const sizes = {
      runtimeJsonBytes: Buffer.byteLength(text, 'utf8'),
      pages: out.pageIds.length,
      navEntries: nav.length,
      commandDestinations: cmdDest.length,
      destinationIds: destinations.nav.length + destinations.commands.length,
      destinationIdsBytes: bytes([...destinations.nav, ...destinations.commands]),
      labelKeys: labelKeys.length,
      labelKeysBytes: bytes(labelKeys),
      navIconsUsed: navIconsUsed.length,
      navIconsUsedBytes: bytes(navIconsUsed),
      iconNames: ICON_NAMES.length,
      iconNamesBytes: bytes(ICON_NAMES),
      widgets: widgets.length,
    };
    return { text, sizes };
  })());
}

describe('catalogue measure', () => {
  it('the committed catalogue.gen.json is runtime data with ids only', () => {
    checkRuntime(readFileSync(GEN, 'utf8'));
  });

  it('the committed catalogue.gen.json is what the code measures now (reads only)', async () => {
    const { text } = await measure();
    checkRuntime(text);
    expect(JSON.parse(readFileSync(GEN, 'utf8'))).toEqual(JSON.parse(text));
  }, 120_000);

  it("FULL's Home cards are in today's draw order: by the manifests' and Home's own orders, then by key", async () => {
    const { text } = await measure();
    const widgets = (JSON.parse(text) as { widgets: { page: string; id: string; order: number }[] }).widgets;
    const own = homeCards({ actions: true, realms: true, keys: true }, (k) => k);
    for (const c of own) expect(c.order, c.id).toBe(HOME_CARD_ORDER[c.id]);
    expect(HOME_CARD_ORDER['url-widgets']).toBe(WEB_WIDGET_ORDER);
    const want = [
      ...widgets.map((w) => ({ block: `home.w-${w.page}-${w.id}`, order: w.order, key: `${w.page}:${w.id}` })),
      ...Object.entries(HOME_CARD_ORDER).map(([id, order]) => ({ block: `home.${id}`, order, key: `home:${id}` })),
    ]
      .sort((a, b) => a.order - b.order)
      .map((x) => x.block);
    // No two cards share an order, so the key tie-break (home/logic.ts arrange) never decides the order drawn.
    const orders = [...widgets.map((w) => w.order), ...Object.values(HOME_CARD_ORDER)];
    expect(new Set(orders).size).toBe(orders.length);
    const full = buildFull() as { layout: { pages: { home: { views: { main: { dashboard: { slots: { cards: { block: string }[] } } } } } } } };
    expect(full.layout.pages.home.views.main.dashboard.slots.cards.map((x) => x.block)).toEqual(['home.install', ...want]);
    expect(want.slice(0, 3)).toEqual(['home.w-computers-your-computer', 'home.actions', 'home.w-bots-bots']);
  }, 120_000);

  it.runIf(WRITE)('writes catalogue.gen.json and measure.out.json (U0_WRITE_OUT=1 only)', async () => {
    const { text, sizes } = await measure();
    checkRuntime(text);
    writeFileSync(GEN, text);
    writeFileSync(join(import.meta.dirname, 'measure.out.json'), JSON.stringify(sizes, null, 1));
  }, 120_000);
});
