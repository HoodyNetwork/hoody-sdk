// WizardPage variant="flow" with questions (New realm, New script): the Faq is the page's last block, after the flow with
// its footer's buttons, as on every other page: at the bottom edge under a short step, one gap below a long one, so its
// row never touches the footer's line.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WizardFooter, WizardPage } from './Layouts';
import s from './Layouts.module.css';

const css = readFileSync(join(__dirname, 'Layouts.module.css'), 'utf8');
const rule = (sel: string) => {
  const i = css.indexOf(`\n${sel} {`);
  return i < 0 ? '' : css.slice(i, css.indexOf('}', i));
};

describe('wizard flow: questions gap', () => {
  it('the questions follow the flow and its footer, last on the page', async () => {
    const el = () => (
      <WizardPage
        variant="flow"
        header={{ title: 'New realm' }}
        steps={[{ id: 'a', label: 'Name' }]}
        current={0}
        faq={{ items: [{ id: 'what', q: 'What is a realm?', a: 'A space.' }] }}
        footer={<WizardFooter primary={<button type="button">Create</button>} />}
      >
        <p>body</p>
      </WizardPage>
    );
    const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const foot = document.querySelector(`.${s.flowMain} > .${s.flowFooter}`);
    expect(foot).not.toBeNull();
    const faq = document.querySelector(`.${s.page} > .${s.faq}`);
    expect(faq).not.toBeNull();
    expect(faq!.compareDocumentPosition(foot!) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
    expect(faq!.parentElement!.lastElementChild).toBe(faq);
    expect(faq!.classList.contains(s.flowFaq!)).toBe(true);
  });

  it('CSS: the free height goes above them, and the content before them keeps its gap', () => {
    expect(rule('.faq')).toMatch(/margin-block-start: var\(--faq-free, auto\);/);
    expect(rule('.page > :has(+ .faq)')).toMatch(/margin-block-end: var\(--sp-6\);/);
  });

  // New realm draws no footer while it creates (footer={started ? undefined : …}): the questions stay the page's last
  // block, and the gap rule must still reach what stands before them.
  it('a step with no footer: the questions are the last block all the same, with the gap before them', async () => {
    const el = () => (
      <WizardPage variant="flow" header={{ title: 'New realm' }} steps={[{ id: 'a', label: 'Name' }]} current={0} faq={{ items: [{ id: 'what', q: 'What is a realm?', a: 'A space.' }] }}>
        <p>body</p>
      </WizardPage>
    );
    const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const faq = document.querySelector(`.${s.page} > .${s.faq}`);
    expect(faq).not.toBeNull();
    expect(document.querySelector(`.${s.flowMain} > .${s.flowFooter}`)).toBeNull();
    expect(faq!.parentElement!.lastElementChild).toBe(faq);
    expect(faq!.previousElementSibling).not.toBeNull();
  });
});
