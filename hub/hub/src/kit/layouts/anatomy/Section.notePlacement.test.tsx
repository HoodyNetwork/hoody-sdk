// Vitest: AnatomySection notePlacement="header". On the web the note runs on after the description in the head band
// (one paragraph) and is not repeated after the body; without it the note stays after the body.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { AnatomySection } from './Section';

async function mount(el: () => ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: el }), history: createMemoryHistory({ initialEntries: ['/'] }) });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

describe('AnatomySection notePlacement', () => {
  afterEach(cleanup);

  it('a group heading keeps the title and note together and the body outside the tinted band', async () => {
    await mount(() => (
      <AnatomySection id="access" title="Access" headingStyle="group" note="Read only" notePlacement="header" state={{ kind: 'ready' }}>
        <p>People</p>
      </AnatomySection>
    ));
    const band = screen.getByRole('heading', { name: 'Access' }).closest('header');
    expect(band?.className).toContain('groupBand');
    expect(band).toContainElement(screen.getByText('Read only'));
    expect(band).not.toContainElement(screen.getByText('People'));
  });

  it('header: the note follows the description in the head band, once', async () => {
    await mount(() => (
      <AnatomySection id="links" title="Your links" description="Each code is its own link." note="A new account can become your referral." notePlacement="header" state={{ kind: 'ready' }}>
        <p>codes</p>
      </AnatomySection>
    ));
    const head = screen.getByRole('heading', { name: 'Your links' }).closest('header')!;
    expect(head.textContent).toContain('Each code is its own link. A new account can become your referral.');
    expect(screen.getAllByText(/A new account can become your referral/)).toHaveLength(1);
    expect(screen.getByText('codes').compareDocumentPosition(head) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  it('default: the note after the body, outside the head band', async () => {
    await mount(() => (
      <AnatomySection id="links" title="Your links" description="Each code is its own link." note="A new account can become your referral." state={{ kind: 'ready' }}>
        <p>codes</p>
      </AnatomySection>
    ));
    const head = screen.getByRole('heading', { name: 'Your links' }).closest('header')!;
    expect(head.textContent).not.toContain('A new account');
    const note = screen.getByText('A new account can become your referral.');
    expect(screen.getByText('codes').compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
