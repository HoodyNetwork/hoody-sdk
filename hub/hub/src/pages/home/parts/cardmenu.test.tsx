// No Home card with View all has a ⋯ menu; its Hide is in Customize. Start here (Hide is a
// lasting dismiss) and URL cards (open, reload, rename, size, remove) keep theirs, shown always, never only on hover.
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../page';
import homeStrings from '../strings.en.json';
import { WidgetFrame } from './WidgetFrame';
import '../testWaits';

const src = (p: string) => readFileSync(join(__dirname, p), 'utf8');

describe('Home card menus', () => {
  it('a contributed card shows View all and no menu button in its header', () => {
    const item = { key: 'bots:list', pageId: 'bots', id: 'list', title: 'Bots', size: 's' as const, order: 1, href: '/bots', Component: () => null };
    render(<WidgetFrame item={item} />);
    const head = document.querySelector('header')!;
    expect(head.querySelector('a')).not.toBeNull();
    expect(head.querySelector('button')).toBeNull();
  });

  it("Home's own Hide-only cards pass no menu; Customize holds their Hide", () => {
    for (const f of ['WidgetFrame.tsx', 'RealmsCard.tsx', 'ShortcutsCard.tsx', 'QuickActions.tsx']) expect(src(f), f).not.toMatch(/\bmenu=/);
  });

  // A theme's screen has those cards, and there Customize hides and brings them back (arrangement.test.tsx).
  it('Customize offers no switch for a card this page does not draw (Start something, Shortcuts)', async () => {
    await renderPage(page, { path: '/home?customize=1' });
    const drawer = await screen.findByRole('dialog', { name: homeStrings['customize.title'] });
    for (const title of [homeStrings['actions.title'], homeStrings['keys.title']]) {
      expect(within(drawer).queryByRole('switch', { name: title }), title).toBeNull();
      expect(screen.queryByRole('heading', { name: title }), title).toBeNull();
    }
    await userEvent.click(within(drawer).getByRole('button', { name: homeStrings['customize.done'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: homeStrings['customize.title'] })).toBeNull());
  });

  it('Start here and URL cards keep their menu', () => {
    expect(src('StartHere.tsx')).toMatch(/\bmenu=/);
    expect(src('../widgets/WidgetCard.tsx')).toMatch(/\bmenu=\{menu\}/);
  });
});
