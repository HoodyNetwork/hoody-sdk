// Vitest: PageHeader appearance="display" in a compact header (size="sm", ListDetailPage's compact mode). The display
// greeting's sentence is drawn only in the large size, so a compact header keeps the compact title and has its sentence
// behind the info button, as every compact header does.
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

describe('PageHeader appearance="display" with size="sm"', () => {
  it('the header carries both classes', () => {
    const { container } = render(<PageHeader size="sm" appearance="display" title="Referrals" subtitle="Invite people." />);
    const header = container.querySelector('header')!;
    expect(header.className).toMatch(/display/);
    expect(header.className).toMatch(/\bsm\b|_sm_|sm/);
  });

  it('the compact header hides the subtitle behind its info button; the large greeting shows it', () => {
    const { unmount } = render(<PageHeader size="sm" appearance="display" title="Referrals" subtitle="Invite people." />);
    expect(screen.queryByText('Invite people.')).toBeNull();
    expect(screen.getByRole('button', { name: 'About Referrals' })).toBeInTheDocument();
    unmount();
    render(<PageHeader size="lg" appearance="display" title="Referrals" subtitle="Invite people." />);
    expect(screen.getByText('Invite people.')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'About Referrals' })).toBeNull();
  });
});
