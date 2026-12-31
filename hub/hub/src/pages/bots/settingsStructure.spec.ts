// Playwright: every section of the Bot settings drawer (a kit Section: title and one description) draws whole at
// phone and desktop widths: its title and description are visible, nothing runs past the drawer's edge or is cut by a clipping box,
// Helpers has all its fields in view, whole, and the old address of Advanced shows the settings for programs.
import { expect, type Locator } from '@playwright/test';
import { gotoHub, noSideScroll, test } from '@app/e2e';
import strings from './strings.en.json';

const BASE = '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

/** The text lines and controls inside `box` that run past its left or right edge, or are wider than a clipping ancestor (the rendered text, from the element up). */
async function cutIn(box: Locator): Promise<string[]> {
  return box.evaluate((root) => {
    const edge = root.getBoundingClientRect();
    const out: string[] = [];
    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (/^(button|a|li|p|span|code|dt|dd|h[1-6])$/i.test(el.tagName) && (r.right > edge.right + 1 || r.left < edge.left - 1)) out.push(`past edge ${(el.textContent ?? '').trim().slice(0, 40)}`);
      if (el.tagName === 'TEXTAREA' || el.tagName === 'OPTION') continue; // a field's own value scrolls inside the field
      if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? '').trim() !== '')) continue;
      const range = document.createRange();
      let left = Infinity;
      let right = -Infinity;
      for (const n of Array.from(el.childNodes)) {
        if (n.nodeType !== 3 || (n.textContent ?? '').trim() === '') continue;
        range.selectNodeContents(n);
        const rr = range.getBoundingClientRect();
        left = Math.min(left, rr.left);
        right = Math.max(right, rr.right);
      }
      for (let a: HTMLElement | null = el; a && a !== root; a = a.parentElement) {
        const ar = a.getBoundingClientRect();
        if (ar.width <= 4 || ar.height <= 4 || !/hidden|clip/.test(getComputedStyle(a).overflowX)) continue;
        if (getComputedStyle(a).textOverflow === 'ellipsis') continue;
        if (right > ar.right + 1 || left < ar.left - 1) out.push(`clipped ${(el.textContent ?? '').trim().slice(0, 40)}`);
      }
    }
    return out;
  });
}

const SECTIONS: Array<[string, string, string, string]> = [
  ['model', 'bot-set-model', 'model.title', 'model.explainer'],
  ['behaviour', 'bot-set-behaviour', 'behaviour.title', 'behaviour.desc'],
  ['workers', 'bot-set-workers', 'workers.title', 'workers.desc'],
  ['guardrails', 'bot-set-guard', 'guard.title', 'guard.desc'],
  ['voice', 'bot-set-voice', 'voice.title', 'voice.desc'],
  ['files', 'bot-set-files', 'files.title', 'files.settingsHelp'],
];

for (const width of [320, 390, 768, 1350]) {
  test.describe(`Bot settings at ${width}px`, () => {
    test.beforeEach(async ({ hubPage }) => {
      await hubPage.setViewportSize({ width, height: 900 });
    });

    for (const [section, id, title, desc] of SECTIONS) {
      test(`${section}: the section's title and description show whole, nothing past the drawer's edge`, async ({ hubPage: page }) => {
        await gotoHub(page, `${BASE}&settings=${section}`, section === 'workers' ? { state: 'workersRouting' } : section === 'files' ? { state: 'botFiles' } : undefined);
        const dlg = page.getByRole('dialog');
        const box = dlg.locator(`#${id}`);
        await expect(box.getByRole('heading', { name: strings[title as keyof typeof strings], exact: true })).toBeVisible();
        await expect(box.getByText(strings[desc as keyof typeof strings])).toBeVisible();
        expect(await cutIn(box)).toEqual([]);
        await noSideScroll(page);
      });
    }

    test('the fields at the end of the rows share one right edge', async ({ hubPage: page }) => {
      await gotoHub(page, `${BASE}&settings=workers`, { state: 'workersRouting' });
      const box = page.getByRole('dialog').locator('#bot-set-workers');
      await expect(box.getByRole('button', { name: new RegExp(`${strings['routing.mode']}$`) })).toBeVisible();
      const ends = await box.evaluate((root) => Array.from(root.querySelectorAll<HTMLElement>('[data-sg-row] [data-field-control], [data-sg-control]')).map((e) => Math.round(e.getBoundingClientRect().right)));
      expect(ends.length).toBeGreaterThan(5);
      expect(Math.max(...ends) - Math.min(...ends)).toBeLessThanOrEqual(2);
    });

    test('the old address of Advanced: the settings for programs are open and in view', async ({ hubPage: page }) => {
      await gotoHub(page, `${BASE}&settings=advanced`);
      const box = page.getByRole('dialog').locator('#bot-set-behaviour');
      await expect(box.getByRole('switch', { name: strings['program.async'] })).toBeInViewport();
      expect(await cutIn(box)).toEqual([]);
      await noSideScroll(page);
    });
  });
}
