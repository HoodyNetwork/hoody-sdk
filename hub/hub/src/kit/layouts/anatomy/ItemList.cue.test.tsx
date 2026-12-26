// An ItemList row that opens something shows a chevron after its title at rest, inside the
// control, so it takes the title's own press; a plain row shows none. And an ActionBar names its size, and its ⋯ is the
// Button's marked three-dot button (the hooks the ⋯'s height rule reads).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installLanguage } from '../../lang';
import { ActionBar } from './ActionBar';
import { ItemList } from './ItemList';

async function show(ui: () => ReactElement) {
  const history = createMemoryHistory({ initialEntries: ['/'] });
  const router = createRouter({ routeTree: createRootRoute({ component: ui }), history });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
afterEach(() => {
  vi.restoreAllMocks();
  installLanguage('en', null, []);
});

describe('ItemList: an open row shows that it opens', () => {
  it('a button row and a link row carry the chevron inside the control; a plain row carries none', async () => {
    await show(() => (
      <ItemList
        label="Rules"
        items={[
          { id: 'a', title: 'After delivery', onOpen: () => undefined },
          { id: 'b', title: 'Docs', href: '/guide' },
          { id: 'c', title: 'Plain row' },
        ]}
      />
    ));
    const rows = within(screen.getByRole('list', { name: 'Rules' })).getAllByRole('listitem');
    const button = within(rows[0]!).getByRole('button', { name: /After delivery/ });
    expect(button.querySelector('svg')).not.toBeNull();
    expect(within(rows[1]!).getByRole('link', { name: /Docs/ }).querySelector('svg')).not.toBeNull();
    expect(rows[2]!.querySelector('svg')).toBeNull();
    // The chevron follows the title's words in the control.
    expect(button.textContent).toBe('After delivery');
    expect(button.lastElementChild?.tagName.toLowerCase()).toBe('svg');
  });
});

describe('ItemList: a title that is data', () => {
  const folders = () => (
    <ItemList
      label="Folders"
      items={[
        { id: 'a', title: '/home/ada/My Projects', mono: true, href: '/files' },
        { id: 'b', title: '/مشاريع/ada', mono: true, onOpen: () => undefined },
        { id: 'c', title: '.env', mono: true },
        { id: 'd', title: 'تقرير (1)', mono: true },
        { id: 'e', title: 'Photos' },
      ]}
    />
  );
  const rowsOf = () => within(screen.getByRole('list', { name: 'Folders' })).getAllByRole('listitem');

  it('a right-to-left page draws it in a direction of its own, as a link, a button or text: a path from its first slash on, a name by its first letter', async () => {
    installLanguage('ar', {}, ['ar']);
    await show(folders);
    const rows = rowsOf();
    expect(rows.map((r) => [...r.querySelectorAll('bdi')].map((b) => [b.textContent, b.getAttribute('dir')]))).toEqual([
      [['/home/ada/My Projects', 'ltr']], [['/مشاريع/ada', 'ltr']], [['.env', 'ltr']], [['تقرير (1)', 'auto']], [],
    ]);
    // The name to a screen reader is the path as it is.
    expect(within(rows[0]!).getByRole('link', { name: '/home/ada/My Projects' })).toBeInTheDocument();
    expect(within(rows[1]!).getByRole('button', { name: '/مشاريع/ada' })).toBeInTheDocument();
  });

  it('a left-to-right page draws it as it is', async () => {
    await show(folders);
    expect(rowsOf().map((r) => r.querySelectorAll('bdi').length)).toEqual([0, 0, 0, 0, 0]);
    expect(within(rowsOf()[2]!).getByText('.env')).toHaveAttribute('data-mono');
  });
});

describe('ItemList: where the status sits', () => {
  it('beside the title by default; on its own line between the title and the meta with statusBelow', async () => {
    const status = { tone: 'neutral', label: 'Idle' } as const;
    await show(() => (
      <ItemList
        label="Tasks"
        items={[
          { id: 'a', title: 'Beside', href: '/guide', status, meta: ['Last report'] },
          { id: 'b', title: 'Below', href: '/guide', status, statusBelow: true, meta: ['Last report'] },
        ]}
      />
    ));
    const [beside, below] = within(screen.getByRole('list', { name: 'Tasks' })).getAllByRole('listitem');
    const lineOf = (row: HTMLElement) => within(row).getByRole('link').parentElement!;
    expect(lineOf(beside!)).toHaveTextContent('Idle');
    expect(lineOf(below!)).not.toHaveTextContent('Idle');
    const parts = [...lineOf(below!).parentElement!.children].map((el) => el.textContent);
    expect(parts).toEqual(['Below', 'Idle', 'Last report']);
  });
});

describe('ItemList: the icon of a one-line row on touch', () => {
  it('stands in the middle of the title\'s taller press, as the words do', () => {
    const css = readFileSync(join(import.meta.dirname, 'anatomy.module.css'), 'utf8');
    const touch = css.slice(css.indexOf('/* Touch: the row\'s open control is a full-height target. */'));
    expect(touch).toMatch(/\.item:not\(\.itemParent\):has\(> \.itemMain > \.itemTitleLine:only-child > \.itemOpen\) > \.itemLead \{\s*align-self: center;\s*margin-block-start: 0;/);
  });
});

describe('ActionBar: the hooks the ⋯ height rule reads', () => {
  it('names its size, and marks its ⋯ as the three-dot button', async () => {
    await show(() => (
      <ActionBar
        label="Subdomain"
        primary={{ id: 'change', label: 'Change name', onPress: () => undefined }}
        menu={[{ id: 'copy', label: 'Copy', onAction: () => undefined }]}
      />
    ));
    const bar = screen.getByRole('group', { name: 'Subdomain' });
    expect(bar).toHaveAttribute('data-size', 'md');
    const more = bar.querySelector('[data-more]');
    expect(more).not.toBeNull();
    expect(more?.tagName.toLowerCase()).toBe('button');
  });

  it('a small bar says so', async () => {
    await show(() => (
      <ActionBar label="Small" size="sm" primary={{ id: 'go', label: 'Go', onPress: () => undefined }} menu={[{ id: 'copy', label: 'Copy', onAction: () => undefined }]} />
    ));
    expect(screen.getByRole('group', { name: 'Small' })).toHaveAttribute('data-size', 'sm');
  });
});
