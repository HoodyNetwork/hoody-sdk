// Vitest: a Bot's page on the web after the terminal recheck of its header, confirms, Link and keys, and Work.
//   - A paused Bot says so at the message box, with why; a Fix reason stands in the header beside its button.
//   - The Stop and Restart confirms name the Bot; Stop sends the reader to the tab by its name, Work.
//   - An agent too old: each turned-off item of the Bot's menu says why; an expired key's Pause and a frozen link's switch say why too.
//   - Work: a task that waits on the person has the warn icon in its State, not the dot.
//   - On the Bot's other pages the notice stands under the header.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = (extra = '') => `/bots?sel=${encodeURIComponent(CHIEF)}${extra}`;
const header = async () => (await screen.findByRole('heading', { level: 2, name: 'Chief' })).closest('header') as HTMLElement;

describe('the Bot header', () => {
  it('a paused Bot says so once, at the message box, with why: that is where the person answers it', async () => {
    await renderPage(page, { state: 'paused', path: at() });
    await header();
    const note = (await screen.findByText(strings['bot.pausedTitle'])).closest('[data-state-note="paused"]') as HTMLElement;
    expect(note).not.toBeNull();
    // The reason stands under it: how many turns it took alone, or that it reached its limit.
    expect(note.querySelectorAll('p')).toHaveLength(2);
    expect(note.querySelectorAll('p')[1]!.textContent).not.toBe('');
    expect(screen.getAllByText(strings['bot.pausedTitle'])).toHaveLength(1);
  });

  it('a Fix reason is said in the header, beside the button that leads to it', async () => {
    await renderPage(page, { state: 'chatAppAttention', path: at() });
    const h = within(await header());
    expect(h.getByText(strings['bot.why.awaiting_owner'])).toBeInTheDocument();
    expect(h.getByRole('button', { name: strings['bot.primary.fixApps'] })).toBeInTheDocument();
  });

  it('on the Bot\'s other pages the paused notice stands under the header, not at a message box that is not there', async () => {
    await renderPage(page, { state: 'paused', path: at('&tab=work') });
    const h = await header();
    const notice = await screen.findByText(strings['bot.pausedTitle']);
    expect(h.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(notice.closest('[data-say-dock]')).toBeNull();
  });
});

describe('the confirms and the menu', () => {
  it('Stop names the Bot and the Tasks tab', async () => {
    await renderPage(page, { state: 'working', path: at('&do=stop') });
    const d = await screen.findByRole('alertdialog', { name: 'Stop what Chief is doing?' });
    expect(d.textContent).toContain(`under ${strings['tab.work']}.`);
    expect(d.textContent).not.toContain('Work in progress');
  });

  it('Restart names the Bot', async () => {
    await renderPage(page, { state: 'idle', path: at('&do=reset') });
    expect(await screen.findByRole('alertdialog', { name: 'Restart the conversation with Chief?' })).toBeTruthy();
  });

  it('an agent too old: the turned-off items say why', async () => {
    await renderPage(page, { state: 'noExpect', path: at() });
    await userEvent.click(within(await header()).getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu');
    for (const k of ['conv.reset', 'conv.purge', 'danger.delete'] as const) {
      const item = within(menu).getByRole('menuitem', { name: new RegExp(strings[k]) });
      expect(item.getAttribute('aria-disabled')).toBe('true');
      // Said on the item's own line, or once for its section (a reason two items share): either way it describes it.
      expect(item).toHaveAccessibleDescription(expect.stringContaining(strings['menu.needsUpdate']));
    }
  });
});

describe('Link and keys', () => {
  it("an expired key's Pause is turned off and says why", async () => {
    await renderPage(page, { state: 'idle', path: at('&tab=link') });
    const table = await screen.findByRole('table', { name: /^\d+ keys?$/ });
    await userEvent.click(within(within(table).getByRole('row', { name: /old demo/ })).getByRole('button', { name: 'Row actions' }));
    const item = await screen.findByRole('menuitem', { name: new RegExp(`^${strings['key.pause']}`) });
    expect(item.getAttribute('aria-disabled')).toBe('true');
    expect(item).toHaveAccessibleDescription(expect.stringContaining(strings['key.expiredWhy']));
  });
  it("a frozen link's Turn off is turned off and says what to do", async () => {
    await renderPage(page, { state: 'linkFrozen', path: at('&tab=link') });
    const head = (await screen.findByRole('heading', { name: strings['linkGlance.title'] })).closest('header') as HTMLElement;
    await userEvent.click(within(head).getByRole('button', { name: 'More actions' }));
    const item = await screen.findByRole('menuitem', { name: new RegExp(`^${strings['addr.turnOff']}`) });
    expect(item.getAttribute('aria-disabled')).toBe('true');
    expect(item).toHaveAccessibleDescription(expect.stringContaining(strings['linkGlance.frozenNext']));
  });
});

describe('Work', () => {
  it('a task waiting on the person: the warn icon in its State', async () => {
    await renderPage(page, { state: 'working', path: at('&tab=work&wview=list') });
    const pill = (await screen.findByText(strings['work.state.waiting'])).closest('[class*="pill"]') as HTMLElement;
    expect(pill.querySelector('svg')).not.toBeNull();
    expect(pill.querySelector('[class*="dot"]')).toBeNull();
  });
});

