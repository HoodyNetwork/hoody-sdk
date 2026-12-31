// Vitest: a Bot's question stands on its message box, never in the conversation, and the letters that answer it are only its own buttons'.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import agent from '@kit/agent/Conversation.strings.en.json';
import { describe, expect, it } from 'vitest';
import page from './page';
import S from './strings.en.json';

const at = () => `/bots?sel=${encodeURIComponent('c-atlas~a1b2c3d4e5f60718293a4b5c~chief')}`;

describe("a Bot's question on the message box", () => {
  it('stands between the conversation and the box; the box says what Send does once there is something to send', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at() });
    const card = await screen.findByRole('region', { name: agent['agent.needsApproval'] });
    const dock = card.closest('[data-gate-dock]')!;
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    expect(document.querySelector('[data-card-end]')).toBeNull();
    expect(dock.parentElement!.hasAttribute('data-say-dock')).toBe(true);
    expect(dock.nextElementSibling!.contains(box)).toBe(true);
    expect(screen.getByText(S['say.declines']).closest('.hxSrOnly')).not.toBeNull();
    await userEvent.type(box, 'any');
    expect(screen.getByText(S['say.declines']).closest('.hxSrOnly')).toBeNull();
    expect(box).toHaveAccessibleDescription(S['say.declines']);
  });

  it('two wait: the first says "1 of 2", and once it is answered the other comes up in its place', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at() });
    const card = await screen.findByRole('region', { name: agent['agent.needsApproval'] });
    const dock = card.closest<HTMLElement>('[data-gate-dock]')!;
    expect(dock.textContent).toContain('1 of 2');
    const allow = dock.querySelector<HTMLElement>('button[aria-keyshortcuts="Y"]')!;
    await waitFor(() => expect(allow).toBeEnabled());
    await userEvent.click(allow);
    await waitFor(() => expect(document.querySelector('[data-gate-dock]')!.textContent).not.toContain(S['gate.next.once']));
    await waitFor(() => expect(document.querySelector('[data-gate-dock] [data-ask-gate]')).not.toBeNull());
    expect(document.querySelector('[data-gate-dock]')!.textContent).not.toContain('1 of 2');
    // What came of the first is said in the conversation.
    expect(screen.getByText(S['gate.next.once']).closest('[data-gate-dock]')).toBeNull();
  });

  it('Y and N typed into the box are words: nothing is decided', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at() });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    await userEvent.type(box, 'yny');
    await waitFor(() => expect(box).toHaveValue('yny'));
    // The card would go with a decision: it still waits, its answers ready.
    const card = screen.getByRole('region', { name: agent['agent.needsApproval'] });
    expect(card.querySelector('button[aria-keyshortcuts="N"]')).not.toBeNull();
  });
});
