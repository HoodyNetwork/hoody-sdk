// WizardPage variant="flow" with questions (New realm, New script): they stand behind the "?" of the page's head, so the flow
// with its footer's buttons is the page's last block and nothing touches the footer's line.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { WizardFooter, WizardPage } from './Layouts';
import s from './Layouts.module.css';

/** The page's last block that takes a place: not the line only a screen reader hears, nor what is hidden. */
const lastBlock = () => [...document.querySelector(`.${s.page}`)!.children].filter((el) => !(el as HTMLElement).hidden && !el.matches('[data-wizard-announce]')).at(-1)!;
const asked = () => document.querySelector<HTMLElement>('[data-head-row] [data-faq-folded="what"]');

describe('wizard flow: questions', () => {
  it('the questions stand in the head, one press away, and the flow with its footer ends the page', async () => {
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
    expect(lastBlock()).toContainElement(foot as HTMLElement);
    expect(screen.queryByText('What is a realm?')).toBeNull();
    await userEvent.click(asked()!);
    expect(await screen.findByText('What is a realm?')).toBeVisible();
  });

  // New realm draws no footer while it creates (footer={started ? undefined : …}): the questions stay in the head.
  it('a step with no footer: the questions stay in the head and the step ends the page', async () => {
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
    expect(asked()).not.toBeNull();
    expect(document.querySelector(`.${s.flowMain} > .${s.flowFooter}`)).toBeNull();
    expect(lastBlock()).toContainElement(screen.getByText('body'));
  });
});
