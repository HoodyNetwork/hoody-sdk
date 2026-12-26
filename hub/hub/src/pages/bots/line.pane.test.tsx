// Vitest: the Bot pane's activity line wired to what the page reads (BotPane: lineOf over the view, a Stop). The Bot's tasks are
// said on it, once, whether the Bot works itself or not, with one button that opens their list; and a Stop
// the Bot answers did not match (the turn had ended or was another) is not "Stopping…": the line says the Bot works, with
// its Stop, again. The fixture source is wrapped so a test can fail the tasks read and answer the Stop.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import page from './page';
import S from './strings.en.json';

/** `stopAnswer` / `decideAnswer`: the answer a test gives the Stop / the approval, when it wants to; `decisions`: the answers to
 *  the approval that were sent. */
const W = vi.hoisted(() => ({
  failTasks: false,
  stopMatched: true as boolean | null,
  stopAnswer: null as Promise<unknown> | null,
  decideAnswer: null as Promise<unknown> | null,
  decisions: 0,
}));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const q = real.useQuery<T>(key);
          // A refresh that failed under the read already held: React Query keeps the data and says the error.
          if (pageId !== 'bots' || key !== 'delegates' || !W.failTasks) return q;
          return { ...q, isError: true, error: new fx.FixtureError('server'), status: 'error' } as typeof q;
        },
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId === 'bots' && key === 'decideGate') {
            const send = mu.mutateAsync as (v: unknown) => Promise<unknown>;
            return { ...mu, mutateAsync: async (v: unknown) => { W.decisions++; return W.decideAnswer ?? send(v); } } as unknown as typeof mu;
          }
          if (pageId !== 'bots' || key !== 'stopTurn') return mu;
          return { ...mu, mutateAsync: async () => W.stopAnswer ?? { outcome: 'done', data: { matched: W.stopMatched } } } as unknown as typeof mu;
        },
      };
    },
  };
});

beforeAll(async () => {
  await import('./view');
}, 30000);

beforeEach(() => {
  W.failTasks = false;
  W.stopMatched = true;
  W.stopAnswer = null;
  W.decideAnswer = null;
  W.decisions = 0;
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;
const said = () => document.querySelector('[data-activity-line] [role="status"]')?.textContent ?? null;

describe('the activity line, wired', () => {
  it('the tasks of an idle Bot are said by the line, also after their read failed: its words, one button that opens them, nothing above the chat box', async () => {
    const r = await renderPage(page, { state: 'idle', path: at });
    const line = () => document.querySelector('[data-activity-line]') as HTMLElement;
    await waitFor(() => expect(within(line()).getByRole('button', { name: /Show open tasks$/ })).toBeInTheDocument());
    const once = () => {
      expect(said()).toBe('1 task needs approval · 1 working');
      expect(document.querySelector('[data-say-dock]')?.textContent).not.toMatch(/working|approval/i);
    };
    once();
    W.failTasks = true;
    await act(async () => { await r.queryClient.invalidateQueries(); });
    once();
    expect(within(line()).getByRole('button', { name: /Show open tasks$/ })).toBeInTheDocument();
  });

  it('at work the line names the running task, with the Bot\'s own picture before the words, the task that waits and the count after them (outside the status region), and the word Stop at its end', async () => {
    await renderPage(page, { state: 'working', path: at });
    await waitFor(() => expect(said()).toBe('Working on: Read deploy log'));
    const line = document.querySelector('[data-activity-line]') as HTMLElement;
    const names = () => [...line.querySelectorAll('bdi')].map((b) => b.textContent);
    await waitFor(() => expect(names()).toEqual(['Read deploy log', '1 queued']));
    // Its label may be cut on a narrow line; its name is whole.
    const tasks = within(line).getByRole('button', { name: '1 task needs approval · 1 working. Show open tasks' });
    expect(tasks).toHaveTextContent('1 task needs approval');
    expect(tasks).toHaveAttribute('data-shrink');
    // A task from two months ago: its time in days.
    expect(line.querySelector('[data-line-time]')?.textContent).toMatch(/^\d+ d$/);
    // The same picture as beside the Bot's messages, not the Hub's loader.
    const pictures = [...line.querySelectorAll('[data-live-mark] svg')];
    expect(pictures).toHaveLength(1);
    expect(line.querySelector('[data-hoody-loader]')).toBeNull();
    expect(pictures[0]).toHaveAttribute('data-size', 'reply');
    expect(pictures[0]?.innerHTML).toBe(document.querySelector('[data-activity] ol svg[data-size="reply"]')?.innerHTML);
    // A kit Button without a frame, last on the line, named after the Bot.
    const stop = within(line).getByRole('button', { name: 'Stop Chief' });
    expect(stop).toHaveTextContent(/^Stop$/);
    expect(stop).toHaveAttribute('data-variant', 'ghost');
    expect(stop).toHaveAttribute('data-bare-words');
    expect(line.lastElementChild).toContainElement(stop);
  });

  it('while the Bot waits for the person the line says so with the same Stop, and the header has none; it asks before it stops', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await waitFor(() => expect(said()).toBe(S['status.waiting']));
    const line = document.querySelector('[data-activity-line]') as HTMLElement;
    // The Bot's own picture, as at work, but still: neither the loader nor the clock.
    expect(line.querySelector('[aria-hidden="true"] svg')).toHaveAttribute('data-size', 'reply');
    expect(line.querySelector('[data-live-mark]')).toBeNull();
    const stop = within(line).getByRole('button', { name: 'Stop Chief' });
    expect(screen.queryByRole('button', { name: S['bot.stop'] })).toBeNull();
    // The card has taken the keyboard, as it does when the Bot opens: from here on it stays where the person puts it.
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-ask-gate'));
    // By keyboard, and the question comes first.
    stop.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('alertdialog')).toHaveTextContent(S['bot.stopTitle'].replace('{{name}}', 'Chief'));
  });

  it('the approval is answered, the Bot not read again yet: the line does not say it waits for the person any more, its Stop stays', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await waitFor(() => expect(said()).toBe(S['status.waiting']));
    await waitFor(() => expect(screen.getByRole('button', { name: /^Allow once/ })).toBeEnabled());
    await userEvent.click(screen.getByRole('button', { name: /^Allow once/ }));
    await waitFor(() => expect(document.querySelector('[data-gate-wrap] [data-ask-gate]')).toBeNull());
    await waitFor(() => expect(said()).toBe('Working on: Read deploy log'));
    expect(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: 'Stop Chief' })).toBeEnabled();
  });

  it('a Stop is on its way while an approval waits: the card takes no answer any more', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    await waitFor(() => expect(said()).toBe(S['status.waiting']));
    // Allow once opens once the whole command is on the card.
    await waitFor(() => expect(screen.getByRole('button', { name: /^Allow once/ })).toBeEnabled());
    await userEvent.click(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: 'Stop Chief' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
    await waitFor(() => expect(said()).toBe(S['line.stopping']));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    const card = within(document.querySelector('[data-gate-wrap]') as HTMLElement);
    for (const name of [/^Allow once/, /^Deny/]) {
      const b = card.getByRole('button', { name });
      expect(b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true', String(name)).toBe(true);
    }
  });

  describe('a Stop and an answer to the approval that cross', () => {
    const allow = () => screen.getByRole('button', { name: /^Allow once/, hidden: true });
    const deny = () => screen.getByRole('button', { name: /^Deny/, hidden: true });
    const locked = (b: HTMLElement) => b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';
    /** The approval waits; the person confirms the Stop, whose answer the test holds back. */
    const stopConfirmed = async () => {
      await userEvent.click(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: 'Stop Chief' }));
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
    };
    /** The question about the Stop, closed by its own Cancel once it says how the Stop ended. */
    const leaveQuestion = async () => {
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    };
    /** The page's address changes, as by a press on the list. */
    const goTo = async (r: Awaited<ReturnType<typeof renderPage>>, href: string) => { await act(async () => { r.router.history.push(href); await r.router.load(); }); };
    /** A press aimed before the lock that lands after it: straight at the element, with its keys too. */
    const pressLate = async (b: HTMLElement) => {
      await act(async () => {
        b.click();
        for (const key of ['y', 'n']) b.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
      });
    };
    const held = () => {
      let answer: (v: unknown) => void = () => undefined;
      const promise = new Promise<unknown>((r) => { answer = r; });
      return { promise, answer };
    };

    it('the Stop is confirmed, then a click on Allow once that was already on its way: nothing is allowed', async () => {
      const stop = held();
      W.stopAnswer = stop.promise;
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await waitFor(() => expect(locked(allow())).toBe(false));
      const [a, d] = [allow(), deny()];
      await stopConfirmed();
      // The Stop has no answer yet.
      await pressLate(a);
      await pressLate(d);
      expect(W.decisions).toBe(0);
      await act(async () => { stop.answer({ outcome: 'done', data: { matched: true } }); });
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await pressLate(allow());
      expect(W.decisions).toBe(0);
    });

    it.each(['failed', 'pending'])('a Stop that ends "%s": the choices come back, and an answer is sent once', async (outcome) => {
      const [stop, decide] = [held(), held()];
      W.stopAnswer = stop.promise;
      W.decideAnswer = decide.promise;
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await stopConfirmed();
      await waitFor(() => expect(locked(allow())).toBe(true));
      await act(async () => { stop.answer({ outcome }); });
      await leaveQuestion();
      await waitFor(() => expect(locked(allow())).toBe(false));
      expect(locked(deny())).toBe(false);
      expect(W.decisions).toBe(0);
      const [a, d] = [allow(), deny()];
      await userEvent.click(a);
      expect(W.decisions).toBe(1);
      await pressLate(a);
      await pressLate(d);
      expect(W.decisions).toBe(1);
      // Its answer is lost too: the card says so and offers no choice to send again.
      await act(async () => { decide.answer({ outcome: 'pending' }); });
      const card = within(document.querySelector('[data-gate-wrap]') as HTMLElement);
      expect(await card.findByRole('button', { name: 'Check again' })).toBeInTheDocument();
      expect(card.queryByRole('button', { name: /^Allow once/ })).toBeNull();
      expect(card.queryByRole('button', { name: /^Deny/ })).toBeNull();
      expect(W.decisions).toBe(1);
    });

    it('the Bot took the Stop and still shows the turn: a second Stop that fails does not unlock the card', async () => {
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await stopConfirmed();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(locked(allow())).toBe(true);
      W.stopAnswer = Promise.resolve({ outcome: 'failed' });
      await userEvent.click(screen.getByRole('button', { name: S['bot.stop'] }));
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
      await waitFor(() => expect(within(screen.getByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] })).toBeEnabled());
      await leaveQuestion();
      expect(locked(allow())).toBe(true);
      await pressLate(allow());
      expect(W.decisions).toBe(0);
    });

    it('a Stop on another Bot meanwhile does not unlock the card of the first one', async () => {
      const r = await renderPage(page, { state: 'waitingApprove', path: at });
      const go = (key: string) => goTo(r, `/bots?sel=${encodeURIComponent(key)}`);
      const stopOf = (name: string) => within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: `Stop ${name}` });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await stopConfirmed();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(locked(allow())).toBe(true);
      // Support works too, and is stopped as well: its line says what its task does right now.
      await go(CHIEF.replace(/chief$/, 'support'));
      await waitFor(() => expect(said()).toBe('Waiting for a command to finish: Read deploy log'));
      await userEvent.click(stopOf('Support'));
      await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      await go(CHIEF);
      await waitFor(() => expect(document.querySelector('[data-gate-wrap]')).not.toBeNull());
      expect(locked(allow())).toBe(true);
      expect(locked(deny())).toBe(true);
      await pressLate(allow());
      expect(W.decisions).toBe(0);
    });

    it('the Bot took the Stop but the turn runs on: the choices come back after a while, with Stop on the line', async () => {
      const stop = held();
      W.stopAnswer = stop.promise;
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await stopConfirmed();
      vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      try {
        await act(async () => { stop.answer({ outcome: 'done', data: { matched: true } }); });
        await act(async () => { await vi.advanceTimersByTimeAsync(80_000); });
        expect(locked(allow())).toBe(true);
        await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
        expect(locked(allow())).toBe(false);
        // No "Stopping…" any more: the turn still runs and waits for the person, and can be stopped again.
        expect(said()).toBe(S['status.waiting']);
        expect(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: 'Stop Chief' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
      expect(W.decisions).toBe(0);
      W.decideAnswer = held().promise;
      const a = allow();
      await userEvent.click(a);
      await pressLate(a);
      expect(W.decisions).toBe(1);
    });

    it.each([['took it', { outcome: 'done', data: { matched: true } }, true], ['refused it', { outcome: 'failed' }, false]] as const)(
      'the Bot page is left and opened again during the Stop: the card is still locked, and then says how it ended (the Bot %s)', async (_how, answer, stays) => {
        const stop = held();
        W.stopAnswer = stop.promise;
        const r = await renderPage(page, { state: 'waitingApprove', path: at });
        await waitFor(() => expect(said()).toBe(S['status.waiting']));
        await stopConfirmed();
        await goTo(r, '/bots');
        await waitFor(() => expect(document.querySelector('[data-activity-line]')).toBeNull());
        await goTo(r, at);
        await waitFor(() => expect(document.querySelector('[data-gate-wrap]')).not.toBeNull());
        expect(locked(allow())).toBe(true);
        await act(async () => { stop.answer(answer); });
        await waitFor(() => expect(locked(allow())).toBe(stays));
        expect(said()).toBe(stays ? S['line.stopping'] : S['status.waiting']);
        if (stays) await pressLate(allow());
        expect(W.decisions).toBe(0);
      });

    it('a second Stop gives "Stopping…" its whole time again, from its confirm and once more when the Bot takes it', async () => {
      const second = held();
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout', 'Date'] });
      try {
        await stopConfirmed();
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        await act(async () => { await vi.advanceTimersByTimeAsync(80_000); });
        expect(locked(allow())).toBe(true);
        W.stopAnswer = second.promise;
        await userEvent.click(screen.getByRole('button', { name: S['bot.stop'] }));
        await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
        // 100 s after the first Stop, 20 s after the second, which has no answer yet.
        await act(async () => { await vi.advanceTimersByTimeAsync(20_000); });
        expect(locked(allow())).toBe(true);
        await act(async () => { second.answer({ outcome: 'done', data: { matched: true } }); });
        await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
        // 80 s after that answer, 100 s after the second confirm.
        await act(async () => { await vi.advanceTimersByTimeAsync(80_000); });
        expect(locked(allow())).toBe(true);
        await act(async () => { await vi.advanceTimersByTimeAsync(12_000); });
        expect(locked(allow())).toBe(false);
      } finally {
        vi.useRealTimers();
      }
      expect(W.decisions).toBe(0);
    });

    it('an answer is on its way when the Stop fails: the choices stay locked, nothing is sent a second time', async () => {
      const [stop, decide] = [held(), held()];
      W.stopAnswer = stop.promise;
      W.decideAnswer = decide.promise;
      await renderPage(page, { state: 'waitingApprove', path: at });
      await waitFor(() => expect(said()).toBe(S['status.waiting']));
      await userEvent.click(allow());
      expect(W.decisions).toBe(1);
      await stopConfirmed();
      await act(async () => { stop.answer({ outcome: 'failed' }); });
      await leaveQuestion();
      expect(locked(allow())).toBe(true);
      await pressLate(allow());
      await pressLate(deny());
      expect(W.decisions).toBe(1);
    });
  });

  it('Enter in the empty chat box never stops', async () => {
    await renderPage(page, { state: 'workingNoTasks', path: at });
    await waitFor(() => expect(said()).toBe(S['line.working']));
    await userEvent.type(screen.getByRole('textbox', { name: S['say.label'] }), '{Enter}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(said()).toBe(S['line.working']);
  });

  it('a Stop the Bot says did not match: "Stopping…" goes, the Bot is said to work with its Stop again', async () => {
    W.stopMatched = false;
    await renderPage(page, { state: 'workingNoTasks', path: at });
    const line = async () => within((await waitFor(() => document.querySelector('[data-activity-line]') as HTMLElement)));
    await waitFor(() => expect(said()).toBe(S['line.working']));
    await userEvent.click((await line()).getByRole('button', { name: 'Stop Chief' }));
    const dlg = await screen.findByRole('alertdialog');
    await userEvent.click(within(dlg).getByRole('button', { name: S['bot.stopGo'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(said()).toBe(S['line.working']));
    expect((await line()).getByRole('button', { name: 'Stop Chief' })).toBeEnabled();
    expect(await screen.findByText(S['bot.stopEnded'])).toBeInTheDocument();
  });

  it('a Stop that matched while the view still shows the turn: "Stopping…", without a second Stop on the line; the keyboard goes back to the chat box', async () => {
    await renderPage(page, { state: 'workingNoTasks', path: at });
    await waitFor(() => expect(said()).toBe(S['line.working']));
    const line = document.querySelector('[data-activity-line]') as HTMLElement;
    within(line).getByRole('button', { name: 'Stop Chief' }).focus();
    await userEvent.keyboard('{Enter}');
    within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(said()).toBe(S['line.stopping']));
    expect(within(line).queryByRole('button', { name: 'Stop Chief' })).toBeNull();
    // The line's Stop went with the dialog: the keyboard is in the chat box beside it, not on the page title.
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: S['say.label'] })));
  });

  it("a Stop confirmed with the pointer: the focus goes to the shown tab, never to the chat box (a phone's keyboard would open)", async () => {
    await renderPage(page, { state: 'workingNoTasks', path: at });
    await waitFor(() => expect(said()).toBe(S['line.working']));
    await userEvent.click(within(document.querySelector('[data-activity-line]') as HTMLElement).getByRole('button', { name: 'Stop Chief' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: S['bot.stopGo'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('tab', { name: S['tab.activity'] })));
  });
});
