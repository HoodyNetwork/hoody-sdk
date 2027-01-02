// The Bot page itself carries the Allow everything button: it is in the card of the head line ("About the Bot") whatever the Bot's state, it names the setting and
// its state, and a press opens Settings > Behaviour with the switch focused, without changing it (the fixture Bot is Off).
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { openAbout } from './about.testkit';
import page from './page';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (label: string) => `${label}. Open settings.`;

// The window loads at its first press: on a loaded machine the first case waited for that and gave up.
beforeAll(async () => {
  await Promise.all([import('./view'), import('./parts/SettingsDrawer')]);
}, 30000);

describe('bots: the Bot pane shows Allow everything as a button that opens the setting', () => {
  it('shows the state in the header; a press opens Behaviour with the switch focused and Off still Off', async () => {
    const { router } = await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const chip = await within(await openAbout()).findByRole('button', { name: open(strings['allow.chipOff']) });
    expect(chip).not.toHaveAttribute('aria-pressed');
    await userEvent.click(chip);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const drawer = await screen.findByRole('dialog', { name: /Settings for/ });
    const sw = within(drawer).getByRole('switch', { name: new RegExp(strings['behaviour.yolo']) });
    expect(sw).not.toBeChecked();
    await waitFor(() => expect(sw).toHaveFocus());
    expect((router.state.location.search as Record<string, unknown>).settings).toBe('behaviour');
  });

  it('another section is the same history entry: one close steps back over it', async () => {
    const { router } = await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    const at = () => (router.history.location.state as { __TSR_index?: number }).__TSR_index;
    const section = () => (router.state.location.search as Record<string, unknown>).settings;
    const chip = await within(await openAbout()).findByRole('button', { name: open(strings['allow.chipOff']) });
    const start = at();
    await userEvent.click(chip);
    const drawer = await screen.findByRole('dialog', { name: /Settings for/ });
    // Behaviour is the section shown, so the other section's title is its entry in the rail.
    await userEvent.click(within(drawer).getAllByText(strings['guard.title'])[0]!);
    await waitFor(() => expect(section()).toBe('guardrails'));
    expect(at()).toBe((start ?? 0) + 1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(section()).toBeUndefined());
    expect(at()).toBe(start);
  });

  it('a task that has not confirmed Off reads Mixed in the card about the Bot, never Off; a read without the tasks reads Unknown', async () => {
    const { queryClient } = await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await within(await openAbout()).findByRole('button', { name: open(strings['allow.chipOff']) });
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q).toBeDefined();
    const setBot = (patch: Record<string, unknown>) =>
      act(() => {
        queryClient.setQueryData(q!.queryKey, (d: Record<string, Record<string, unknown>>) => ({ ...d, [CHIEF]: { ...d[CHIEF], ...patch } }));
      });
    setBot({ yolo: false, yoloUnapplied: { pending: 1, refused: 0 } });
    expect(await screen.findByRole('button', { name: open(strings['allow.chipMixed']) })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: open(strings['allow.chipOff']) })).toBeNull();
    setBot({ yolo: false, yoloUnapplied: undefined });
    expect(await screen.findByRole('button', { name: open(strings['allow.chipUnknown']) })).toBeInTheDocument();
  });
});
