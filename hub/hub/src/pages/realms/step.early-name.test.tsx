// New realm while the realm names are still being read: a name typed before the read ends is kept, and Create waits for the read,
// because only then it is known whether the name is free.
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, renderPage, screen, waitFor } from '@app/testing';
import { realmSends, resetRealmsWorld } from './fixtures';
import { createButton, liveCreate, nameField } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

const T = 12000;

beforeEach(() => resetRealmsWorld());

describe('New realm opened while the names are read', () => {
  it('a name typed before the read ends stays; Create is off until it lands, then live', async () => {
    await renderPage(page, { path: '/realms/new', latency: 'slow' });
    const field = await nameField();
    // The names are still out: the field's help line says so.
    expect(screen.getByText(strings['names.reading'])).toBeInTheDocument();
    fireEvent.change(field, { target: { value: 'Studio' } });
    const b = createButton();
    expect(b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true').toBe(true);
    // The read lands.
    await waitFor(() => expect(screen.queryByText(strings['names.reading'])).toBeNull(), { timeout: T });
    expect(await nameField()).toHaveValue('Studio');
    await liveCreate();
    expect(realmSends.filter((x) => x.method === 'PUT')).toHaveLength(0);
  }, 40000);
});
