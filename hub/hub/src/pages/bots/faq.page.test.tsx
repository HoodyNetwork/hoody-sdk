// Vitest: where the Bots questions show up. The list of all Bots holds all ten behind the help button of its head, under three headings; the
// empty list opens its question in the list; the link drawers (an address's How to use it among them), the chat-app setup and
// Settings open single answers over the drawer (an overlay, so they peek).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import kitStrings from '@kit/strings.en.json';
import { beforeAll, describe, expect, it } from 'vitest';
import { openPart } from './chatApp.testing';
import { openLinkRow } from './link.testkit';
import { linkCard, openUsageOf } from './linkUse.testing';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const IDS = ['whatIsBot', 'runsOn', 'models', 'autoApprove', 'linkKeys', 'corsLimits', 'saveHtml', 'chatOwner', 'groupChats', 'telegramPrivacy'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
const a = (id: (typeof IDS)[number]) => strings[`faq.${id}.a` as const];
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const at = (extra: string) => `/bots?sel=${encodeURIComponent(CHIEF)}${extra}`;
const peekOf = async () => {
  const dlgs = await screen.findAllByRole('dialog');
  return dlgs[dlgs.length - 1]!;
};
/** The peek holds the whole answer: every paragraph and list line, without the marks of the list and of the bold words. */
const peeksAnswer = async (id: (typeof IDS)[number]) => {
  const peek = await peekOf();
  for (const line of answerLines(a(id))) expect(peek).toHaveTextContent(line);
};
const listed = async () => {
  // One help button in the page's head; pressed, the questions stand closed in its window.
  const help = await waitFor(() => { const el = document.querySelector<HTMLElement>('[data-faq-folded]'); if (!el) throw new Error('no questions button yet'); return el; }, { timeout: 5000 });
  expect(help).toHaveAccessibleName(kitStrings['faq.title']);
  await userEvent.click(help);
  // All of them stand there at once, under their headings.
  for (const g of ['faq.group.bot', 'faq.group.link', 'faq.group.apps'] as const) expect(await screen.findByRole('heading', { name: strings[g] })).toBeVisible();
  for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', String(id === IDS[0]));
};

describe('bots questions in the list pane', () => {
  it('the empty list\'s line opens the answer of what a Bot is', async () => {
    await renderPage(page, { state: 'empty', path: '/bots?view=all' });
    await userEvent.click(await screen.findByRole('link', { name: strings['empty.more'] }));
    await peeksAnswer('whatIsBot');
  });

  it('beside a Bot the rail holds no questions until a link targets them; the Link tab\'s address drawer peeks the links question', async () => {
    await renderPage(page, { path: at('&tab=link') });
    await linkCard();
    expect(screen.queryByRole('heading', { name: 'Questions' })).toBeNull();
    const d = await openUsageOf('mcp');
    await userEvent.click(within(d).getByRole('button', { name: strings['door.why'] })); // the drawer's one closed Why
    await userEvent.click(within(d).getByRole('link', { name: strings['link.any.more'] }));
    await peeksAnswer('linkKeys');
  });
});

describe('bots questions over a drawer (a peek)', () => {
  it('Give it a link: the CORS line peeks the CORS and limits answer', async () => {
    await renderPage(page, { state: 'noKeys', path: at('&drawer=link') });
    const dlg = await screen.findByRole('dialog', { name: strings['giveLink.title'] });
    await openLinkRow(dlg, 'sites');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['giveLink.corsWhy'] })); // the drawer's one closed Why
    await userEvent.click(within(dlg).getByRole('link', { name: strings['limits.more'] }));
    await peeksAnswer('corsLimits');
  });

  it('Limits and websites: the CORS line peeks the CORS and limits answer', async () => {
    await renderPage(page, { path: at('&tab=link&drawer=linkset') });
    const dlg = await screen.findByRole('dialog', { name: strings['linkSet.title'] });
    await userEvent.click(within(dlg).getByRole('button', { name: strings['linkSet.why'] })); // the drawer's one closed Why
    await userEvent.click(within(dlg).getByRole('link', { name: strings['limits.more'] }));
    await peeksAnswer('corsLimits');
  });

  it("chat-app setup: the owner step's why peeks who becomes the owner", async () => {
    await renderPage(page, { state: 'channelOwnerless', path: at('&tab=apps&app=ch-tg') });
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(strings['setup.owner.why']) }));
    await userEvent.click(within(dlg).getByRole('link', { name: strings['flow.owner.more'] }));
    await peeksAnswer('chatOwner');
  });

  it("chat-app setup with Telegram privacy on: the privacy step's why peeks why groups need privacy off", async () => {
    await renderPage(page, { state: 'channelGroupAsks', path: at('&tab=apps&app=ch-tg') });
    const dlg = await openPart('reads');
    await userEvent.click(within(dlg).getByRole('button', { name: new RegExp(strings['setup.privacy.why']) }));
    await userEvent.click(within(dlg).getByRole('link', { name: strings['flow.privacy.more'] }));
    await peeksAnswer('telegramPrivacy');
  });

  it('Settings > Model: the line peeks which model does what', async () => {
    await renderPage(page, { path: at('&settings=model') });
    const dlg = await screen.findByRole('dialog');
    await userEvent.click(await within(dlg).findByRole('button', { name: strings['model.whyQ'] }));
    await userEvent.click(within(dlg).getByRole('link', { name: strings['model.more'] }));
    await peeksAnswer('models');
  });
});
