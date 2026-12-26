// Playwright helper: opens the sample Hub with one of the person's own themes KEPT and on, not as a preview. The theme goes
// the Hub's own way (core/hubThemes.ts keepTheme, startUsingTheme) into the sample vault, which lasts as long as the tab
// (core/fixtures.ts), and is then drawn after a load. The Hub draws a kept theme only with __HUB_DESIGNER__ on: switchOn.
import type { Page } from '@playwright/test';
import type { Place } from '@kit/theme/v3/draft';
import { gotoHub, hubUrl, type GotoOptions } from './e2e';

export interface KeptOpen extends GotoOptions {
  /** `home` (as set): the theme that is on, in place of Home. `screen` or `beside`: a dashboard of its own, opened. */
  place?: Place;
  /** Added to the page's address, as `fxrealm`. */
  search?: Readonly<Record<string, string>>;
}

/** Turns the designer switch on for every later load of `page`. The dev server sets its defines on globalThis before the
 *  Hub's code runs; the empty setter keeps that write from turning it off again. No build is changed. */
export const switchOn = (page: Page): Promise<unknown> =>
  page.addInitScript(() => { Object.defineProperty(globalThis, '__HUB_DESIGNER__', { get: () => true, set: () => undefined, configurable: true }); });

/** Keeps `design` (a whole document or a short one, as an agent writes it) and opens it after a load, with the switch on.
 *  Answers its id. */
export async function gotoKept(page: Page, design: object, { place = 'home', search = {}, ...opts }: KeptOpen = {}): Promise<string> {
  await switchOn(page);
  await gotoHub(page, '/home', opts);
  const id = await page.evaluate(async ([doc, where]) => {
    // This runs in the page, so each import names the dev server's address of the file, which TypeScript cannot resolve.
    // @ts-expect-error an address of the dev server
    const { completeDocument } = await import('/src/kit/theme/v3/short.ts');
    // @ts-expect-error an address of the dev server
    const { readProposal } = await import('/src/kit/theme/v3/read.ts');
    // @ts-expect-error an address of the dev server
    const { keepTheme, startUsingTheme } = await import('/src/core/hubThemes.ts');
    const read = readProposal(JSON.stringify(completeDocument(doc)));
    if (!read.ok) throw new Error(`the design is refused: ${read.code} ${read.path}`);
    const kept = await keepTheme({ name: 'Kept', place: where, draft: false, document: read.canonical, connections: {} });
    if (!kept.ok) throw new Error(`not kept: ${kept.why}`);
    const on = await startUsingTheme(kept.id);
    if (!on.ok) throw new Error(`kept, but not on: ${on.why}`);
    return kept.id as string;
  }, [design, place] as const);
  const url = new URL(hubUrl(place === 'home' ? '/home' : `/dashboards/${id}`, opts));
  // The sample account carries no theme unless the address says so (core/fixture-boot.ts), and then none of its own is drawn.
  url.searchParams.set('ready-theme', 'full');
  for (const [name, value] of Object.entries(search)) url.searchParams.set(name, value);
  // The address differs from the first one only behind the "#" at times, which alone would load nothing.
  await page.goto('about:blank');
  await page.goto(url.href);
  await page.locator('#hub-main').waitFor();
  if (place !== 'home') await showKept(page);
  return id;
}

/** After each load of a dashboard's page: its samples stand in for the person's own dashboards (pages/dashboards/fixtures.ts),
 *  so the store of the kept ones is put back. */
export const showKept = (page: Page): Promise<void> =>
  page.evaluate(async () => {
    // @ts-expect-error an address of the dev server
    const { provideDashboards } = await import('/src/core/dashboards.ts');
    // @ts-expect-error an address of the dev server
    const { createDashboardStore } = await import('/src/shell/myDashboards.ts');
    provideDashboards(createDashboardStore());
  });
