// Vitest: `appearance` is a leftover of the old section at the page's end. Pages may still pass it; the panel has one look.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Faq, type FaqItem, type FaqSpec } from './Faq';
import { openQuestions } from './faq.testkit';
import { QuestionsSlot } from './headQuestions';

const ITEMS: FaqItem[] = [
  { id: 'rate', q: 'What is the rate?', a: 'Five percent of what a referral pays.' },
  { id: 'hold', q: 'Why is a payout held?', a: 'Payouts are held for 60 days.' },
];

async function look(appearance?: FaqSpec['appearance']) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <main><QuestionsSlot /><Faq faq={{ items: ITEMS, appearance }} /></main> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  const panel = openQuestions();
  const out = { classes: panel.className, rows: [...panel.querySelectorAll('li')].map((el) => `${el.id} ${el.innerHTML.replace(/ id="[^"]*"/g, '')}`) };
  cleanup();
  return out;
}

it('"quiet" and "panel" draw the same panel as none', async () => {
  const plain = await look();
  expect(plain.rows).toHaveLength(2);
  expect(await look('quiet')).toEqual(plain);
  expect(await look('panel')).toEqual(plain);
});
