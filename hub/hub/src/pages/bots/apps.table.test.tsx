// Vitest: the Chat apps place: a head with a line of counts (apps, people, chats) and one card per app (mark, name, state, who uses
// it, what it needs), then a card that adds one.
// A card's one button is its most urgent fix, else Open; Manage (when the button is a fix), any further fixes and Remove (last,
// danger, confirmed) sit in its menu. The head's menu holds Pause all and Settings for all chat apps; while paused, Resume all is a
// button in the head. Each change the tab sends is recorded at the fixture source's mutation.
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import page from './page';
import cardWords from './parts/apps/apps.strings.en.json';
import { APP_PLACES } from './appPlaces';
import guide from './parts/apps/guide.strings.en.json';
import pages from './parts/apps/pages.strings.en.json';
import rowWords from './parts/TabRow.strings.en.json';
import strings from './strings.en.json';

const W = vi.hoisted(() => ({ sent: [] as { key: string; vars: Record<string, unknown> }[] }));

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId !== 'bots' || (key !== 'channelChange' && key !== 'channelsPause')) return mu;
          const note = (vars: unknown): void => {
            W.sent.push({ key, vars: { ...((vars ?? {}) as Record<string, unknown>) } });
          };
          return {
            ...mu,
            mutate: (vars: V, o?: unknown) => {
              note(vars);
              return (mu.mutate as (a: V, b?: unknown) => void)(vars, o);
            },
            mutateAsync: (vars: V, o?: unknown) => {
              note(vars);
              return (mu.mutateAsync as (a: V, b?: unknown) => Promise<unknown>)(vars, o);
            },
          } as typeof mu;
        },
      };
    },
  };
});

beforeAll(async () => {
  await import('./view');
}, 30000);

beforeEach(() => {
  W.sent = [];
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const apps = (state?: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=apps` });
const sectionOf = async (title: string) => within((await screen.findByRole('heading', { name: title })).closest('section') as HTMLElement);
const headOf = async (title: string) => within((await screen.findByRole('heading', { name: title })).closest('header') as HTMLElement);
const LIST = strings['apps.table'].replace('{{name}}', 'Chief');
const cardEl = async (label: string) => within(await screen.findByRole('list', { name: LIST })).getByRole('heading', { name: label }).closest('li') as HTMLElement;
const cardOf = async (label: string) => within(await cardEl(label));
const menuOf = async (label: string) => userEvent.click((await cardOf(label)).getByRole('button', { name: cardWords.menuFor.replace('{{name}}', label) }));
const fill = (s: string, v: Record<string, string | number>) => Object.entries(v).reduce((a, [k, x]) => a.replace(`{{${k}}}`, String(x)), s);
const sent = (action: string) => W.sent.filter((x) => x.vars.action === action);

describe('At a glance', () => {
  it('names the apps, and the people and chats over every app; what waits is said by the rows, not counted here', async () => {
    await apps();
    const sec = await sectionOf(strings['chan.title']);
    // Counts are folded into the section description (no 4-tile box-in-box Connections grid).
    expect(screen.queryByRole('heading', { name: strings['apps.glance.title'] })).toBeNull();
    expect(
      sec.getByText(
        [
          fill(strings['apps.meta.apps_other'], { count: 3 }),
          fill(strings['apps.meta.people_other'], { count: 4 }),
          fill(strings['apps.meta.chats_other'], { count: 3 }),
        ].join(' · '),
      ),
    ).toBeInTheDocument();
  });

  it('while the Bot has its apps paused: "all paused", nothing waits, and no duplicate pause banner', async () => {
    await apps('channelsPaused');
    const sec = await sectionOf(strings['chan.title']);
    expect(
      sec.getByText(
        [
          fill(strings['apps.meta.appsPaused_other'], { count: 3 }),
          fill(strings['apps.meta.people_other'], { count: 4 }),
          fill(strings['apps.meta.chats_other'], { count: 3 }),
        ].join(' · '),
      ),
    ).toBeInTheDocument();
    expect(sec.queryByText(/waiting for you/)).toBeNull();
    expect(screen.queryByText(strings['chan.pausedAll'])).toBeNull();
  });

  it('while the Bot has its apps paused but they still read as running, nothing waits either (the tab badge says the same)', async () => {
    await apps('channelsPausedBot');
    const sec = await sectionOf(strings['chan.title']);
    expect(sec.getByText(new RegExp(fill(strings['apps.meta.appsPaused_other'], { count: 3 })))).toBeInTheDocument();
    expect(sec.queryByText(/waiting for you/)).toBeNull();
  });

  it('is not shown without apps', async () => {
    await apps('noChannels');
    await screen.findByRole('list', { name: strings['chan.empty'] });
    expect(screen.queryByRole('heading', { name: strings['apps.glance.title'] })).toBeNull();
    expect(screen.queryByRole('list', { name: LIST })).toBeNull();
  });
});

describe('the cards', () => {
  it('has one card per app: its mark and name, who the Bot is there, its state once, who uses it, what it needs in a sentence, one button; the ones that need the person first', async () => {
    await apps();
    const want = [
      // Nobody owning it is its state and what it needs: said once. It cannot work until then, so it leads.
      { label: 'Team workspace', kind: 'slack', who: 'my-app', state: rowWords.noOwner, uses: '', needs: '', go: cardWords.connectOwner },
      { label: 'Support chat', kind: 'telegram', who: '@atlas_support_bot', state: strings['chan.state.running'], uses: '3 people · 2 chats', needs: strings['flow.wait.privacy'], go: cardWords.fix },
      { label: 'Community server', kind: 'discord', who: '@atlas-bot', state: strings['chan.state.paused'], uses: '1 person · 1 chat', needs: '', go: cardWords.open },
    ] as const;
    const cards = await Promise.all(want.map((w) => cardEl(w.label)));
    want.forEach((w, i) => {
      expect(within(cards[i]!).getByRole('img', { name: strings[`chan.kind.${w.kind}`] })).toBeInTheDocument();
      // The space stands between Telegram's @name and its copy button.
      expect(cards[i]!.textContent).toBe(`${w.label}${w.who}${w.kind === 'telegram' ? ' ' : ''}${w.state}${w.uses}${w.needs}${w.go}`);
      expect(within(cards[i]!).getAllByRole('button')).toHaveLength(w.kind === 'telegram' ? 3 : 2); // its one button, its menu, and the copy of the @name
    });
    expect([...document.querySelectorAll('[data-app-card]')]).toEqual(cards);
  });

  it("a card's fix is its button and opens the drawer where it is fixed; Manage is then in its menu", async () => {
    await apps();
    await menuOf('Team workspace');
    expect(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['chan.manage']}`) })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click((await cardOf('Team workspace')).getByRole('button', { name: new RegExp(`^${cardWords.connectOwner}`) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['chan.manageTitle'], { name: 'Team workspace' }) });
    expect(within(d).getByRole('button', { name: guide['owner.get'] })).toBeInTheDocument();
  });

  it('a group asking to join: Review opens the drawer on Chats', async () => {
    await apps('channelGroupAsks');
    const card = await cardOf('Support chat');
    expect(card.getByText(fill(strings['flow.wait.requested_one'], { count: 1 }))).toBeInTheDocument();
    await userEvent.click(card.getByRole('button', { name: new RegExp(`^${cardWords.review}`) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['chan.manageTitle'], { name: 'Support chat' }) });
    expect(await within(d).findByRole('table', { name: /Chats of/ })).toBeInTheDocument();
  });

  it('a card with nothing to fix has Open, opening its window: every page in the menu, its chats first and open', async () => {
    await apps();
    await userEvent.click((await cardOf('Community server')).getByRole('button', { name: new RegExp(`^${cardWords.open}`) }));
    const d = await screen.findByRole('dialog', { name: fill(strings['chan.manageTitle'], { name: 'Community server' }) });
    for (const place of APP_PLACES) expect(within(d).getByRole('button', { name: pages[place] })).toBeInTheDocument();
    expect(within(d).getByRole('heading', { name: pages.chats })).toBeInTheDocument();
    for (const name of [guide['row.reads'], guide['add.discord']]) expect(within(d).getByRole('button', { name })).toBeInTheDocument();
  });

  it('the menu: Manage first, Remove last and danger; Remove asks first and sends only on the confirmation', async () => {
    await apps();
    await menuOf('Support chat');
    const items = await screen.findAllByRole('menuitem');
    expect(items[0]?.textContent).toContain(strings['chan.manage']);
    expect(items.at(-1)?.textContent).toContain(strings['chan.remove']);
    await userEvent.click(items.at(-1) as HTMLElement);
    const dlg = await screen.findByRole('alertdialog', { name: fill(strings['chan.removeTitle'], { name: 'Support chat' }) });
    expect(sent('remove')).toEqual([]);
    await userEvent.click(within(dlg).getByRole('button', { name: strings['chan.remove'] }));
    await waitFor(() => expect(sent('remove').map((x) => x.vars.channelId)).toEqual(['ch-tg']));
  });

  it('Cancel on the Remove question sends nothing', async () => {
    await apps();
    await menuOf('Team workspace');
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['chan.remove']}`) }));
    const dlg = await screen.findByRole('alertdialog');
    await userEvent.click(within(dlg).getByRole('button', { name: /Cancel/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(sent('remove')).toEqual([]);
  });
  it("a new Remove question starts clean: an earlier failure is not shown on it", async () => {
    await apps('channelChangeFailed');
    const ask = async () => {
      await menuOf('Team workspace');
      await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['chan.remove']}`) }));
      return screen.findByRole('alertdialog');
    };
    const fresh = (await ask()).textContent;
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['chan.remove'] }));
    await waitFor(() => expect(screen.getByRole('alertdialog').textContent).not.toBe(fresh));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: (n, el) => n === 'Close' && el.hasAttribute('data-dialog-close') }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((await ask()).textContent).toBe(fresh);
  });
});

describe('the Apps head', () => {
  it('the last card adds an app: a press on one opens the steps of that app', async () => {
    await apps();
    await userEvent.click((await cardOf(cardWords['add.title'])).getByRole('button', { name: 'Set up Telegram' }));
    expect(await screen.findByRole('dialog', { name: fill(guide.steps, { app: 'Telegram' }) })).toBeInTheDocument();
  });

  it("the head's menu: Pause all sends paused: true; Settings for all chat apps opens them", async () => {
    await apps();
    const head = await headOf(strings['chan.title']);
    await userEvent.click(head.getByRole('button', { name: cardWords.menuAll }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['chan.pauseAll'] }));
    await waitFor(() => expect(W.sent.filter((x) => x.key === 'channelsPause').map((x) => x.vars.paused)).toEqual([true]));
    await userEvent.click(head.getByRole('button', { name: cardWords.menuAll }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['set.bot.open']}`) }));
    expect(await screen.findByRole('dialog', { name: strings['set.bot.title'] })).toBeInTheDocument();
  });

  it('while paused: Resume all sends paused: false', async () => {
    await apps('channelsPaused');
    await userEvent.click((await headOf(strings['chan.title'])).getByRole('button', { name: strings['chan.resumeAll'] }));
    await waitFor(() => expect(W.sent.filter((x) => x.key === 'channelsPause').map((x) => x.vars.paused)).toEqual([false]));
  });

  it('with no apps: each app has its own Set up, and no Add a chat app beside them', async () => {
    await apps('noChannels');
    await screen.findByRole('list', { name: strings['chan.empty'] });
    expect(screen.getAllByRole('button', { name: /^Set up / })).toHaveLength(3);
    expect(screen.queryByRole('heading', { name: cardWords['add.title'] })).toBeNull();
    // Nothing to pause: the head has no menu, only the (?).
    expect((await headOf(strings['chan.title'])).getAllByRole('button').map((x) => x.getAttribute('aria-label'))).toEqual([strings['apps.help.label']]);
  });

  it('with no apps: under the cards, what one can do there, three pictures with their words and nothing to press', async () => {
    await apps('noChannels');
    const cards = await screen.findByRole('list', { name: strings['chan.empty'] });
    const uses = screen.getByRole('list', { name: cardWords['uses.title'] });
    expect(cards.compareDocumentPosition(uses) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(uses).getAllByRole('listitem').map((x) => x.textContent)).toEqual(
      (['phone', 'group', 'done'] as const).map((k) => `${cardWords[`uses.${k}`]}${cardWords[`uses.${k}.say`]}`),
    );
    expect([...uses.querySelectorAll('[data-illus]')].map((x) => x.getAttribute('data-illus'))).toEqual(['newbot', 'people', 'done']);
    expect(within(uses).queryByRole('button')).toBeNull();
  });

  it('with no apps: who may write and what it costs stand right under the cards, then an example chat that is a picture', async () => {
    await apps('noChannels');
    const cards = await screen.findByRole('list', { name: strings['chan.empty'] });
    expect(screen.getAllByRole('term').map((x) => [x.textContent, x.nextElementSibling?.textContent])).toEqual(
      (['who', 'cost'] as const).map((k) => [cardWords[`facts.${k}`], cardWords[`facts.${k}.say`]]),
    );
    const chat = screen.getByText(cardWords['try.title']).closest('figure')!;
    const facts = screen.getAllByRole('term')[0]!;
    expect(cards.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(facts.compareDocumentPosition(chat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const drawn = chat.querySelector('[data-app="telegram"]')!;
    expect(drawn).toHaveAttribute('aria-hidden', 'true');
    for (const w of [cardWords['try.you'], cardWords['try.asks'], cardWords['try.wants'], 'git\u00a0push', cardWords['try.once'], cardWords['try.deny']]) expect(drawn.textContent).toContain(w);
    // Its two decisions are drawn, not there to be pressed: the three Set up stay the only buttons under the head.
    expect(chat.querySelector('button, a, [tabindex]')).toBeNull();
  });

  it('with an app connected, all of it is gone', async () => {
    await apps();
    await cardEl('Support chat');
    expect(screen.queryByRole('heading', { name: cardWords['uses.title'] })).toBeNull();
    expect(screen.queryByText(cardWords['facts.who'])).toBeNull();
    expect(screen.queryByText(cardWords['try.title'])).toBeNull();
  });
});
