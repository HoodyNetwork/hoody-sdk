// Vitest: the Questions well's opt-in quiet appearance (Referrals): the section gets the variant class and
// nothing else changes in its markup; the CSS keeps the open card's ink bar, underlines the question in ink on hover and
// keyboard focus, and draws no part of the variant in blue (blue is for links and focus only), nor a dashed line.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Faq, type FaqItem } from './Faq';
import { openQuestions } from './faq.testkit';

const css = readFileSync(path.join(import.meta.dirname, 'Faq.module.css'), 'utf8');
const ITEMS: FaqItem[] = [
  { id: 'rate', q: 'What is the rate?', a: 'Five percent of what a referral pays.' },
  { id: 'hold', q: 'Why is a payout held?', a: 'Payouts are held for 60 days.' },
];

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('Faq appearance="quiet"', () => {
  afterEach(cleanup);

  it('marks the section with the variant and keeps the same questions', async () => {
    await mount(() => <Faq faq={{ items: ITEMS, appearance: 'quiet' }} />);
    const section = document.getElementById('faq') as HTMLElement;
    expect(section.className).toMatch(/quiet/);
    openQuestions();
    expect(screen.getByRole('button', { name: 'What is the rate?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Why is a payout held?' })).toBeInTheDocument();
  });

  it('without it the section has no variant class', async () => {
    await mount(() => <Faq faq={{ items: ITEMS }} />);
    expect((document.getElementById('faq') as HTMLElement).className).not.toMatch(/quiet|panel/);
  });

  it('"panel" marks the section as one of the page\'s cards, with the same questions, and is not quiet', async () => {
    await mount(() => <Faq faq={{ items: ITEMS, appearance: 'panel' }} />);
    const section = document.getElementById('faq') as HTMLElement;
    expect(section.className).toMatch(/panel/);
    expect(section.className).not.toMatch(/quiet/);
    openQuestions();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Questions', 'What is the rate?', 'Why is a payout held?']);
    // The rows keep clear of the frame at the sides.
    expect(css).toMatch(/\.panel \.groups\[data-plain\] \{\s*padding-inline: var\(--sp-3\);\s*\}/);
  });

  it('its rules: ink underline on hover and focus, no accent hover bar, no blue, no dash', () => {
    const quiet = css.slice(css.indexOf('.quiet {'), css.indexOf('/* The focus ring of an open question'));
    expect(quiet).toMatch(/button:is\(\[data-hovered\], \[data-focus-visible\]\) > span > span:first-child \{\s*text-decoration: underline var\(--bw\) var\(--hx-ink\)/);
    expect(quiet).not.toMatch(/--hx-acc|--hx-link|--hx-blue|dashed/);
    // the open card's ink bar is the base rule's and the variant does not touch the item's background
    expect(quiet).not.toMatch(/\.quiet \.item\[data-expanded\] \{/);
  });
});
