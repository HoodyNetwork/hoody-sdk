// Card.tsx: the frame of the standalone Hub's sign-in screens, laid out like the sign-in page a Hoody serves. The
// states inside it have their own tests (FirstRun.*.test.tsx); this pins the frame: what stands where, and what each
// part is to assistive tech.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import strings from './strings.en.json';

const m = vi.hoisted(() => ({ built: ['en', 'fr', 'ar'], choose: vi.fn(), memory: 'off' as 'off' | 'on' | 'failed' }));
vi.mock('@kit', async (orig) => ({ ...(await orig<typeof Kit>()), hubLanguagesBuilt: () => m.built, chooseLanguage: m.choose }));
vi.mock('./fileMemory', () => ({ fileMemoryState: () => m.memory }));

const { Card } = await import('./Card');
const { FirstRun } = await import('./FirstRun');
const { cardButtons, cardTab, pageControls, pressTab, signInCard, PUBLIC_BAR } = await import('./testCard');

beforeEach(() => {
  m.built = ['en', 'fr', 'ar'];
  m.memory = 'off';
  m.choose.mockReset();
  window.localStorage.clear();
});
afterEach(cleanup);

describe('the sign-in frame', () => {
  it('top to bottom: the logo above the card, then in the card the tabs, the title, the lead, the body, the base with "or", the last line', () => {
    const onOther = vi.fn();
    render(
      <Card title="Sign in" choice={null} tabs={{ current: 'sign-in', onOther }} lead="A lead." base={<p>Other ways</p>} or foot={<p>Last line</p>} language>
        <p>Body</p>
      </Card>,
    );
    const card = signInCard();
    const order = ['Sign up', 'Sign in', 'A lead.', 'Body', 'or', 'Other ways', 'Last line'].map((text) => (text === 'Sign up' ? cardTab('sign-up') : text === 'Sign in' ? screen.getByRole('heading', { level: 1 }) : within(card).getByText(text)) as HTMLElement);
    for (let i = 1; i < order.length; i += 1) {
      expect((order[i - 1] as HTMLElement).compareDocumentPosition(order[i] as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // The language button is not in the card: it stands with the light / dark switch, before it, at the page's top end.
    expect(cardButtons()).toEqual(['Sign up']);
    const language = screen.getByRole('button', { name: 'Language: English' });
    const theme = screen.getByRole('button', { name: 'Dark theme' });
    expect(card.contains(language)).toBe(false);
    expect(screen.getByRole('main').contains(language)).toBe(true);
    expect(language.parentElement).toBe(theme.parentElement);
    expect(language.compareDocumentPosition(theme) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // One look for the two: the kit's quiet button.
    expect(language).toHaveAttribute('data-variant', 'ghost');
    // The title is alone in its row, as on Hoody's own page.
    expect(screen.getByRole('heading', { level: 1 }).parentElement?.querySelector(':scope > h1 + div button')).toBeNull();
    // The logo: above the card, hidden from assistive tech (the h1 names the place).
    const brand = screen.getByRole('main').querySelector('p[aria-hidden="true"]');
    expect(brand?.textContent).toBe('Hoody');
    expect(card.contains(brand)).toBe(false);
  });

  it('the tabs: the state shown is text marked current, the other one a button that leads there; either way round', async () => {
    for (const current of ['sign-in', 'sign-up'] as const) {
      const other = current === 'sign-in' ? 'sign-up' : 'sign-in';
      const onOther = vi.fn();
      render(<Card title="T" choice={null} tabs={{ current, onOther }}><p>Body</p></Card>);
      expect(cardTab(current)?.tagName).toBe('SPAN');
      expect(cardTab(current)).toHaveAttribute('aria-current', 'true');
      expect(cardTab(other)).toBeInstanceOf(HTMLButtonElement);
      expect(cardTab(other)).not.toHaveAttribute('aria-current');
      // Sign in first, whichever is shown.
      expect((cardTab('sign-in') as HTMLElement).compareDocumentPosition(cardTab('sign-up') as HTMLElement) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      await pressTab(other);
      expect(onOther).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it('a card with none of the parts has none of them: no tabs, no lead, no "or", no language button', () => {
    render(<Card title="Open this page on its own" choice={null} focusTitle><p>Body</p></Card>);
    expect(cardTab('sign-in')).toBeNull();
    expect(cardTab('sign-up')).toBeNull();
    expect(cardButtons()).toEqual([]);
    expect(within(signInCard()).queryByText('or')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 }));
  });

  it('"or" stands only on a base', () => {
    render(<Card title="T" choice={null} or><p>Body</p></Card>);
    expect(within(signInCard()).queryByText('or')).toBeNull();
  });

  it('the language button: the flag and the short code, named with the language; a pick goes to chooseLanguage without asking first', async () => {
    render(<Card title="Sign in" choice={null} language><p>Body</p></Card>);
    const button = screen.getByRole('button', { name: 'Language: English' });
    expect(button.textContent).toBe('EN');
    // English is the Union flag, as on the website.
    expect(button.querySelector('svg')?.getAttribute('data-language-flag')).toBe('gb');
    await act(async () => { fireEvent.click(button); });
    const rows = screen.getAllByRole('menuitemradio');
    // Every language the Hub knows, each row with its flag.
    expect(rows.length).toBeGreaterThan(3);
    expect(rows.map((r) => r.textContent)).toEqual(expect.arrayContaining(['English', 'Français', 'العربية']));
    for (const row of rows) expect(row.querySelector('svg')).not.toBeNull();
    // Arabic is a mark of its script, never a country's flag.
    expect(rows.find((r) => r.textContent === 'العربية')?.querySelector('svg')?.getAttribute('data-language-flag')).toBe('ar-script');
    await act(async () => { fireEvent.click(screen.getByRole('menuitemradio', { name: 'Français' })); });
    expect(m.choose).toHaveBeenCalledTimes(1);
    expect(m.choose.mock.calls[0]?.[0]).toBe('fr');
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('a file built with English only shows no language button; nor does a card that does not ask for it', () => {
    m.built = ['en'];
    render(<Card title="Sign in" choice={null} language><p>Body</p></Card>);
    expect(screen.queryByRole('button', { name: /^Language/ })).toBeNull();
    cleanup();
    m.built = ['en', 'fr'];
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    expect(screen.queryByRole('button', { name: /^Language/ })).toBeNull();
  });

  it('a page opened as a file says so in one line under the card, outside it; any other page says nothing', () => {
    const line = strings['file.notice'];
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    expect(screen.queryByText(line)).toBeNull();
    cleanup();
    m.memory = 'on';
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    const note = screen.getByText(line);
    expect(signInCard().contains(note)).toBe(false);
    expect(screen.getByRole('main').contains(note)).toBe(true);
  });
});

describe('the light / dark switch', () => {
  it('one button outside the card, named "Dark theme", pressed in dark; a press writes the Hub\'s own theme choice', async () => {
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    const button = screen.getByRole('button', { name: 'Dark theme' });
    expect(signInCard().contains(button)).toBe(false);
    expect(screen.getByRole('main').contains(button)).toBe(true);
    const was = button.getAttribute('aria-pressed');
    await act(async () => { fireEvent.click(button); });
    expect(screen.getByRole('button', { name: 'Dark theme' }).getAttribute('aria-pressed')).not.toBe(was);
    const now = screen.getByRole('button', { name: 'Dark theme' }).getAttribute('aria-pressed') === 'true' ? 'dark' : 'light';
    expect(window.localStorage.getItem('hub_theme_v1')).toBe(now);
    expect(document.documentElement.getAttribute('data-hx-theme')).toBe(now);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Dark theme' })); });
    expect(window.localStorage.getItem('hub_theme_v1')).toBe(now === 'dark' ? 'light' : 'dark');
  });
});

describe('the Hoody bar', () => {
  it('outside <main>: six links in the order of Hoody\'s own pages, Hub the current one, then the company line; each an absolute https address in a new tab', () => {
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    const bar = screen.getByRole('contentinfo');
    expect(screen.getByRole('main').contains(bar)).toBe(false);
    // Names, not sentences: marked English and left to right in every language.
    expect(bar).toHaveAttribute('lang', 'en');
    expect(bar).toHaveAttribute('dir', 'ltr');
    const links = within(within(bar).getByRole('navigation', { name: 'Hoody' })).getAllByRole('link');
    expect(links.map((a) => a.textContent)).toEqual(['Hub', 'SDK', 'CLI', 'Native binary', 'Skills', 'Docs']);
    expect(links.map((a) => a.getAttribute('href'))).toEqual(PUBLIC_BAR.slice(0, 6).map(([, href]) => href));
    expect(links.map((a) => a.getAttribute('aria-current'))).toEqual(['page', null, null, null, null, null]);
    const all = within(bar).getAllByRole('link');
    expect(all).toHaveLength(7);
    expect(all[6]).toHaveAttribute('href', 'https://hoody.com/');
    expect(all[6]?.closest('p')?.textContent).toBe('Hoody Pte Ltd (Singapore) hoody.com');
    for (const a of all) {
      expect(a).toHaveAttribute('target', '_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
  });
});

describe('the sign-up screen has no Hoody bar (Card bar={false})', () => {
  it('no footer, no bar links; the card and the switch stay', () => {
    render(<Card title="Create your account" choice={null} tabs={{ current: 'sign-up', onOther: vi.fn() }} bar={false}><p>Body</p></Card>);
    expect(screen.queryByRole('contentinfo')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Hoody' })).toBeNull();
    expect(pageControls().links).toEqual([]);
    expect(signInCard()).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Dark theme' })).toBeInTheDocument();
  });
});

describe('the Hoody bar follows the Hoody this page signs in to', () => {
  // Expected addresses are written out here, per platform: never read from SiteBar's own table.
  const OTHER_BAR = [
    ['Hub', 'https://hub.hoody.com/'],
    ['SDK', 'https://sdk.hoody.com/'],
    ['CLI', 'https://cli.hoody.com/'],
    ['Native binary', 'https://install.hoody.com/'],
    ['Skills', 'https://hoody.com/SKILLS/'],
    ['Docs', 'https://docs.hoody.com/'],
    ['hoody.com', 'https://hoody.com/'],
  ] as const;
  const OTHER_API = 'https://api.hoody.com';
  for (const [what, choice, expected] of [
    ['the public platform', { origin: 'https://api.hoody.com', asked: 'default' }, PUBLIC_BAR],
    ['another Hoody deployment, chosen by the link: its own Hub, not the public one', { origin: OTHER_API, asked: 'alt' }, OTHER_BAR],
    ['another Hoody deployment as the built-in server', { origin: OTHER_API, asked: 'default' }, OTHER_BAR],
    ['a server on this machine: the public sites', { origin: 'http://localhost:3000', asked: 'local' }, PUBLIC_BAR],
    ['an unknown domain: the public sites (hosts are proven per platform, never derived)', { origin: 'https://api.example.test', asked: 'default' }, PUBLIC_BAR],
    ['a look-alike host: the public sites', { origin: `${OTHER_API}.example.test`, asked: 'default' }, PUBLIC_BAR],
    ['no choice at all', null, PUBLIC_BAR],
  ] as const) {
    it(what, () => {
      render(<Card title="Sign in" choice={choice}><p>Body</p></Card>);
      const bar = screen.getByRole('contentinfo');
      expect(pageControls(bar).links).toEqual(expected);
      // The company line never follows the deployment.
      expect(within(bar).getByRole('link', { name: 'hoody.com' })).toHaveAttribute('href', 'https://hoody.com/');
    });
  }
});

describe('the old-file screen has no link\'s choice: its bar follows the stored session\'s Hoody', () => {
  const OTHER_BAR = [
    ['Hub', 'https://hub.hoody.com/'],
    ['SDK', 'https://sdk.hoody.com/'],
    ['CLI', 'https://cli.hoody.com/'],
    ['Native binary', 'https://install.hoody.com/'],
    ['Skills', 'https://hoody.com/SKILLS/'],
    ['Docs', 'https://docs.hoody.com/'],
    ['hoody.com', 'https://hoody.com/'],
  ] as const;
  const OTHER_API = 'https://api.hoody.com';
  afterEach(() => { document.body.innerHTML = ''; });

  it('a session on another Hoody deployment: that deployment\'s sites, and no choice band', async () => {
    const { mountOldFile } = await import('./OldFile');
    await act(async () => { mountOldFile(2_000_000_000, OTHER_API); });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings['old.title']);
    expect(pageControls(screen.getByRole('contentinfo')).links).toEqual(OTHER_BAR);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a session on the public platform: the public sites', async () => {
    const { mountOldFile } = await import('./OldFile');
    await act(async () => { mountOldFile(2_000_000_000, 'https://api.hoody.com'); });
    expect(pageControls(screen.getByRole('contentinfo')).links).toEqual(PUBLIC_BAR);
  });
});

describe('a file whose in-memory storage could not be set up keeps nothing, a theme choice included', () => {
  it('no light / dark switch on its card; the browser\'s real storage stays untouched', () => {
    m.memory = 'failed';
    // The guard failed, so localStorage here IS the browser's own, and it is writable.
    expect(window.localStorage.length).toBe(0);
    render(<FirstRun start={{ kind: 'first-run', step: 'blocked', why: 'memory', choice: { origin: 'https://api.hoody.com', asked: 'default' } }} />);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Dark theme' })).toBeNull();
    // Everything that can be pressed on the page: the card's one link out and the bar. No button at all.
    expect(pageControls().buttons).toEqual([]);
    for (const a of screen.getAllByRole('link')) fireEvent.click(a);
    expect(window.localStorage.getItem('hub_theme_v1')).toBeNull();
    expect(window.localStorage.getItem('hub.v3.shell')).toBeNull();
    expect(window.localStorage.length).toBe(0);
  });

  it('a file whose memory works keeps the switch (its choice lives in the page\'s memory)', () => {
    m.memory = 'on';
    render(<Card title="Sign in" choice={null}><p>Body</p></Card>);
    expect(screen.getByRole('button', { name: 'Dark theme' })).toBeInTheDocument();
  });
});
