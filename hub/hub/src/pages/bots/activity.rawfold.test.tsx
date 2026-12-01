// Vitest: a runtime row's raw line sits in the kit fold. "Advanced details" is a button that says whether it is open,
// and pressing it shows the line; there is no bare details element on the row any more.
import { render, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it } from 'vitest';
import type { LogRow } from './data';
import { LogItem } from './parts/ActivityTab';
import strings from './strings.en.json';

const row: LogRow = { seq: 1, kind: 'error', text: 'The model refused', at: '2026-11-06T10:00:00Z', raw: '[error] refused at step 3', delegateTitle: null, sessionId: null, sender: null } as never;

describe('the raw line of a runtime row', () => {
  it('is behind a fold button, closed until pressed', async () => {
    const { container } = render(<ol><LogItem row={row} /></ol>);
    expect(container.querySelector('details, summary')).toBeNull();
    const fold = screen.getByRole('button', { name: strings['ui.advanced'] });
    expect(fold).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(fold);
    await waitFor(() => expect(fold).toHaveAttribute('aria-expanded', 'true'));
    expect(screen.getByText('[error] refused at step 3')).toBeVisible();
  });
});
