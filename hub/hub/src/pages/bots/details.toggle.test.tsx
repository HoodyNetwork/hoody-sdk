// Vitest: the Bot's Details panel (its status facts, running tasks and setup summary) opens from
// the header's Details button, never from a disclosure in the flow. Closed by default; the button says whether the panel is
// open (aria-pressed); the keyboard goes into the panel on open and back to the button on close; the address keeps it
// (?details=1). "Message" on a task is one press of Details away. The geometry (beside the log, sheet on narrow panes) is
// measured in a browser (details.spec.ts); these pin the structure and the stylesheet.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';
import chatWords from '@kit/chat/chat.strings.en.json';
import K from '@kit/strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (extra = '') => renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const css = readFileSync(path.join(__dirname, 'parts/pane.module.css'), 'utf8');
const rule = (sel: string, from = css) => from.match(new RegExp(`(^|\\n)\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`))?.[2] ?? '';
const header = async () => (await screen.findByRole('heading', { level: 2, name: 'Chief' })).closest('header') as HTMLElement;
const moreBtn = (h: HTMLElement) => within(h).getByRole('button', { name: K['action.more'] });
const openMenu = async (h: HTMLElement) => {
  await userEvent.click(moreBtn(h));
  return screen.findByRole('menu');
};
const toggle = () => document.querySelector<HTMLElement>('[data-details-toggle]');
const panel = () => screen.queryByRole('complementary', { name: strings['rail.details'] });

describe('the Details panel', () => {
  it('is closed by default: no panel and no Details disclosure in the tab, and the header button is not pressed', async () => {
    await open();
    await screen.findByRole('textbox', { name: strings['say.label'] });
    await waitFor(() => expect(toggle()).not.toBeNull());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    expect(toggle()).toHaveAccessibleName(chatWords['chat.panel']);
    expect(panel()).toBeNull();
    // The old inline disclosure is gone: the one way in is the header's button (and not also in its ⋯).
    expect(screen.queryByRole('button', { name: strings['details.open'] })).toBeNull();
    expect(screen.queryByText(strings['rail.lastActive'])).toBeNull();
    const menu = await openMenu(await header());
    expect(within(menu).queryByRole('menuitem', { name: strings['details.open'] })).toBeNull();
  });

  it('the header button opens it, says so, keeps it in the address and puts the keyboard in it; Escape closes it and brings the keyboard back', async () => {
    const { router } = await open();
    await waitFor(() => expect(toggle()).not.toBeNull());
    await userEvent.click(toggle()!);
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    expect((router.state.location.search as Record<string, unknown>).details).toBe('1');
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(side).toHaveFocus());
    expect(within(side).getByRole('tab', { name: strings['rail.details'], selected: true })).toBeInTheDocument();
    expect(within(side).getByText(strings['rail.lastActive'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(panel()).toBeNull());
    expect((router.state.location.search as Record<string, unknown>).details).toBeUndefined();
    await waitFor(() => expect(toggle()).toHaveFocus());
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
  });

  it('pressed again, the header button closes it and keeps the keyboard on itself', async () => {
    await open('&details=1');
    await screen.findByRole('complementary', { name: strings['rail.details'] });
    await userEvent.click(toggle()!);
    await waitFor(() => expect(panel()).toBeNull());
    await waitFor(() => expect(toggle()).toHaveFocus());
  });

  it('Message on a running task is one press of Details away', async () => {
    const { router } = await open();
    await waitFor(() => expect(toggle()).not.toBeNull());
    expect(screen.queryByRole('button', { name: strings['task.messageOne'].replace('{{title}}', 'Read deploy log') })).toBeNull();
    await userEvent.click(toggle()!);
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    await userEvent.click(await within(side).findByRole('button', { name: strings['task.messageOne'].replace('{{title}}', 'Read deploy log') }));
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect((router.state.location.search as Record<string, unknown>).msg).toBe('sess-a1');
  });

  it('on another place of the Bot the header button leads to Messages, with the panel beside it', async () => {
    const { router } = await open('&tab=work');
    await screen.findByRole('tab', { name: new RegExp(`^${strings['tab.work']}`), selected: true });
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle()!);
    expect(await screen.findByRole('complementary', { name: strings['rail.details'] })).toBeInTheDocument();
    expect(router.state.location.search as Record<string, unknown>).toMatchObject({ details: '1' });
    expect((router.state.location.search as Record<string, unknown>).tab).toBeUndefined();
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
  });

  it('the stylesheet: inspector beside the log in column 2 when inspecting', () => {
    expect(css).not.toMatch(/\.rail(Inline|Side)\b/);
    // Its width is the person's (parts/PanelEdge.tsx), 330 px until they drag it.
    expect(rule('.activity[data-inspecting]')).toMatch(/grid-template-columns: minmax\(0, 1fr\) var\(--panel-w, 330px\);/);
    expect(rule('.activity[data-inspecting]')).toMatch(/grid-template-rows: minmax\(0, 1fr\) auto;/);
    expect(rule('.activity[data-inspecting] > .sayDock')).toMatch(/grid-column: 1;/);
    expect(rule('.inspector')).toMatch(/grid-column: 2;/);
    expect(rule('.inspector')).toMatch(/grid-row: 1 \/ -1;/);
  });
});
