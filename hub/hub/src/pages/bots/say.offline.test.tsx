// Vitest: the Bot chat while the browser is offline. The person can still write; Send waits and says why, nothing is sent
// from a press or Enter, the activity line says the page is offline, and the Bot's own card's choices wait too.
import { act, renderPage, screen, userEvent } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import page from './page';
import S from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;
const setOnline = (on: boolean) => {
  Object.defineProperty(navigator, 'onLine', { value: on, configurable: true });
  window.dispatchEvent(new Event(on ? 'online' : 'offline'));
};
const lineWords = () => (document.querySelector('[data-activity] [data-activity-line] [role="status"]')?.textContent ?? '').trim();

afterEach(() => setOnline(true));

describe('the Bot chat offline', () => {
  it('Send waits and says why while the words stay; back online Send is open again', async () => {
    // quietNoTasks: no task at work, so the line says plainly "You're offline." (with one it says work may go on).
    await renderPage(page, { state: 'quietNoTasks', path: at });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    act(() => setOnline(false));
    await userEvent.type(box, 'deploy staging');
    const send = screen.getByRole('button', { name: S['say.send'] });
    expect(send).toHaveAttribute('aria-disabled', 'true');
    expect(send).toHaveAccessibleDescription(S['say.whyOffline']);
    await userEvent.click(send);
    await userEvent.keyboard('{Enter}');
    expect(box).toHaveValue('deploy staging');
    // Nothing was taken by the Bot: the line does not say that it works.
    expect(screen.queryByText(S['line.working'])).toBeNull();
    await screen.findByText(S['line.offline']);
    expect(lineWords()).toBe(S['line.offline']);
    act(() => setOnline(true));
    expect(screen.getByRole('button', { name: S['say.send'] })).not.toHaveAttribute('aria-disabled', 'true');
  });

  it("the Bot's own card says its choices wait", async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    act(() => setOnline(false));
    expect(await screen.findByText(S['gate.offline'])).toBeInTheDocument();
  });
});
