// Vitest: the link's Visitors switch. Visitors off leaves the link working for the owner's other Bots only (visitor keys
// stay saved); Turn visitors off and on send `visitors_enabled` at once, with no confirmation (Turn link off still asks,
// and says it refuses every call, the owner's Bots included). The off state is said in the At a glance block, in the list,
// on the Bot's details and in the Other Bots section; the change reaches the Hoody API through the page's own route.
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { boot, calls, onFetch } from '@core/test/env';
import { api } from '@core';
import { linkOf, ROUTES } from './data';
import fixtures from './fixtures';
import { openUsageOf, pickUse } from './linkUse.testing';
import page from './page';
import strings from './strings.en.json';
import linkWords from './parts/link/Link.strings.en.json';
import openWords from './parts/link/OpenApps.strings.en.json';
import peerStrings from './parts/Peers.strings.en.json';

const W = vi.hoisted(() => ({ sent: [] as unknown[] }));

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
          if (pageId !== 'bots' || key !== 'patchLink') return mu;
          const note = (vars: unknown): void => {
            const { linkId: _id, ...body } = (vars ?? {}) as Record<string, unknown>;
            W.sent.push(body);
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
const linkTab = (state: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
const openMenu = async (state: string) => {
  await linkTab(state);
  const head = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement;
  await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
};
const glanceFact = async (key: keyof typeof strings) => {
  const head = await screen.findByRole('heading', { name: strings['linkGlance.title'] });
  const g = within(head.closest('section') as HTMLElement);
  return (g.getByText(strings[key], { exact: true }).nextElementSibling as HTMLElement | null)?.textContent ?? '';
};

describe('the Visitors switch on the Link tab', () => {
  it('a working link: Turn visitors off sends visitors_enabled: false at once, with no confirmation', async () => {
    await linkTab('idle');
    const head = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement;
    await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['addr.visitorsOff']}`) }));
    await waitFor(() => expect(W.sent).toEqual([{ visitors_enabled: false }]));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('visitors off: the glance says only the owner\'s Bots can ask and the keys stay saved; Turn visitors on sends visitors_enabled: true', async () => {
    await linkTab('linkPrivate');
    expect(await glanceFact('linkGlance.visitors')).toBe(strings['link.visitors.off']);
    const head = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement;
    await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
    expect(screen.queryByRole('menuitem', { name: new RegExp(`^${strings['addr.visitorsOff']}`) })).toBeNull();
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['addr.visitorsOn']}`) }));
    await waitFor(() => expect(W.sent).toEqual([{ visitors_enabled: true }]));
  });

  it('visitors on while the link is off or frozen, or without a key that works: says when they can come in, never that they are "On"', async () => {
    // A frozen link counts as on (its menu offers "Turn link off"), and only Hoody can unfreeze it: "active" is true of both.
    const frozen = await linkTab('linkFrozen');
    expect(await glanceFact('linkGlance.visitors')).toBe('Can come in with a key once the link is active');
    frozen.unmount();
    // Off by the owner's own switch, one sentence under the address says it, with what to do; no second line repeats it.
    const off = await linkTab('linkOff');
    expect(await screen.findByText(linkWords.offNow)).toHaveTextContent('Turn the link on, and people and programs with a key can use this Bot');
    const card = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('section') as HTMLElement;
    expect(within(card).queryByText(strings['linkGlance.visitors'], { exact: true })).toBeNull();
    off.unmount();
    await linkTab('noKeys');
    expect(await glanceFact('linkGlance.visitors')).toBe('Can come in once there is an active key');
  });

  it('Turn link off still asks, and says every call is refused, the owner\'s other Bots included', async () => {
    await openMenu('idle');
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['addr.turnOff']}`) }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['link.offTitle'] });
    expect(dialog).toHaveTextContent(strings['link.offBody']);
    expect(dialog).toHaveTextContent(strings['link.offPage']);
    expect(strings['link.offBody']).toMatch(/your other Bots included/);
    expect(W.sent).toEqual([]);
  });

  it('the Other Bots section says the Bot is private while its visitors are off, and only then', async () => {
    await linkTab('linkPrivate');
    expect(await screen.findByText(peerStrings['peers.private'])).toBeInTheDocument();
  });

  it('a chat app that still lets everyone in is named while visitors are off, and its button opens the app\'s Settings', async () => {
    // The sample's own apps are closed: here its Telegram app takes direct messages from anyone.
    const states = fixtures.states as unknown as Record<string, { channels: unknown }>;
    const sample = states.linkPrivate!;
    const before = sample.channels;
    sample.channels = states.channelOwnerlessOpen!.channels;
    onTestFinished(() => { sample.channels = before; });
    await linkTab('linkPrivate');
    const app = strings['chan.kind.telegram'];
    expect(await screen.findByText(openWords.direct.replace('{{app}}', app))).toBeInTheDocument();
    expect(screen.queryByText(openWords.unread)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: openWords.goFor.replace('{{app}}', app) }));
    // The drawer stands on Settings: the setting that says who can write is there.
    expect(await screen.findByRole('button', { name: new RegExp(strings['set.n.dm_policy']) }, { timeout: 20000 })).toBeInTheDocument();
  });

  it('no chat app is named when none is open, or while visitors are on', async () => {
    for (const state of ['linkPrivate', 'channelOwnerlessOpen']) {
      const { unmount } = await linkTab(state);
      await screen.findByRole('heading', { name: strings['linkGlance.title'] });
      expect(screen.queryByRole('button', { name: new RegExp(`^${openWords.go}`) })).toBeNull();
      unmount();
    }
  });

  it('a working link with visitors on shows no private note', async () => {
    await linkTab('idle');
    await screen.findByRole('heading', { name: strings['linkGlance.title'] });
    expect(screen.queryByText(peerStrings['peers.private'])).toBeNull();
  });
});

describe('what else says visitors are off', () => {
  const section = async (key: keyof typeof strings) => within((await screen.findByRole('heading', { name: strings[key] })).closest('section') as HTMLElement);
  const rowMenu = async (kind: 'chat' | 'mcp') => {
    return pickUse(kind);
  };

  it('the Keys section says the saved keys are paused until visitors are on, and only then', async () => {
    await linkTab('linkPrivate');
    expect((await section('keys.heading')).getByText(strings['keys.visitorsOff'])).toBeInTheDocument();
  });

  it('with visitors on, the Keys section has no such notice', async () => {
    await linkTab('idle');
    expect((await section('keys.heading')).queryByText(strings['keys.visitorsOff'])).toBeNull();
  });

  it('over Open and Save as HTML it says they work once visitors are on; an address a program calls has neither, nor the line', async () => {
    await linkTab('linkPrivate');
    const card = await rowMenu('chat');
    expect(card.getByText(strings['addr.worksOnceVisitors'])).toBeInTheDocument();
    expect(card.getByRole('button', { name: strings['link.any.open.chat'] })).toBeInTheDocument();
    await rowMenu('mcp');
    expect(card.queryByText(strings['addr.worksOnceVisitors'])).toBeNull();
  });

  it('the how-to drawer with the test commands says they work once visitors are on', async () => {
    await linkTab('linkPrivate');
    const drawer = await openUsageOf('mcp');
    expect(within(drawer).getByText(strings['keys.visitorsOff'])).toBeInTheDocument();
  });

  it('Revoke all keys says the permissions for other Bots to ask this Bot go too', async () => {
    await linkTab('idle');
    const head = within((await screen.findByRole('heading', { name: strings['keys.heading'] })).closest('header') as HTMLElement);
    await userEvent.click(head.getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['keys.revokeAll']}`) }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(strings['keys.revokeAllPairs']);
  });

  it('Panic says the permissions for other Bots to ask this Bot go too', async () => {
    await linkTab('idle');
    const head = within((await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement);
    await userEvent.click(head.getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['panic.button']}`) }));
    const dialog = await screen.findByRole('alertdialog', { name: strings['panic.confirmTitle'] });
    expect(dialog).toHaveTextContent(strings['keys.revokeAllPairs']);
  });

  it('the Link off and Visitors off texts tell the two apart: the page stays up with the link off, and is hidden with visitors off', () => {
    // The page itself does not know the link is off: only a chat started from it says so.
    expect(strings['link.offPage']).toBe("The Bot's page stays up, and a chat started from it says the Bot is turned off.");
    expect(strings['link.offBody']).not.toMatch(/page/i);
    expect(strings['link.visitors.off']).toMatch(/visitor keys and the Bot's page don't work/);
    // The switch does not close the chat apps or a phone line: the text may not call the Bot private.
    expect(strings['link.visitors.off']).not.toMatch(/private/i);
    expect(strings['link.visitors.off']).toMatch(/Chat apps and phone lines keep their own settings/);
    expect(strings['addr.visitorsOffDesc']).toMatch(/Chat apps keep their own settings/);
  });
});

describe('the private state outside the Link tab', () => {
  it('the Bot\'s details name the link "Your Bots only" instead of Active', async () => {
    await renderPage(page, { state: 'linkPrivate', path: `/bots?sel=${encodeURIComponent(CHIEF)}&details=1` });
    const side = await screen.findByRole('complementary', { name: strings['rail.details'] });
    expect(await within(side).findByRole('button', { name: strings['rail.linkOpen'].replace('{{status}}', strings['link.private']) })).toHaveTextContent(strings['link.private']);
  });

  it('the list\'s Link column says "Your Bots only" for that Bot', async () => {
    await renderPage(page, { state: 'linkPrivate', path: '/bots?view=all' });
    await userEvent.click(await screen.findByRole('radio', { name: /^List$/i }));
    await screen.findByRole('columnheader', { name: strings['col.link'] });
    const row = (await screen.findAllByRole('row')).find((r) => within(r).queryByText('Chief'));
    expect(row).toBeDefined();
    expect(within(row as HTMLElement).getByText(strings['link.private'])).toBeInTheDocument();
  });
});

describe('the switches say exactly what they do', () => {
  const menuItem = (label: string) => screen.getAllByRole('menuitem').find((i) => (i.textContent ?? '').startsWith(label));

  it('a frozen link can still turn visitors off: the item is enabled and sends visitors_enabled: false at once', async () => {
    await openMenu('linkFrozen');
    const off = menuItem(strings['addr.visitorsOff']);
    expect(off).toBeDefined();
    expect(off).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(off!);
    await waitFor(() => expect(W.sent).toEqual([{ visitors_enabled: false }]));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a frozen link still keeps Turn visitors on and Turn link off disabled, saying why', async () => {
    await openMenu('linkFrozenPrivate');
    expect(menuItem(strings['addr.visitorsOn'])).toHaveAttribute('aria-disabled', 'true');
    expect(menuItem(strings['addr.turnOff'])).toHaveAttribute('aria-disabled', 'true');
  });

  it('Turn link off on a private link does not say the page stays up (the page is hidden already)', async () => {
    await openMenu('linkPrivate');
    await userEvent.click(menuItem(strings['addr.turnOff'])!);
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(strings['link.offBody']);
    expect(dialog).not.toHaveTextContent(strings['link.offPage']);
  });

  it('Turn visitors on, with the link off, says visitor keys work once the link is on too', async () => {
    await openMenu('linkOffPrivate');
    expect(menuItem(strings['addr.visitorsOn'])).toHaveTextContent(strings['addr.visitorsOnDescLinkOff']);
    expect(strings['addr.visitorsOnDescLinkOff']).toBe('Visitor keys work once the link is on too.');
  });

  it('Turn visitors on, with the link on, keeps its own words', async () => {
    await openMenu('linkPrivate');
    expect(menuItem(strings['addr.visitorsOn'])).toHaveTextContent(strings['addr.visitorsOnDesc']);
    expect(menuItem(strings['addr.visitorsOn'])).not.toHaveTextContent(strings['addr.visitorsOnDescLinkOff']);
  });

  it('the empty Keys message is about visitors only (your own Bots you allowed need no key)', () => {
    expect(strings['keys.emptyBody']).toBe("Visitors can't use the link until you make a key.");
  });

  it('the Cards view says "Your Bots only" with the lock for a private link, never "Public link"', async () => {
    await renderPage(page, { state: 'linkPrivate', path: '/bots?view=all' });
    await userEvent.click(await screen.findByRole('radio', { name: /^Cards$/i }));
    const chief = await within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name: /Chief/ });
    expect(within(chief).getByText(strings['link.private'])).toBeInTheDocument();
    expect(within(chief).queryByText(strings['reach.link'])).toBeNull();
    // The lock beside the words (the kit draws `lock` with the sign "vault"), not the globe ("web") of a public link.
    const mark = within(chief).getByText(strings['link.private']).parentElement?.querySelector('svg');
    expect(mark).toHaveAttribute('data-sign', 'vault');
  });

  it('the Cards view still says "Public link" for a link with visitors on', async () => {
    await renderPage(page, { state: 'idle', path: '/bots?view=all' });
    await userEvent.click(await screen.findByRole('radio', { name: /^Cards$/i }));
    const chief = await within(await screen.findByRole('table', { name: strings.title })).findByRole('row', { name: /Chief/ });
    expect(within(chief).getByText(strings['reach.link'])).toBeInTheDocument();
    expect(within(chief).queryByText(strings['link.private'])).toBeNull();
  });
});

describe('the Visitors switch through the Hub request path', () => {
  it('the link route sends visitors_enabled in the PATCH body, and the answer is read back as visitors off', async () => {
    boot();
    const id = 'bu_' + '44'.repeat(12);
    onFetch(() => ({ status: 200, body: { success: true, data: { id, label: 'quiet-otter-17', url: 'https://quiet-otter-17.hoody.bot', status: 'active', owner_enabled: true, visitors_enabled: false, cors: false, limits: {}, keys: [] } } }));
    const raw = await api(ROUTES.urlPatch, { params: { id }, body: { visitors_enabled: false } });
    const sent = calls.find((c) => c.method === 'PATCH');
    expect(sent).toBeDefined();
    expect(new URL(sent!.url, 'https://api.cloud.test').pathname).toMatch(new RegExp(`/bot-urls/${id}$`));
    expect(sent!.body).toEqual({ visitors_enabled: false });
    expect(linkOf((raw as { data: Record<string, unknown> }).data).visitors).toBe(false);
    expect(linkOf({ id, owner_enabled: true }).visitors).toBe(true);
  });
});

// What each language said before: that the page itself shows the link is off (it does not).
const OLD_PAGE_CLAIM: Record<string, string> = {
  en: "The Bot's page stays up and says it is off.",
  de: 'Die Seite des Bots bleibt erreichbar und zeigt, dass er ausgeschaltet ist.',
  es: 'La página del Bot sigue disponible e indica que está desactivado.',
  fr: 'La page du Bot reste en ligne et indique qu’il est désactivé.',
  id: 'Halaman Bot tetap ada dan menyatakan bahwa Bot sedang nonaktif.',
  it: 'La pagina del Bot resta online e indica che è disattivato.',
  ja: 'Botのページは表示されたままで、オフであることを伝えます。',
  ko: 'Bot의 페이지는 그대로 열려 있고 꺼져 있다고 알려줘요.',
  'pt-BR': 'A página do Bot continua no ar e avisa que ele está desativado.',
  tr: "Bot'un sayfası açık kalır ve kapalı olduğunu belirtir.",
  'zh-Hans': 'Bot 的页面仍可访问，并显示它已关闭。',
  ar: 'تبقى صفحة الـ Bot متاحة وتوضح أنه معطّل.',
};

const OWN = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });
const PEERS = import.meta.glob<{ default: Record<string, string> }>('./parts/Peers.strings.*.json', { eager: true });

describe('the Visitors texts in every language', () => {
  const LANGS = ['ar', 'de', 'en', 'es', 'fr', 'id', 'it', 'ja', 'ko', 'pt-BR', 'tr', 'zh-Hans'];
  const KEYS = ['addr.visitorsOnDescLinkOff', 'keys.emptyBody', 'linkGlance.visitors', 'link.visitors.on', 'link.visitors.off', 'addr.visitorsOff', 'addr.visitorsOffDesc', 'addr.visitorsOn', 'addr.visitorsOnDesc', 'link.private', 'link.offBody', 'link.offPage', 'keys.visitorsOff', 'addr.worksOnceVisitors', 'keys.revokeAllPairs'];
  it.each(LANGS)('%s carries every Visitors text and the private note', (lang) => {
    const own = OWN[`./strings.${lang}.json`]?.default ?? {};
    const peers = PEERS[`./parts/Peers.strings.${lang}.json`]?.default ?? {};
    for (const k of KEYS) expect(own[k], `${lang} ${k}`).toMatch(/\S/);
    expect(peers['peers.private'], lang).toMatch(/\S/);
    expect(peers['peers.end.answererPrivate'], lang).toContain('{{answerer}}');
    for (const k of ['link.offBody', 'link.offPage']) {
      expect(own[k], `${lang} ${k}`).not.toContain(OLD_PAGE_CLAIM[lang]!);
      expect(own[k], `${lang} ${k}`).not.toMatch(/says it is off/);
    }
    if (lang !== 'en') expect(own['link.visitors.off'], lang).not.toBe(strings['link.visitors.off']);
  });
});
