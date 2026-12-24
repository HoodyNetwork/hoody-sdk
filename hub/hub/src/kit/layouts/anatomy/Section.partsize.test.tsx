// Vitest: where the first of several sections is named as a part (the small title). In a side panel it is, however deep the
// panel's boxes hold it (Programs' "At a glance"). In a drawer it keeps the drawer's own larger title (Bots' Chat apps, Launch
// an app). Judged on the real stylesheet's selector against the boxes the kit really draws.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { Drawer } from '../../overlays/Drawer';
import { CardScope } from '../CardEdge';
import { DetailPage } from '../Layouts';
import { DetailPaneContext } from '../pane';
import { Stack } from '../Stack';
import { AnatomySection } from './Section';

const CSS = readFileSync(join(import.meta.dirname, 'anatomy.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/** What a section followed by another must stand in to get the small title: the text before `.section:has(~ .section)`. */
const within = /(?:^|[},])([^{},]*)\.section:has\(~ \.section\) > \.partHead/.exec(CSS)?.[1]?.trim();

const PANE = { mode: 'fill' as const, listHidden: false, toggleList: () => undefined, close: () => undefined };
const two = (
  <CardScope panelSections>
    <Stack gap={4}>
      <p>a note above the sections</p>
      <AnatomySection id="one" title="One">1</AnatomySection>
      <AnatomySection id="two" title="Two">2</AnatomySection>
    </Stack>
  </CardScope>
);

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

/** Does the rule reach the first section's title? An empty prefix reaches every one. */
function small(): boolean {
  const first = screen.getByRole('region', { name: 'One' });
  expect(first.querySelector(':scope > header')?.className).toContain('partHead');
  expect(first.nextElementSibling?.id).toBe('two');
  return within === '' || !!first.parentElement?.closest(within!);
}

describe('the title of the first of several sections', () => {
  afterEach(cleanup);

  it('the stylesheet has the rule', () => {
    expect(within).toBeDefined();
  });

  it('in a side panel it is a part\'s', async () => {
    await mount(() => (
      <DetailPaneContext.Provider value={PANE}>
        <DetailPage header={{ title: 'web' }}>{two}</DetailPage>
      </DetailPaneContext.Provider>
    ));
    expect(small()).toBe(true);
  });

  it('in a drawer it stays the drawer\'s own, as with one section', async () => {
    await mount(() => <Drawer resizeKey="test-part-size" isOpen onOpenChange={() => undefined} title="Chat apps">{two}</Drawer>);
    expect(small()).toBe(false);
  });
});
