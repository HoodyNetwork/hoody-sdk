// A paid subserver on hold whose start did not complete (fixture paidHeld: fra-7, delete_at null, no change running),
// on a phone (390, touch: the shared coarse page), in each of the 12 languages. Its state pill is one line (the kit pill
// does not wrap) and the panel's card clips what passes its edge, so the words must fit: in the Subscriptions row (list
// rows on a phone, the state on the row's first line, beside the plan) and in the server panel's Renewal and billing
// facts, the whole pill is inside its row or card and its text inside the pill.
import { expect, type Locator } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';
import ar from './strings.ar.json';
import de from './strings.de.json';
import en from './strings.en.json';
import es from './strings.es.json';
import fr from './strings.fr.json';
import id from './strings.id.json';
import it from './strings.it.json';
import ja from './strings.ja.json';
import ko from './strings.ko.json';
import ptBR from './strings.pt-BR.json';
import tr from './strings.tr.json';
import zhHans from './strings.zh-Hans.json';

const LANGS: Array<[string, string]> = [
  ['ar', ar['sub.stResumeFailed']],
  ['de', de['sub.stResumeFailed']],
  ['en', en['sub.stResumeFailed']],
  ['es', es['sub.stResumeFailed']],
  ['fr', fr['sub.stResumeFailed']],
  ['id', id['sub.stResumeFailed']],
  ['it', it['sub.stResumeFailed']],
  ['ja', ja['sub.stResumeFailed']],
  ['ko', ko['sub.stResumeFailed']],
  ['pt-BR', ptBR['sub.stResumeFailed']],
  ['tr', tr['sub.stResumeFailed']],
  ['zh-Hans', zhHans['sub.stResumeFailed']],
];

/** The pill's box against its own text and against every ancestor up to `stop` that cuts what overflows it. */
async function fits(pill: Locator, stop: string) {
  return pill.evaluate((el, stopSel) => {
    const r = el.getBoundingClientRect();
    const cut: string[] = [];
    for (let p = el.parentElement; p && !p.matches(stopSel); p = p.parentElement) {
      const o = getComputedStyle(p);
      if (o.overflowX === 'visible' && o.overflow === 'visible') continue;
      const b = p.getBoundingClientRect();
      if (r.left < b.left - 0.5 || r.right > b.right + 0.5) cut.push(`${p.tagName}.${p.className}`);
    }
    return { textInside: el.scrollWidth <= el.clientWidth + 1, inView: r.left >= 0 && r.right <= window.innerWidth, cut };
  }, stop);
}

test.describe('a paid hold at 390', () => {
  for (const [lang, words] of LANGS) {
    test(`@paidhold ${lang}: its state fits, in the Subscriptions list and in the server panel`, async ({ hubPageCoarse: page }) => {
      test.setTimeout(90_000);
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
      // ?lang= on the Hub's address chooses the language for this load (public/auth/fouc.js).
      await page.goto(hubUrl('/computers/servers', { state: 'paidHeld' }).replace('/?', `/?lang=${lang}&`));
      await page.locator('#hub-main').waitFor();
      const row = page.getByRole('row').filter({ hasText: words });
      await expect(row).toHaveCount(1, { timeout: 30_000 });
      const listPill = row.getByText(words, { exact: true });
      // Polled: the panel slides in, so a pill is read once it has come to rest.
      await expect.poll(() => fits(listPill, 'table'), { timeout: 10_000 }).toEqual({ textInside: true, inView: true, cut: [] });
      // A list row: the state on the first line, beside the plan's title (their boxes share a band), not under it.
      const plan = await row.getByText('Medium', { exact: true }).boundingBox();
      const pill = await listPill.boundingBox();
      expect(plan && pill && pill.y < plan.y + plan.height && pill.y + pill.height > plan.y).toBe(true);
      await row.click();
      const panelPill = page.getByRole('dialog', { name: 'Bright Lynx' }).getByText(words, { exact: true });
      await expect(panelPill).toBeVisible({ timeout: 30_000 });
      await expect.poll(() => fits(panelPill, '[role="dialog"]'), { timeout: 10_000 }).toEqual({ textInside: true, inView: true, cut: [] });
    });
  }
});
