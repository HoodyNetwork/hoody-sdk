// Vitest, the Support reply box's status sentence on the web: folded directly into the reply field's description
// inside the kit DetailFooter body (no orphan floating line above the field).
import { renderPage, screen } from '@app/testing';
import { describe, expect, it } from 'vitest';
import { T_OPEN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 10000 };

describe('the reply box status description', () => {
  it('folds the thread status sentence into the reply field accessible description', async () => {
    await renderPage(page, { path: `/support?sel=${String(T_OPEN.id)}` });
    const box = await screen.findByRole('textbox', { name: strings['reply.label'] }, T);
    expect(box).toHaveAccessibleDescription(strings['thread.waitingSupport']);
  });
});
