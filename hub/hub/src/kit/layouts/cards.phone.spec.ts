import { expect, type Page } from '@playwright/test';
import { gotoHub, hubUrl, test } from '@app/e2e';

const cards = '#hub-main section[data-acts]';
const languages = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];

async function settled(page: Page) {
  await expect(page.locator(`${cards} > header h2`).first()).toBeVisible();
  await expect(page.locator(`${cards} [data-skeleton]`)).toHaveCount(0);
  await page.evaluate(async () => { await document.fonts.ready; });
  let previous = '';
  await expect.poll(async () => {
    const boxes = await page.locator(cards).evaluateAll((els) => els.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect();
      return [x, y, width, height, el.textContent, el.querySelector('[data-parts]')?.scrollHeight];
    }));
    const current = JSON.stringify(boxes);
    const stable = boxes.length > 0 && current === previous;
    previous = current;
    return stable;
  }).toBe(true);
}

async function openPhone(page: Page, width: number, lang: string) {
  await page.setViewportSize({ width, height: 844 });
  const url = new URL(hubUrl('/home'));
  url.searchParams.set('lang', lang);
  await page.goto(url.href);
  await settled(page);
}

for (const width of [360, 390]) {
  for (const lang of ['de', 'fr', 'en']) {
    test(`Home at ${width} by touch (${lang}) keeps every control inside its card and scrolls only the page`, async ({ hubPageCoarse: page }) => {
      await openPhone(page, width, lang);
      const problems = await page.locator(cards).evaluateAll((els) => {
        const out: string[] = [];
        for (const card of els) {
          const title = card.querySelector('h2')?.textContent;
          const box = card.getBoundingClientRect();
          for (const el of card.querySelectorAll('*:not(textarea, iframe, frame)')) {
            const style = getComputedStyle(el);
            if (el.parentElement === card && el.hasAttribute('data-parts') &&
                (style.overflow !== 'visible' || style.scrollbarGutter !== 'auto')) {
              out.push(`${title}: body overflow ${style.overflow}, scrollbar gutter ${style.scrollbarGutter}`);
            }
            if (/^(auto|scroll)$/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1) {
              out.push(`${title}: ${el.className} scrolls ${el.scrollHeight - el.clientHeight}px`);
            }
            if (!el.matches('a[href], button, [role="link"], [role="button"]') || !el.getClientRects().length) continue;
            const r = el.getBoundingClientRect();
            if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) {
              out.push(`${title}: ${el.getAttribute('aria-label') ?? el.textContent} outside the card`);
            }
          }
        }
        return out;
      });
      expect(problems).toEqual([]);
    });
  }
}

for (const lang of languages) {
  test(`Home at 360 by touch (${lang}) shows every heading clear of View all`, async ({ hubPageCoarse: page }) => {
    await openPhone(page, 360, lang);
    const result = await page.locator(cards).evaluateAll((els) => {
      const out: string[] = [];
      let links = 0;
      const range = document.createRange();
      const words = (node: Node) => {
        range.selectNodeContents(node);
        return range.getBoundingClientRect();
      };
      for (const card of els) {
        for (const title of card.querySelectorAll(':scope > header h2')) {
          // The head's own link; its first part holds the words, the second the arrow. A build shortens class names.
          const link = card.querySelector(':scope > header > a[href] > span');
          const label = link && words(link);
          if (label) links++;
          // Start at each text node so a span inside the heading cannot silently clip its own words.
          const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT);
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!node.textContent?.trim()) continue;
            const r = words(node);
            for (let parent = node.parentElement; parent; parent = parent.parentElement) {
              const style = getComputedStyle(parent);
              const box = parent.getBoundingClientRect();
              const x = box.left + parent.clientLeft, y = box.top + parent.clientTop;
              if ((style.overflowX !== 'visible' && (r.left < x - 0.5 || r.right > x + parent.clientWidth + 0.5)) ||
                  (style.overflowY !== 'visible' && (r.top < y - 0.5 || r.bottom > y + parent.clientHeight + 0.5))) {
                out.push(`${node.textContent} cut by ${parent.className}`);
              }
              if (parent === card) break;
            }
            if (label && r.right > label.left && r.left < label.right && r.bottom > label.top && r.top < label.bottom) {
              out.push(`${node.textContent} overlaps ${link?.textContent}`);
            }
          }
        }
      }
      return { out, links };
    });
    expect(result.links).toBeGreaterThan(0);
    expect(result.out).toEqual([]);
  });
}

test('a full card body still stops at 360 px with a mouse at 1440', async ({ hubPage: page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await gotoHub(page, '/home');
  await settled(page);
  const bodies = page.locator(`${cards} > header + [data-parts]`);
  // Only cards with the plain cap: a list of rows and a card asked to be tall have rules of their own.
  const full = () => bodies.evaluateAll((els) => els.map((el) => ({
    holds: el.scrollHeight, height: el.clientHeight, cap: getComputedStyle(el).maxHeight, overflow: getComputedStyle(el).overflowY,
  })).filter((x) => x.cap === '360px' && x.holds >= 360).map(({ height, cap, overflow }) => ({ height, cap, overflow })));
  if (!(await full()).length) {
    await page.goto('about:blank');
    await gotoHub(page, '/_kit?tab=layouts');
    await settled(page);
    if (!(await full()).length) {
      // Give a short sample enough content to reach the cap without changing the body's own styles.
      await bodies.first().evaluate((body) => {
        const block = document.createElement('div');
        block.style.blockSize = '400px';
        body.append(block);
      });
      await settled(page);
    }
  }
  await expect.poll(full).toContainEqual({ height: 360, cap: '360px', overflow: 'auto' });
});
