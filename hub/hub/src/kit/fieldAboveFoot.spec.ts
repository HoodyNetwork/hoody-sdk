// Sample Hub, using a fresh page so this runs on all three browser engines.
import { expect, test, type Locator } from '@playwright/test';
import { gotoHub } from '@app/e2e';
import scripts from '../pages/scripts/strings.en.json';
import mail from '../pages/mail/strings.en.json';

const mailbox = '7b0000000000000000000001';
const message = mailbox + '%2Fm0001';
const forms = [
  // No footer stands over it: a field half out of view at the panel's edge comes wholly into view.
  { name: 'Script settings', path: '/scripts?sel=atlas.00a1~builds%2F%5Bid%5D.ts&tab=settings', body: '[data-detail-scroll] [role=tabpanel]', foot: '' },
  { name: 'Reply', path: `/mail?group=0&sel=${message}&reply=${message}`, body: '[data-drawer-inline] [data-drawer-body]', foot: '[data-drawer-inline] footer' },
  { name: 'New script', path: '/scripts/new', body: '[class*="wizardBody"]', foot: '[class*="flowFooter"]' },
  // A window: its footer stands under the box that scrolls, never over it.
  { name: 'New realm', path: '/realms/new', body: '[role=dialog] [data-drawer-body]', foot: '' },
];
const sizes = [[1440, 900], [1280, 800], [1440, 1080], [390, 844], [390, 664]] as const;
const text = ':is(input:not([type=hidden],[type=radio],[type=checkbox],[type=file],[type=range]), textarea):enabled:not([tabindex="-1"]):visible';

async function clear(field: Locator, foot: string, lines = 0) {
  await expect(field).toBeFocused();
  await expect.poll(() => field.evaluate((el, opts) => {
    let box = el.parentElement;
    // On a phone the page scrolls, not the tab panel.
    while (box && !(/^(auto|scroll)$/.test(getComputedStyle(box).overflowY) && (opts.foot || box.scrollHeight > box.clientHeight || box.matches('[data-drawer-body]')))) box = box.parentElement;
    if (!box) throw new Error('Missing scroll box');
    const view = box.getBoundingClientRect();
    const style = getComputedStyle(box);
    // Without a footer over the form the browser itself brings the field into view, just inside the box.
    const gap = opts.foot ? parseFloat(style.getPropertyValue('--sp-2')) : 0;
    const bar = document.querySelector('[data-hub-tabbar]')?.getBoundingClientRect();
    const end = opts.foot ? document.querySelector(opts.foot)!.getBoundingClientRect().top : view.bottom;
    const bottom = Math.min(end, view.bottom, innerHeight, bar?.height ? bar.top : innerHeight) - gap;
    const top = Math.max(0, view.top + (parseFloat(style.scrollPaddingBlockStart) || 0)) + gap;
    const r = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const line = parseFloat(css.lineHeight);
    const start = r.top + el.clientTop + parseFloat(css.paddingTop);
    // The sample lines are short enough that none wraps.
    const index = el instanceof HTMLTextAreaElement ? el.value.slice(0, el.selectionEnd).split('\n').length - 1 : 0;
    const caret = start + index * line - el.scrollTop;
    const fits = r.height <= bottom - top;
    const first = fits ? r.top : caret;
    const last = fits ? r.bottom : caret + line;
    const hit = (y: number) => document.elementFromPoint(r.left + r.width / 2, y) === el;
    const visible = Math.min(r.bottom - parseFloat(css.paddingBottom) - parseFloat(css.borderBottomWidth), bottom) - Math.max(start, top);
    if (first >= top - 1 && last <= bottom + 1 && hit(first + 1) && hit(last - 1)
      && (!opts.lines || visible >= opts.lines * line - 1)) return 'clear';
    return JSON.stringify({ first, last, top, bottom, visible, line, index });
  }, { foot, lines })).toBe('clear');
}

const withSwitch = [
  { name: 'New email', path: '/mail?group=0&new=1', body: '[data-drawer-inline] [data-drawer-body]', foot: '[data-drawer-inline] footer' },
  { name: 'New script', path: '/scripts/new', body: '[class*="wizardBody"]', foot: '[class*="flowFooter"]' },
];

// A switch is no typing field: the browser brings it into view, and its scroll margin keeps it clear of the footer.
for (const [width, height] of sizes) {
  for (const { name, path, body, foot } of withSwitch) {
    if (name === 'New email' && width < 1280) continue; // on a phone it is a sheet with the footer under it
    test(`${name} keeps a switch reached by Tab clear at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoHub(page, path);
      const root = page.locator(body).filter({ visible: true });
      // Its second step has the switch; writing the code oneself goes straight there.
      if (name === 'New script') await page.getByRole('button', { name: scripts['flow.what.writeCard'] }).click();
      const switches = root.locator('input[type=checkbox]:enabled');
      await switches.first().waitFor({ state: 'attached' }); // reason: any switch says the form is drawn
      await page.locator(foot).waitFor();
      for (const input of await switches.all()) {
        const start = await input.evaluateHandle((el) => {
          const before = document.createElement('span');
          before.tabIndex = -1;
          before.style.position = 'fixed';
          (el.closest('label') ?? el).before(before);
          let box = el.parentElement;
          while (box && !/^(auto|scroll)$/.test(getComputedStyle(box).overflowY)) box = box.parentElement;
          box?.scrollTo({ top: 0, behavior: 'instant' });
          before.focus({ preventScroll: true });
          return before;
        });
        await page.keyboard.press('Tab');
        await start.evaluate((el) => el.remove());
        await start.dispose();
        await expect(input).toBeFocused();
        await expect.poll(() => input.evaluate((el, selector) => el.getBoundingClientRect().bottom - document.querySelector(selector)!.getBoundingClientRect().top, foot)).toBeLessThanOrEqual(0);
      }
    });
  }
}

for (const [width, height] of sizes) {
  for (const { name, path, body, foot } of forms) {
    test(`${name} keeps the typing field clear at ${width}×${height}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await gotoHub(page, path);
      const root = page.locator(body).filter({ visible: true });
      const fields = root.locator(text);
      const first = fields.first(); // reason: opening starts with the first enabled text field in document order
      await first.waitFor();
      if (foot) await page.locator(foot).waitFor();
      const settings = name === 'Script settings';
      const edit = settings ? root.getByRole('textbox', { name: scripts['magic.f.timeout'], exact: true })
        : name === 'Reply' ? root.getByRole('textbox', { name: mail['compose.body'], exact: true })
        : name === 'New realm' ? first : root.locator('textarea:enabled:not([readonly]):visible').first(); // reason: the step's one multiline field is what the script does
      await edit.waitFor();
      if (name === 'Reply' || name === 'New script') {
        await clear(edit, foot, name === 'Reply' ? 4 : 0);
      } else {
        // These leave focus with the opener.
        await first.focus();
        await clear(first, foot);
      }

      // Start just before each field, without scrolling it into view for the browser.
      for (const field of await fields.all()) {
        const start = await field.evaluateHandle((el) => {
          const before = document.createElement('span');
          before.tabIndex = -1;
          before.style.position = 'fixed';
          el.before(before);
          before.focus({ preventScroll: true });
          return before;
        });
        await page.keyboard.press('Tab');
        await start.evaluate((el) => el.remove());
        await start.dispose();
        await clear(field, foot);
      }

      // Leave the top of the field exposed for a real press. A locator click would scroll it first.
      const point = await edit.evaluate((el, selector) => {
        el.blur();
        let box = el.parentElement;
        while (box && !(/^(auto|scroll)$/.test(getComputedStyle(box).overflowY) && (selector || box.scrollHeight > box.clientHeight || box.matches('[data-drawer-body]')))) box = box.parentElement;
        if (!box) throw new Error('Missing scroll box');
        const r = el.getBoundingClientRect();
        const bar = document.querySelector('[data-hub-tabbar]')?.getBoundingClientRect();
        const end = selector ? Math.min(box.getBoundingClientRect().bottom, document.querySelector(selector)!.getBoundingClientRect().top) : bar?.height ? bar.top : box.getBoundingClientRect().bottom;
        box.scrollBy({ top: r.top + r.height / 2 - end, behavior: 'instant' });
        const after = el.getBoundingClientRect();
        return { x: after.left + after.width / 2, y: after.top + after.height / 4 };
      }, foot);
      await page.mouse.click(point.x, point.y);
      await clear(edit, foot);
      await edit.press('ControlOrMeta+a');
      for (let i = 0; i < 8; i++) {
        if (i && !settings && name !== 'New realm') await page.keyboard.press('Enter');
        await page.keyboard.type(settings ? '1' : 'a'); // the time limit takes digits only
        await clear(edit, foot);
      }
      await page.setViewportSize({ width, height: height - 250 });
      await clear(edit, foot);
    });
  }
}
