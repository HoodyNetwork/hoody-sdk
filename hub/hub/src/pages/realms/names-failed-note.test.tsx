// New realm, names not read: the failure sits directly under the Name field with Try again and Details (no band wedged
// between fields), and Next stays live — pressing it keeps step 1 and focuses the Name field.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => resetRealmsWorld());

describe('realms: names not read', () => {
  it('shows the inline failure under Name and keeps Next live to focus the field', async () => {
    await renderPage(page, { path: '/realms/new', state: 'namesFailed' });
    expect(await screen.findByText(strings['names.failedShort'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['names.retry'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /details/i })).toBeInTheDocument();
    expect(screen.queryByText(strings['names.waitNext'])).toBeNull();
    const next = screen.getByRole('button', { name: strings.next });
    expect(next).toBeEnabled();
    await userEvent.click(next);
    const field = screen.getByLabelText(strings['name.label']);
    expect(field).toHaveFocus();
  });
});
