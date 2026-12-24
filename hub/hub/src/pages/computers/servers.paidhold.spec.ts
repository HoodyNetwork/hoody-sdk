// A paid subserver on hold whose start did not complete (fixture paidHeld: fra-7, delete_at null, no change running),
// on a phone (390, touch; a page of its own, not the shared coarse one: it uses a toolbar helper), in each of the 12 languages. The Servers list opens as cards on a phone
// as everywhere (Cards or List, shared by the machine lists: parts/machinesView.ts). A server card (parts/servers/
// ServerCard.tsx: an article named by the server, drawn by the kit CutFrame) shows the state in its billing band, under
// the identity block (name, place, plan) and above the size block. The card's face clips what passes it (CutFrame's
// clip-path, with overflow left visible) and the panel what passes its edge, so the words must fit on both axes: the
// whole pill inside its band and its card, its text inside the pill, in the server card and in the server panel's
// Renewal and billing section. In English and Arabic the List presentation is checked too: a List row stacks place,
// size, machines and billing (parts/ServersView.tsx), so the state sits in the last block, under the others and above
// the renewal line. The panel opens through the row's own open control (on a touch screen the chevron named "Open
// server details for …"), never a click on a row that holds other controls.
import { expect, type Locator, type Page } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';
import { choosePresentation } from '@app/e2e-toolbar';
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

const TABLES: Array<[string, Record<string, string>]> = [['ar', ar], ['de', de], ['en', en], ['es', es], ['fr', fr], ['id', id], ['it', it], ['ja', ja], ['ko', ko], ['pt-BR', ptBR], ['tr', tr], ['zh-Hans', zhHans]];
const say = (table: Record<string, string>, key: string): string => {
  const v = table[key];
  if (!v) throw new Error(`no ${key} in a language table`);
  return v;
};
const SERVER = 'Bright Lynx';
const FITS = { drawn: true, textInside: true, inView: true, cut: [], hit: '' };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** The open control's name in a language: its template with the server's name, bare or inside one pair of direction
 *  isolates (an opening LRI, RLI or FSI and its PDI: kit/strings.ts isolateLatin). */
const openName = (tpl: string) => new RegExp(`^${tpl.split('{{name}}').map(esc).join(`(?:${esc(SERVER)}|[\\u2066-\\u2068]${esc(SERVER)}\\u2069)`)}$`);
/** A line made of `tpl` with a date in it: a regular expression source (flag u) whose `date` group must then hold a
 *  decimal digit in any script and no unfilled placeholder (see listPlace). */
const dated = (tpl: string) => `^${tpl.split('{{date}}').map(esc).join('(?<date>.+?)')}$`;

/** The pill brought into view, then: drawn (a box both ways, not hidden, not transparent: checkVisibility with opacity
 *  and CSS visibility, which reads the ancestors too); its text inside its box (no scroll overflow either way, exactly);
 *  its box against every ancestor up to `stop` that clips what passes it (an overflow other than visible, or a
 *  clip-path, by its box), each on both axes; and hit where its text is drawn (`hit`: a clip-path's own shape, such as
 *  CutFrame's cut corners, or anything drawn over it takes the point), each piece of its text drawn and not
 *  transparent. */
async function fits(pill: Locator, stop: string) {
  await pill.scrollIntoViewIfNeeded();
  return pill.evaluate((el, stopSel) => {
    // Hit at points across each line of its text (1 px in from each end, a quarter, the middle and three quarters
    // across; 12%, 30%, half, 70% and 88% down the line, so a clip of a line's top or bottom part takes one): the topmost element
    // at each is `e` or inside it. Then every element holding a piece of the text is drawn and inked: a hidden or
    // transparent child lets a point fall through to `e`, which contains itself. (A cover with pointer-events none is
    // not seen: hit testing skips it.)
    const alpha = (c: string) => {
      const m = /rgba?\(([^)]*)\)/.exec(c);
      const p = m ? m[1]!.split(/[\s,/]+/).filter(Boolean) : [];
      return p.length > 3 ? parseFloat(p[3]!) : 1;
    };
    const hit = (e: Element) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const lines = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
      if (!lines.length) return 'no text drawn';
      for (const q of lines)
        for (const x of [q.left + 1, q.left + q.width * 0.25, (q.left + q.right) / 2, q.left + q.width * 0.75, q.right - 1])
          for (const y of [0.12, 0.3, 0.5, 0.7, 0.88].map((f) => q.top + q.height * f)) {
            const top = document.elementFromPoint(x, y);
            if (!top || !e.contains(top)) return `at ${Math.round(x)},${Math.round(y)}: ${top ? `${top.tagName}.${top.getAttribute('class')}` : 'outside the window'}`;
          }
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const h = n.parentElement;
        if (!h || !(n.textContent ?? '').trim()) continue;
        const cs = getComputedStyle(h);
        if (!h.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return `${h.tagName}.${h.getAttribute('class')}: its text hidden`;
        if (alpha(cs.color) === 0 || alpha(cs.webkitTextFillColor) === 0) return `${h.tagName}.${h.getAttribute('class')}: its text transparent`;
      }
      return '';
    };
    const r = el.getBoundingClientRect();
    const cut: string[] = [];
    for (let p = el.parentElement; p && !p.matches(stopSel); p = p.parentElement) {
      const o = getComputedStyle(p);
      const clips = o.clipPath !== 'none';
      const x = clips || o.overflowX !== 'visible';
      const y = clips || o.overflowY !== 'visible';
      if (!x && !y) continue;
      const b = p.getBoundingClientRect();
      if (x && (r.left < b.left - 0.5 || r.right > b.right + 0.5)) cut.push(`${p.tagName}.${p.className} (across)`);
      if (y && (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5)) cut.push(`${p.tagName}.${p.className} (down)`);
    }
    return {
      drawn: r.width > 0 && r.height > 0 && el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }),
      textInside: el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight,
      inView: r.left >= 0 && r.right <= window.innerWidth && r.top >= 0 && r.bottom <= window.innerHeight,
      cut,
      hit: hit(el),
    };
  }, stop);
}

/** The state pill against its card's blocks (the card's face holds identity, billing, size, … in that order). */
async function cardPlace(pill: Locator, name: string) {
  return pill.evaluate((el, server) => {
    const face = el.closest('article')?.firstElementChild;
    const band = face ? [...face.children].find((c) => c.contains(el)) : undefined;
    const before = band?.previousElementSibling;
    const after = band?.nextElementSibling;
    if (!face || !band || !before || !after) return { missing: 'no card face, or no block before and after the pill\'s band' };
    const within = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    const [p, b, f] = [el.getBoundingClientRect(), band.getBoundingClientRect(), face.getBoundingClientRect()];
    return {
      identity: (before.textContent ?? '').includes(server),
      size: (after.textContent ?? '').includes('vCPU'),
      pillInBand: within(p, b),
      bandInCard: within(b, f),
      underIdentity: p.top >= before.getBoundingClientRect().bottom - 0.5,
      aboveSize: p.bottom <= after.getBoundingClientRect().top + 0.5,
    };
  }, name);
}
const IN_CARD = { identity: true, size: true, pillInBand: true, bandInCard: true, underIdentity: true, aboveSize: true };

/** The state pill in a List row (parts/ServersView.tsx `.compact`: place, size, machines, then the billing block, which
 *  carries `data-attention` on a server that needs the person, as a paid hold does: parts/servers/ServerCard.tsx
 *  Billing). The pill's billing block is found from the pill itself and must be in the pill's own row and the last
 *  block of its stack; exactly one block before it is the size block (its vCPU words), and every block before it is
 *  drawn and ends above the pill. The billing block holds the whole pill and the row the whole block. Its one renewal
 *  line (`ends`: "Ends <date>" in the page's language, the date holding a digit) is drawn (a box both ways, not hidden,
 *  not transparent) with its text inside its own box (no scroll overflow either way), inside the block, cut by no
 *  ancestor up to the row (by box), hit where its text is drawn (a clip-path's own shape or a cover takes the point),
 *  and under the pill. The renewal is brought to the middle of the window first, then everything is read. */
async function listPlace(pill: Locator, ends: string) {
  return pill.evaluate((el, endsSrc) => {
    // The row: a table row, by element or by role (DataTable sets the role where its display is not a table's).
    const row = el.closest('tr, [role="row"]');
    if (!row) return { missing: 'no row around the pill' };
    // The billing block: inside the row, never the row itself (contains() holds for the node itself), and in a stack of
    // the row's own (its parent inside the row, not the row).
    const band = el.closest('[data-attention]');
    if (!band || band === row || !row.contains(band) || !band.parentElement || band.parentElement === row || !row.contains(band.parentElement)) return { missing: 'no billing block (data-attention) around the pill, inside its own row' };
    const within = (a: DOMRect, b: DOMRect) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 && a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
    // Hit at points across each line of its text (as fits(): five across, five down), then every element
    // holding a piece of the text drawn and inked.
    const alpha = (c: string) => {
      const m = /rgba?\(([^)]*)\)/.exec(c);
      const p = m ? m[1]!.split(/[\s,/]+/).filter(Boolean) : [];
      return p.length > 3 ? parseFloat(p[3]!) : 1;
    };
    const hit = (e: Element) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      const lines = [...range.getClientRects()].filter((q) => q.width > 0 && q.height > 0);
      if (!lines.length) return 'no text drawn';
      for (const q of lines)
        for (const x of [q.left + 1, q.left + q.width * 0.25, (q.left + q.right) / 2, q.left + q.width * 0.75, q.right - 1])
          for (const y of [0.12, 0.3, 0.5, 0.7, 0.88].map((f) => q.top + q.height * f)) {
            const top = document.elementFromPoint(x, y);
            if (!top || !e.contains(top)) return `at ${Math.round(x)},${Math.round(y)}: ${top ? `${top.tagName}.${top.getAttribute('class')}` : 'outside the window'}`;
          }
      const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const h = n.parentElement;
        if (!h || !(n.textContent ?? '').trim()) continue;
        const cs = getComputedStyle(h);
        if (!h.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return `${h.tagName}.${h.getAttribute('class')}: its text hidden`;
        if (alpha(cs.color) === 0 || alpha(cs.webkitTextFillColor) === 0) return `${h.tagName}.${h.getAttribute('class')}: its text transparent`;
      }
      return '';
    };
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    };
    /** No ancestor from `e` up to the row that clips (an overflow other than visible, or a clip-path) cuts its box. */
    const unclipped = (e: Element) => {
      const r = e.getBoundingClientRect();
      for (let a = e.parentElement; a && a !== row.parentElement; a = a.parentElement) {
        const o = getComputedStyle(a);
        const clips = o.clipPath !== 'none';
        const b = a.getBoundingClientRect();
        if ((clips || o.overflowX !== 'visible') && (r.left < b.left - 0.5 || r.right > b.right + 0.5)) return false;
        if ((clips || o.overflowY !== 'visible') && (r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5)) return false;
      }
      return true;
    };
    // The renewal line: the innermost elements of the block whose whole text is the dated line with a real date.
    const re = new RegExp(endsSrc, 'u');
    const lineOf = (e: Element) => {
      const date = re.exec((e.textContent ?? '').trim())?.groups?.date;
      return !!date && /\p{Nd}/u.test(date) && !/\{\{|\}\}/.test(date);
    };
    const renewals = [...band.querySelectorAll('*')].filter((e) => lineOf(e) && ![...e.children].some(lineOf));
    const line = renewals.length === 1 ? renewals[0]! : null;
    line?.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const [p, b] = [el.getBoundingClientRect(), band.getBoundingClientRect()];
    const earlier: Element[] = [];
    for (let s = band.previousElementSibling; s; s = s.previousElementSibling) earlier.push(s);
    const sizes = earlier.filter((s) => (s.textContent ?? '').includes('vCPU'));
    const r = line?.getBoundingClientRect();
    return {
      last: band === band.parentElement.lastElementChild,
      sizeBlock: sizes.length === 1 && shown(sizes[0]!),
      underEarlier: earlier.length > 0 && earlier.every((s) => shown(s) && s.getBoundingClientRect().bottom <= p.top + 0.5),
      renewals: renewals.length,
      renewalShown: !!line && shown(line) && line.scrollWidth <= line.clientWidth && line.scrollHeight <= line.clientHeight && unclipped(line),
      renewalHit: line ? hit(line) : 'no renewal line',
      renewalUnder: !!line && !!r && within(r, b) && r.top >= p.bottom - 0.5,
      pillInBand: within(p, b),
      bandInRow: within(b, row.getBoundingClientRect()),
    };
  }, ends);
}
const IN_LIST = { last: true, sizeBlock: true, underEarlier: true, renewals: 1, renewalShown: true, renewalHit: '', renewalUnder: true, pillInBand: true, bandInRow: true };

/** The Servers list in `lang`, the language checked on the page itself (a load that fell back to English is no check). */
async function openIn(page: Page, lang: string) {
  // ?lang= on the address chooses the language for this load: the fixtures Hub keeps it in the address (vite.config.mts
  // drops the served page's fouc.js block) and app/lang-start.ts reads it at boot. A translation that misses the boot's
  // wait (app/lang-boot.ts WAIT_MS: a cold dev server under load) draws the page in English by design and the next load
  // tries again: up to three loads, then the language is asserted. A goto to the address the page is already on only
  // moves to its hash (the same document, no new boot), so a retry reloads; first it gives the late translation up to
  // 10 s to finish arriving (the network at rest; a best effort, the assertion below is the check).
  for (let load = 0; load < 3; load++) {
    if (load === 0) await page.goto(hubUrl('/computers/servers', { state: 'paidHeld' }).replace('/?', `/?lang=${lang}&`));
    else {
      await page.waitForLoadState('networkidle', { timeout: 10_000 }).catch(() => undefined);
      await page.reload();
    }
    await page.locator('#hub-main').waitFor();
    if ((await page.evaluate(() => document.documentElement.lang)) === lang) break;
  }
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
}

test.describe('a paid hold at 390', () => {
  test.use({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
  for (const [lang, table] of TABLES) {
    const words = say(table, 'sub.stResumeFailed');
    const list = lang === 'en' || lang === 'ar';
    test(`@paidhold ${lang}: its state fits, in the server card${list ? ', in the list' : ''} and in the server panel`, async ({ page }) => {
      // Three times the configured test time (90 s on the Hub's 30 s), five with the List's two more loads.
      test.setTimeout(test.info().timeout * (list ? 5 : 3));
      expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
      await openIn(page, lang);
      const row = page.getByRole('row').filter({ hasText: SERVER }).filter({ hasText: words });
      await expect(row).toHaveCount(1, { timeout: 30_000 });
      const card = row.getByRole('article', { name: SERVER });
      const cardPill = card.getByText(words, { exact: true });
      await expect(cardPill).toBeVisible();
      // Polled: a pill is read once the list has come to rest.
      await expect.poll(() => fits(cardPill, 'table'), { timeout: 10_000 }).toEqual(FITS);
      // The state in its band, under the identity block and above the size block, so it is read before the details.
      expect(await cardPlace(cardPill, SERVER)).toEqual(IN_CARD);
      if (list) {
        // The List presentation (a choice the page keeps; the switch is named in English, so it is chosen there).
        await openIn(page, 'en');
        await choosePresentation(page.locator('#hub-main'), 'list');
        await openIn(page, lang);
        await expect(row).toHaveCount(1, { timeout: 30_000 });
        await expect(row.getByRole('article')).toHaveCount(0);
        const listPill = row.getByText(words, { exact: true });
        await expect(listPill).toBeVisible();
        await expect.poll(() => fits(listPill, 'table'), { timeout: 10_000 }).toEqual(FITS);
        expect(await listPlace(listPill, dated(say(table, 'sub.stops')))).toEqual(IN_LIST);
      }
      await row.getByRole('button', { name: openName(say(table, 'srv.sub.open')) }).click();
      const panelPill = page.getByRole('dialog', { name: SERVER }).locator('#server-billing').getByText(words, { exact: true });
      await expect(panelPill).toBeVisible({ timeout: 30_000 });
      // Polled: the panel slides in, so a pill is read once it has come to rest.
      await expect.poll(() => fits(panelPill, '[role="dialog"]'), { timeout: 10_000 }).toEqual(FITS);
    });
  }
});
