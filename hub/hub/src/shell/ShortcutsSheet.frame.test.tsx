// Vitest: the `?` sheet's frame. A pure read panel: the narrow drawer, one line under the title saying how to open it
// again, and no footer.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ShortcutsSheet } from './ShortcutsSheet';
import strings from './strings.en.json';

describe('the keyboard shortcuts sheet', () => {
  it('is the narrow drawer with one line under its title and no footer', async () => {
    render(<ShortcutsSheet isOpen onOpenChange={() => undefined} />);
    const d = await screen.findByRole('dialog', { name: strings['keys.title'] });
    expect(d).toHaveAccessibleDescription(strings['keys.sub']);
    // The line is seen, not only announced: the element right under the title heading shows exactly that text.
    const heading = within(d).getByRole('heading', { name: strings['keys.title'] });
    const line = heading.nextElementSibling as HTMLElement | null;
    expect(line).not.toBeNull();
    expect(line!.tagName).toBe('DIV');
    expect(line!.textContent).toBe(strings['keys.sub']);
    expect(line).toBeVisible();
    expect(d.getAttribute('aria-describedby')).toBe(line!.id);
    expect(d.parentElement!.className.split(/\s+/)).toContain('sm');
    expect(d.querySelector('footer')).toBeNull();
  });
});
