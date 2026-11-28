// Settings → Rules & hooks, Emergency controls: a refused Pause is said under the control and stays said after the next
// poll that shows the unchanged state (the store's kept refusal, not the last request's error).
import { beforeAll, describe, expect, it } from 'vitest';
import { agent, answers, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const SLOW = { timeout: 5000 };
beforeAll(async () => {
  await import('./tab');
  await import('./safety');
}, 120_000);

describe('Rules page: a refused Pause', () => {
  it('stays under the control after a poll that shows the computer still running', async () => {
    let gets = 0;
    await renderPage(page, {
      path: '/ai/rules',
      rules: [
        reply(agent.pauseRoutes.get, () => { gets++; return answers.ok({ paused: false, since_ms: 0, gen: 1 }); }),
        reply(agent.pauseRoutes.set, () => answers.refused(409, 'locked')),
      ],
    });
    const group = await screen.findByRole('group', { name: strings['rules.emergency.title'] }, SLOW);
    const pause = await within(group).findByRole('button', { name: /pause agents/i }, SLOW);
    await waitFor(() => expect(gets).toBeGreaterThan(0));
    await userEvent.click(pause);
    const said = strings['rules.pause.refusedNoCode'];
    const words = await screen.findByText((t) => t.startsWith(said.slice(0, 30)), undefined, SLOW);
    const before = gets;
    await act(async () => { window.dispatchEvent(new Event('focus')); });
    await waitFor(() => expect(gets).toBeGreaterThan(before));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(words).toBeInTheDocument();
    expect(screen.getByText((t) => t.startsWith(said.slice(0, 30)))).toBeVisible();
  });
});
