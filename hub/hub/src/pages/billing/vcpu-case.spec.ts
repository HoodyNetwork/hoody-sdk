// "vCPU" is written exactly so wherever the Hub shows it: never "VCPU", whatever the label, table or card style around it
// (uppercase or small caps). Read as rendered, in a real browser: innerText carries the CSS text-transform, and every
// element whose own text says vCPU keeps text-transform none and normal caps. Each surface is checked at 1440 and 390.
import { expect, type Page } from '@playwright/test';
import { hubUrl, test } from '@app/e2e';

/** The text as drawn (text-transform applied) under `root`, and each element holding "vCPU" whose style would change its case. */
async function drawn(page: Page, root: string) {
  return page.locator(root).first().evaluate((el) => {
    const styled: string[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!/vCPU/i.test(n.textContent ?? '')) continue;
      const p = n.parentElement;
      if (!p) continue;
      const cs = getComputedStyle(p);
      if (cs.textTransform !== 'none' || cs.fontVariantCaps !== 'normal') styled.push(`${p.tagName}.${p.className} ${cs.textTransform}/${cs.fontVariantCaps}: ${n.textContent}`);
    }
    return { text: (el as HTMLElement).innerText, styled };
  });
}

const SURFACES: Array<{ name: string; path: string; state?: string; root: string; phone?: false; open?: (page: Page) => Promise<void> }> = [
  { name: 'plan cards and Compare plans', path: '/billing', state: 'plans-live', root: '#hub-main' },
  { name: 'checkout, what you get', path: '/billing?checkout=buy&plan=fam-plus', root: '[role="dialog"]' },
  { name: 'computer cards', path: '/computers', root: '#hub-main', open: async (page) => { const b = page.locator('#hub-main').getByRole('radiogroup', { name: 'View as' }).getByRole('radio', { name: 'Cards', exact: true }); if (await b.count()) await b.click(); } },
  {
    name: 'computers list',
    path: '/computers',
    root: '#hub-main table',
    // The phone has no View as control: computers always show as cards there, which 'computer cards' checks.
    phone: false,
    open: async (page) => {
      const list = page.locator('#hub-main').getByRole('radiogroup', { name: 'View as' }).getByRole('radio', { name: 'List', exact: true });
      await list.click();
      await expect(list).toBeChecked();
      await expect(page.locator('#hub-main article')).toHaveCount(0);
    },
  },
  { name: 'a computer\'s overview on a slice', path: '/computers?sel=borealis.00b2', root: 'body' },
  {
    name: 'get a computer: the server picker',
    path: '/computers',
    root: '[role="listbox"]',
    open: async (page) => {
      await page.getByRole('button', { name: 'Get a computer' }).first().click(); // the page header and the phone's floating button both open the same drawer
      await page.getByRole('dialog').getByRole('button', { name: new RegExp('Server') }).first().click(); // the Server field's button comes first in the drawer, before any later button naming a server
      await page.getByRole('listbox').waitFor();
    },
  },
  {
    name: 'servers and a slice\'s panel',
    path: '/computers/servers',
    root: 'body',
    open: async (page) => {
      await page.getByText('Bright Lynx', { exact: true }).first().click(); // the slice is named in its own row and in its parent's subserver list; either opens its panel
      await page.getByRole('dialog').waitFor();
    },
  },
];

async function check(page: Page, s: (typeof SURFACES)[number]) {
  await page.goto(hubUrl(s.path, s.state ? { state: s.state } : {}));
  await page.locator('#hub-main').waitFor();
  if (s.open) await s.open(page);
  // The surface has drawn its vCPU count before the case is read.
  await expect.poll(async () => (await drawn(page, s.root)).text, { timeout: 30_000 }).toMatch(/vCPU/);
  const { text, styled } = await drawn(page, s.root);
  expect(text.match(/.{0,30}VCPU.{0,30}/g) ?? []).toEqual([]);
  expect(styled).toEqual([]);
}

test.describe('vCPU keeps its case at 1440', () => {
  for (const s of SURFACES)
    test(s.name, async ({ hubPage }) => {
      test.setTimeout(60_000);
      await check(hubPage, s);
    });
});

test.describe('vCPU keeps its case at 390', () => {
  for (const s of SURFACES.filter((x) => x.phone !== false))
    test(s.name, async ({ hubPageCoarse }) => {
      test.setTimeout(60_000);
      await check(hubPageCoarse, s);
    });
});
