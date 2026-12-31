// The window for a new address says, before the person makes it, that a new link can take about a minute to work while its
// address spreads (DNS). The kit's PropagatingNote, its "created" line; the note beside the address covers the minute after.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { links } from './links';
import page from './page';
import kitNote from '@kit/widgets/Propagating.strings.en.json';

describe('computers: the window for a new address warns that it takes a minute', () => {
  it('shows the kit\'s DNS line', async () => {
    await renderPage(page, { path: links.alias('atlas.00a1', 3000) });
    const d = await screen.findByRole('dialog', undefined, { timeout: 20_000 });
    expect(within(d).getByText(kitNote['propagating.created'])).toBeInTheDocument();
  }, 40000);
});
