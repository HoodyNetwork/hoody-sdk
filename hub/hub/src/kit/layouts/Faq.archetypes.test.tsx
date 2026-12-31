// The `faq` prop of the six archetypes. A page's questions stand behind one "?" in its head, never at the end of the page: the
// nearest head has it (the page's, or the pane's in a list with a thing beside it). A settings page also opens them on a
// ?section=faq address. A page without `faq` renders as before. These run against the real Faq.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactElement, useState } from 'react';
import { describe, expect, it } from 'vitest';
import kitStrings from '../strings.en.json';
import { DashboardPage, DetailPage, SettingsPage, TablePage, WizardPage } from './Layouts';
import { ListDetailPage } from './ListDetailPage';
import type { FaqSpec } from './Faq';
import { openQuestions } from './faq.testkit';

const FAQ: FaqSpec = {
  items: [
    { id: 'hold', q: 'When can I use my credit?', a: 'After 60 days.' },
    { id: 'rate', q: 'How much do I earn?', a: 'Five percent.' },
  ],
};
const TITLE = kitStrings['faq.title'];

async function mount(el: () => ReactElement, path = '/') {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: [path] }) });
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(<RouterProvider router={router} />);
    await router.load();
  });
  return Object.assign(router, { container: view.container });
}

const signs = () => screen.getAllByRole('button', { name: TITLE });
const panel = () => screen.queryByRole('dialog', { name: TITLE });
/** Whether `a` comes before `b` in the document. */
const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

const sections = [
  { id: 'profile', title: 'Profile', content: <p>the body</p> },
  { id: 'password', title: 'Password', content: <p>pw</p> },
];
const steps = [{ id: 'a', label: 'One' }, { id: 'b', label: 'Two' }];
type Extra = { faq?: FaqSpec };
const pages: Record<string, (x: Extra) => ReactElement> = {
  table: (x) => <TablePage header={{ title: 'web-prod-1' }} {...x}><p>the body</p></TablePage>,
  detail: (x) => <DetailPage header={{ title: 'web-prod-1' }} tabs={[{ id: 'one', label: 'One', content: <p>the body</p> }]} {...x} />,
  settings: (x) => <SettingsPage header={{ title: 'web-prod-1' }} sections={sections} {...x} />,
  dashboard: (x) => <DashboardPage header={{ title: 'web-prod-1' }} {...x}><p>the body</p></DashboardPage>,
  wizard: (x) => <WizardPage header={{ title: 'web-prod-1' }} steps={steps} current={0} {...x}><p>the body</p></WizardPage>,
  list: (x) => <ListDetailPage header={{ title: 'web-prod-1' }} list={<p>the body</p>} detail={null} {...x} />,
};

describe.each(Object.entries(pages))('%s', (_, page) => {
  it('one "?" in the head, before the body, and no question on the page; pressed, the panel has them and the name of the page', async () => {
    await mount(() => page({ faq: FAQ }));
    expect(signs()).toHaveLength(1);
    expect(before(signs()[0]!, screen.getByText('the body'))).toBe(true);
    for (const i of FAQ.items) expect(screen.queryByText(i.q)).toBeNull();
    const open = openQuestions();
    for (const i of FAQ.items) expect(within(open).getByRole('button', { name: i.q })).toBeInTheDocument();
    expect(open).toHaveTextContent('web-prod-1');
  });

  it('without the prop: no "?" and nothing of the questions in the page; `undefined` is the same as leaving it out', async () => {
    // Element by element, without the ids: they are numbered on from one render to the next.
    const drawn = async (x: Extra) => {
      const { container } = await mount(() => page(x));
      if (!x.faq) expect(container.innerHTML).not.toMatch(/faq/i);
      return [container.textContent, ...[...container.querySelectorAll('*')].map((el) => `${el.tagName} ${el.getAttribute('class') ?? ''} ${el.getAttribute('role') ?? ''}`)];
    };
    const bare = await drawn({});
    expect(screen.queryByRole('button', { name: TITLE })).toBeNull();
    cleanup();
    expect(await drawn({ faq: undefined })).toEqual(bare);
  });
});

describe('a settings page', () => {
  it('its rail names the sections only: the questions are no section', async () => {
    await mount(() => pages.settings!({ faq: FAQ }));
    const rail = screen.getByRole('navigation', { name: kitStrings['settings.sections'] });
    expect(within(rail).getAllByRole('button').map((b) => b.textContent)).toEqual(['Profile', 'Password']);
  });

  it('an address with ?section=faq opens them, each time it is followed; one with another section does not', async () => {
    const router = await mount(() => pages.settings!({ faq: FAQ }), '/?section=password');
    expect(panel()).toBeNull();
    for (let i = 0; i < 2; i += 1) {
      await act(async () => router.navigate({ to: '/', search: { section: 'faq' } } as never));
      await waitFor(() => expect(panel()).not.toBeNull());
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(panel()).toBeNull());
      await act(async () => router.navigate({ to: '/', search: { section: 'password' } } as never));
    }
  });
});

describe('other places', () => {
  it('the same questions under every tab of a page, once', async () => {
    await mount(() => (
      <DetailPage header={{ title: 'web-prod-1' }} tabs={[{ id: 'one', label: 'One', content: <p>first</p> }, { id: 'two', label: 'Two', content: <p>second</p> }]} faq={FAQ} />
    ));
    await userEvent.click(screen.getByRole('tab', { name: 'Two' }));
    expect(screen.getByText('second')).toBeInTheDocument();
    expect(signs()).toHaveLength(1);
  });

  it('a step change of a wizard moves the keyboard to the page title, never to the questions', async () => {
    let setStep: (n: number) => void = () => undefined;
    const Page = () => {
      const [current, set] = useState(0);
      setStep = set;
      return <WizardPage header={{ title: 'New script' }} steps={steps} current={current} faq={FAQ}><p>step text</p></WizardPage>;
    };
    await mount(() => <Page />);
    await act(async () => setStep(1));
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1, name: 'New script' }));
    expect(panel()).toBeNull();
  });
});
