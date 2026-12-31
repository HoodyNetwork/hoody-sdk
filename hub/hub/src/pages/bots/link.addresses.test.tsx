// Vitest: the addresses of a Bot link. The Link tab shows one at a time, the address of the use that is picked: every one
// is copied, only the chat page and the skill file open, and each has a "How to use" drawer with its own examples. Built
// only from a plain https origin; anything else gives none (never a guessed address).
import { renderPage, screen, userEvent, within } from '@app/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { linkCard, openUsageOf, pickUse } from './linkUse.testing';
import { botOrigin, linkAddresses } from './logic';
import page from './page';
import modelWords from './parts/link/asModel.strings.en.json';
import linkWords from './parts/link/Link.strings.en.json';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

describe('the address of a link', () => {
  it('is a plain https origin: lower case, any path dropped, nothing else', () => {
    expect(botOrigin('https://Chief-Shop.hoody.bot')).toBe('https://chief-shop.hoody.bot/');
    expect(botOrigin('https://chief-shop.hoody.bot/v1/models')).toBe('https://chief-shop.hoody.bot/');
    for (const bad of ['', 'http://a.hoody.bot', 'https://user:pw@a.hoody.bot', 'https://a.hoody.bot:8443', 'https://a.hoody.bot/?x=1', 'https://a.hoody.bot/#k', 'https://localhost', 'javascript:alert(1)', 'https://a b.hoody.bot']) {
      expect(botOrigin(bad), bad).toBeNull();
    }
  });

  it('gives the five addresses, and only the chat page and the skill open', () => {
    expect(linkAddresses('https://chief-shop.hoody.bot')).toEqual([
      { id: 'chat', value: 'https://chief-shop.hoody.bot/', open: 'https://chief-shop.hoody.bot/' },
      { id: 'openai', value: 'https://chief-shop.hoody.bot/v1' },
      { id: 'anthropic', value: 'https://chief-shop.hoody.bot' },
      { id: 'mcp', value: 'https://chief-shop.hoody.bot/mcp' },
      { id: 'skill', value: 'https://chief-shop.hoody.bot/SKILL.md', open: 'https://chief-shop.hoody.bot/SKILL.md' },
    ]);
    expect(linkAddresses('http://nope')).toEqual([]);
  });
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const KIND_IDS = ['chat', 'openai', 'anthropic', 'mcp', 'skill'] as const;
const ENDS = { chat: '/', openai: '/v1', anthropic: '', mcp: '/mcp', skill: '/SKILL.md' } as const;
const ADDRESS = /^https:\/\/[a-z-]+\.hoody\.bot(\/\S*)?$/;

describe('the link tab: one address for the use that is picked', () => {
  const addresses = async (state?: string) => {
    await renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
    return within(await linkCard());
  };

  it('asks how the link is to be used: the browser first, which is picked, as a model second, then the others', async () => {
    const card = await addresses();
    const uses = within(card.getByRole('radiogroup', { name: linkWords.how })).getAllByRole('radio');
    expect(uses.map((u) => u.closest('label')?.textContent ?? u.textContent)).toEqual(KIND_IDS.flatMap((id) => [strings[`addr.works.${id}`], ...(id === 'chat' ? [modelWords.name] : [])]));
    expect(card.getByRole('radio', { name: strings['addr.works.chat'] })).toBeChecked();
  });

  it.each(KIND_IDS)('%s: its one address whole, its one step, and a copy of exactly that address', async (id) => {
    const card = await addresses();
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    await pickUse(id);
    const shown = card.getAllByText(ADDRESS);
    expect(shown).toHaveLength(1);
    expect(shown[0]!.textContent).toMatch(new RegExp(`\\.hoody\\.bot${ENDS[id].replace('.', '\\.')}$`));
    // An address wraps, never cut: its end tells one from the next. It is plain text, no link.
    expect(shown[0]!.className).toMatch(/url/);
    expect(shown[0]!.closest('a')).toBeNull();
    const step = (kind: (typeof KIND_IDS)[number]) => linkWords[kind === 'chat' ? 'use.chat.web' : `use.${kind}` as const];
    expect(card.getByText(step(id))).toBeInTheDocument();
    for (const other of KIND_IDS) if (other !== id) expect(card.queryByText(step(other))).toBeNull();
    await userEvent.click(card.getByRole('button', { name: linkWords.copy }));
    expect(write).toHaveBeenLastCalledWith(shown[0]!.textContent);
  });

  it('only the chat page and the skill file can be opened', async () => {
    const card = await addresses();
    await pickUse('chat');
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    await userEvent.click(card.getByRole('button', { name: strings['link.any.open.chat'] }));
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/[a-z-]+\.hoody\.bot\/$/), '_blank', 'noopener,noreferrer');
    await pickUse('openai');
    expect(card.queryByRole('button', { name: /^Open/ })).toBeNull();
    open.mockRestore();
  });

  it('How to use opens that address with its examples: curl and the OpenAI SDK for the OpenAI-compatible one', async () => {
    await addresses();
    const d = await openUsageOf('openai');
    expect(within(d).getByRole('heading', { name: strings['connect.kind.curl'] })).toBeInTheDocument();
    expect(within(d).getByRole('heading', { name: strings['connect.kind.openai'] })).toBeInTheDocument();
    expect(within(d).queryByRole('heading', { name: strings['connect.kind.mcp'] })).toBeNull();
    expect(d.textContent).toMatch(/https:\/\/[a-z-]+\.hoody\.bot\/v1\/chat\/completions/);
    expect(d.textContent).not.toMatch(/EXAMPLEnotArealKey/);
    // the links question ends the drawer's one closed Why
    await userEvent.click(within(d).getByRole('button', { name: strings['door.why'] }));
    expect(within(d).getByRole('link', { name: strings['link.any.more'] })).toBeInTheDocument();
  });

  it('the chat page\'s drawer opens it and has its inline QR code, and no example', async () => {
    await addresses();
    const d = await openUsageOf('chat');
    expect(within(d).getByRole('link', { name: strings['link.any.open.chat'] })).toHaveAttribute('href', expect.stringMatching(/^https:\/\/[a-z-]+\.hoody\.bot\/$/));
    expect(within(d).getByRole('heading', { name: strings['link.door.qrTitle'] })).toBeInTheDocument();
    expect(within(d).getByRole('img', { name: strings['keyShare.qrPlainLabel'] })).toBeInTheDocument();
    expect(within(d).queryByRole('heading', { name: strings['connect.kind.curl'] })).toBeNull();
  });

  // Every use, not a sample: which ones open, which examples each drawer shows, and where the QR code is.
  const EXPECT = {
    chat: { open: 'link.any.open.chat', examples: [], qr: true },
    openai: { open: null, examples: ['curl', 'openai'], qr: false },
    anthropic: { open: null, examples: ['anthropic'], qr: false },
    mcp: { open: null, examples: ['mcp'], qr: false },
    skill: { open: 'link.any.open.skill', examples: [], qr: false },
  } as const;
  const KINDS = ['curl', 'openai', 'anthropic', 'mcp'] as const;
  it.each(KIND_IDS)('%s: its Open, its drawer\'s examples and QR code', async (id) => {
    const want = EXPECT[id];
    const card = await addresses();
    await pickUse(id);
    if (want.open) expect(card.getByRole('button', { name: strings[want.open] })).toBeInTheDocument();
    else expect(card.queryByRole('button', { name: /^Open/ })).toBeNull();
    const d = await openUsageOf(id);
    const shown = KINDS.filter((k) => within(d).queryByRole('heading', { name: strings[`connect.kind.${k}`] }) !== null);
    expect(shown).toEqual(want.examples);
    expect(within(d).queryByRole('img', { name: strings['keyShare.qrPlainLabel'] }) !== null).toBe(want.qr);
    expect(d.textContent).not.toMatch(/EXAMPLEnotArealKey/);
  });

  it('says there is no address when the link has none, asks nothing and has nothing to copy', async () => {
    const card = await addresses('linkNoZone');
    expect(screen.getByText(strings['link.any.noAddress'])).toBeInTheDocument();
    expect(card.queryByRole('radiogroup')).toBeNull();
    expect(card.queryByRole('button', { name: linkWords.copy })).toBeNull();
  });
});
