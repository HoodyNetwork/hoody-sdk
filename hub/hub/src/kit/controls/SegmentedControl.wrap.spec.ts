// Playwright: a choice control that measures nothing (neither fullWidth nor fit="content") never cuts a choice. An option
// with no room left on the line goes to the next one, an option longer than the whole track takes more lines, and beside
// other controls the row wraps the whole control before the control breaks its own line. Measured on a copy of the
// gallery's own control with other words: line breaks need a real browser.
import { expect, test, type Page } from '@playwright/test';
import { gotoHub } from '@app/e2e';

const TRACK = '[class*="SegmentedControl-module__track"]:not([class*="__full"], [class*="__content"], [class*="__folder"], [class*="__underline"], [class*="__pricing"]):not(:has([class*="__count"], [data-icon-only]))';

/** The control with these words, in a box this wide, with `beside` px taken by a neighbour in the same wrapping row. */
async function drawn(page: Page, width: number, words: readonly string[], beside = 0) {
  await page.locator(TRACK).first().waitFor({ state: 'attached' }); // reason: any control of this kind is the sample
  return page.evaluate(
    ({ sel, width, words, beside }) => {
      const box = document.createElement('div');
      box.style.cssText = `inline-size: ${width}px; display: flex; flex-wrap: wrap; gap: 8px`;
      const track = document.querySelector(sel)!.cloneNode(true) as HTMLElement;
      const one = track.querySelector('[class*="SegmentedControl-module__segment"]')!;
      track.replaceChildren(
        ...words.map((w) => {
          const segment = one.cloneNode(true) as HTMLElement;
          segment.querySelector('[class*="SegmentedControl-module__label"]')!.textContent = w;
          return segment;
        }),
      );
      if (beside) {
        const other = document.createElement('div');
        other.style.cssText = `flex: none; inline-size: ${beside}px; block-size: 44px`;
        box.append(other);
      }
      box.append(track);
      document.getElementById('hub-main')!.append(box);
      const frame = track.getBoundingClientRect();
      const around = box.getBoundingClientRect();
      const read = {
        inBox: frame.left >= around.left - 0.5 && frame.right <= around.right + 0.5,
        top: Math.round(frame.top - around.top),
        options: [...track.children].map((segment) => {
          const label = segment.querySelector('[class*="SegmentedControl-module__label"]')!;
          const range = document.createRange();
          range.selectNodeContents(label);
          const letters = range.getBoundingClientRect();
          const r = segment.getBoundingClientRect();
          return {
            line: Math.round((r.top - frame.top) / 44),
            // The letters themselves, not the box they are clipped to.
            whole: label.scrollWidth <= label.clientWidth && letters.left >= r.left && letters.right <= r.right && letters.top >= r.top && letters.bottom <= r.bottom,
            inTrack: r.left >= frame.left - 0.5 && r.right <= frame.right + 0.5 && r.bottom <= frame.bottom + 1.5,
            high: Math.round(r.height),
            lines: new Set([...range.getClientRects()].map((q) => Math.round(q.top))).size,
          };
        }),
      };
      box.remove();
      return read;
    },
    { sel: TRACK, width, words, beside },
  );
}

const GERMAN = ['Streng (empfohlen)', 'Weniger streng', 'Aus'];

for (const touch of [true, false])
  test.describe(touch ? 'on a touch screen' : 'with a mouse', () => {
    test.use({ viewport: { width: 900, height: 800 }, hasTouch: touch, isMobile: touch });

    test('with room, all choices stand on one line', async ({ page }) => {
      await gotoHub(page, '/_kit?tab=controls');
      const r = await drawn(page, 600, GERMAN);
      expect(r.options.map((o) => [o.line, o.whole, o.inTrack, o.high])).toEqual(GERMAN.map(() => [0, true, true, 44]));
    });

    test('without room, a choice goes to the next line, whole', async ({ page }) => {
      await gotoHub(page, '/_kit?tab=controls');
      for (const width of [343, 288, 180]) {
        const r = await drawn(page, width, GERMAN);
        expect(r.inBox, `${width}: the control stays in its box`).toBe(true);
        expect(r.options.every((o) => o.whole && o.inTrack && o.high === 44 && o.lines === 1), `${width}: ${JSON.stringify(r.options)}`).toBe(true);
        expect(Math.max(...r.options.map((o) => o.line)), `${width}: it takes a second line`).toBeGreaterThan(0);
      }
    });

    test('a choice longer than the whole control takes more lines, none of its words cut', async ({ page }) => {
      await gotoHub(page, '/_kit?tab=controls');
      const r = await drawn(page, 200, ['Nur mit ausdrücklicher Erlaubnis des Besitzers und nur an Werktagen', 'Aus']);
      expect(r.inBox).toBe(true);
      expect(r.options.every((o) => o.whole && o.inTrack), JSON.stringify(r.options)).toBe(true);
      expect(r.options[0]!.lines).toBeGreaterThan(2);
      expect(r.options[0]!.high).toBeGreaterThan(44);
    });

    test('beside another control, the row wraps the whole control before its choices part', async ({ page }) => {
      await gotoHub(page, '/_kit?tab=controls');
      const r = await drawn(page, 400, GERMAN, 200);
      expect(r.top, 'the control stands under its neighbour').toBeGreaterThanOrEqual(44);
      expect(r.options.map((o) => o.line)).toEqual([0, 0, 0]);
    });

    test('numbered choices on a phone take a new line between words, never inside one', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await gotoHub(page, '/_kit?tab=modelpick&mp=panel');
      const track = page.locator('[class*="SegmentedControl-module__track"]:has([class*="__count"])').first();
      await track.waitFor();
      for (const width of [278, 230, 150]) {
        const r = await track.evaluate(
          (el, { width, words }) => {
            const t = el as HTMLElement;
            t.style.inlineSize = `${width}px`;
            const frame = t.getBoundingClientRect();
            return [...t.children].map((segment, i) => {
              const label = segment.querySelector('[class*="SegmentedControl-module__label"]')!;
              label.textContent = words[i]!;
              const text = label.firstChild!;
              const r = segment.getBoundingClientRect();
              let at = 0;
              const parts = words[i]!.split(' ').map((word) => {
                const range = document.createRange();
                range.setStart(text, at);
                range.setEnd(text, at + word.length);
                at += word.length + 1;
                const q = range.getBoundingClientRect();
                return { rows: range.getClientRects().length, inside: q.left >= r.left && q.right <= r.right };
              });
              return { parts, inTrack: r.left >= frame.left - 0.5 && r.right <= frame.right + 0.5, high: r.height };
            });
          },
          { width, words: ['Bereit', 'Einrichtung nötig', 'Alle'] },
        );
        expect(r).toHaveLength(3);
        expect(r.every((o) => o.inTrack && o.high >= 44 && o.parts.every((q) => q.rows === 1 && q.inside)), `${width}: ${JSON.stringify(r)}`).toBe(true);
      }
    });
  });
