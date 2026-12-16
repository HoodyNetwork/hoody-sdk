// Vitest: a `headless` AnatomySection (the page or tab above already names the list). The title stays: it is the section's
// heading and accessible name, drawn visually hidden, so deep links and assistive technology still find it. The head band
// is left out unless it also holds a count, an About, a description or actions. The section stays the home of the list's
// states (loading shows in its body).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnatomySection, focusSection } from './Section';

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('AnatomySection headless', () => {
  afterEach(cleanup);

  it('keeps the heading as the section name and draws no head band', async () => {
    await mount(() => (
      <AnatomySection id="rows" title="Rows" headless state={{ kind: 'ready' }}>
        <p>body</p>
      </AnatomySection>
    ));
    const h = screen.getByRole('heading', { name: 'Rows' });
    expect(h.closest('div')?.className).toContain('titleHidden');
    expect(document.querySelector('section[data-hub-section] > header')).toBeNull();
    expect(screen.getByRole('region', { name: 'Rows' })).toBeTruthy();
    expect(screen.getByText('body')).toBeTruthy();
    // A deep link still finds and focuses it.
    expect(focusSection('rows')).toBe(true);
  });

  it('is still the home of the list\'s states', async () => {
    await mount(() => <AnatomySection id="rows" title="Rows" headless state={{ kind: 'loading' }}>{null}</AnatomySection>);
    expect(document.querySelector('section[data-hub-section]')?.getAttribute('data-hub-state')).toBe('loading');
  });

  it('keeps its actions in a head band, the title still hidden', async () => {
    await mount(() => (
      <AnatomySection id="rows" title="Rows" headless state={{ kind: 'ready' }} actions={{ primary: { id: 'add', label: 'Add', onPress: () => undefined } }}>
        <p>body</p>
      </AnatomySection>
    ));
    expect(document.querySelector('section[data-hub-section] > * > header, section[data-hub-section] header')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Add' })).toBeTruthy();
    expect(document.querySelector('header .headless, header.headless')).not.toBeNull();
  });

  it('without the option the title is drawn as before', async () => {
    await mount(() => <AnatomySection id="rows" title="Rows" state={{ kind: 'ready' }}><p>body</p></AnatomySection>);
    expect(document.querySelector('section[data-hub-section] header')).not.toBeNull();
    expect(document.querySelector('.titleHidden')).toBeNull();
  });

  it('the hidden title is drawn visually hidden in the stylesheet', () => {
    const css = readFileSync(join(__dirname, 'anatomy.module.css'), 'utf8');
    expect(css).toMatch(/\.titleHidden,\s*\.headless \.titleLine > \[data-hub-heading\]\s*\{[^}]*clip-path: inset\(50%\)/);
  });
});
