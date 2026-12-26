// The Bot page: talking to the Bot happens on the Activity tab, under its log. The Bot's own waiting approval is ONE card,
// pinned above the tabs (the log draws none), and while it waits the composer says that sending declines it. Stop names the turn the
// confirm first read; with no turn known it sends nothing.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import S from './strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';
import V from '@kit/voice/Voice.strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = (extra = '') => `/bots?sel=${encodeURIComponent(CHIEF)}${extra}`;

describe('bots: talking to the Bot on the Activity tab', () => {
  it('one pinned card while the Bot waits, and the composer says sending declines it', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at() });
    expect(await screen.findAllByRole('region', { name: K['agent.needsApproval'] })).toHaveLength(1);
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    expect(box).toHaveAccessibleDescription(S['say.declines']);
  });

  it('a waiting question is not called an approval: the composer says sending skips the question', async () => {
    await renderPage(page, { state: 'waitingAnswer', path: at() });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    expect(box).toHaveAccessibleDescription(S['say.skipsQuestion']);
    expect(screen.queryByText(S['say.declines'])).toBeNull();
  });

  it('with nothing waiting there is no card and no decline warning; Send posts, and the line says that the Bot works', async () => {
    // No task waits either: one that does has its card here too.
    await renderPage(page, { state: 'quietNoTasks', path: at() });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    expect(screen.queryByText(S['say.declines'])).toBeNull();
    const sendBtn = screen.getByRole('button', { name: S['say.send'] });
    expect(sendBtn).toHaveAttribute('aria-disabled', 'true');
    await userEvent.type(box, 'deploy staging');
    await userEvent.click(screen.getByRole('button', { name: S['say.send'] }));
    await waitFor(() => expect(document.querySelector('[data-activity-line] [role="status"]')?.textContent).toMatch(/^Working/));
    expect(box).toHaveValue('');
  });

  // The page hands Talk the failed refresh too (voice/TalkHost.test.tsx holds what Talk does with it).
  it('after a failed refresh of the Bot, Talk waits as Send does, until the Bot is read again', async () => {
    const { queryClient } = await renderPage(page, { state: 'idle', path: at() });
    await screen.findByRole('textbox', { name: S['say.label'] });
    const waits = () => screen.getByRole('button', { name: V['mic.label'] }).getAttribute('aria-disabled') === 'true';
    expect(waits()).toBe(false);
    const q = queryClient.getQueryCache().findAll().find((x) => x.queryKey[2] === 'view' && CHIEF in ((x.state.data as Record<string, unknown> | undefined) ?? {}));
    expect(q, 'the Bot read').toBeDefined();
    act(() => q!.setState({ ...q!.state, status: 'error', error: new Error('network'), fetchStatus: 'idle' }));
    await waitFor(() => expect(waits()).toBe(true));
    act(() => q!.setState({ ...q!.state, status: 'success', error: null, fetchStatus: 'idle' }));
    await waitFor(() => expect(waits()).toBe(false));
  });

  it('Stop opened on a running turn can be confirmed', async () => {
    await renderPage(page, { state: 'working', path: at() });
    // On the Activity tab Stop is the activity line's, at its end.
    await userEvent.click(await screen.findByRole('button', { name: 'Stop Chief' }));
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByRole('button', { name: S['bot.stopGo'] })).toBeEnabled();
    expect(dlg).not.toHaveTextContent(S['bot.stopLater']);
  });

  // Stop opened by link (?do=stop, the list's row menu) before the Bot was read: the confirm waits for the first read, then takes that
  // turn and says when it was read, so the person confirms knowing which turn stops. (A confirm that froze no turn
  // and stayed off would make the list's Stop a dead end.)
  it('Stop opened by link before the Bot was read takes the turn of the first read and names when it was read', async () => {
    await renderPage(page, { state: 'working', path: at('&do=stop') });
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByRole('button', { name: S['bot.stopGo'] })).toBeEnabled();
    expect(dlg).not.toHaveTextContent(S['bot.stopLater']);
    expect(dlg).toHaveTextContent(S['bot.stopAt'].slice(0, S['bot.stopAt'].indexOf('{{time}}')));
  });

  it('Stop with no turn known sends nothing: its confirm is off', async () => {
    await renderPage(page, { state: 'idle', path: at('&do=stop') });
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByRole('button', { name: S['bot.stopGo'] })).toBeDisabled();
  });
});
