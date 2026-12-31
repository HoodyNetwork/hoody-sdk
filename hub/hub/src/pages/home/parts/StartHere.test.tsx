// The Start here card on Home: which step is next and what it says and offers in each state, the claim's one press on
// the setup screen, Hide and the way back in Customize, what an older stored arrangement does, and one primary button.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, botsListRoute, fixtureWorld, freeTierRoute, noteComputerOpened, portAddress, reply, resetComputerOpened, retrySetupRoute, serversRoute } from '@core';
import { setAskForFixtures } from '@kit/ask';
import { resetActionHolds } from '../data';
import { sent } from '../fixtures';
import now from '../now/strings.en.json';
import page from '../page';
import home from '../strings.en.json';
import { onboardingStrings as started } from '../../onboarding/fixtures.links';
import { tourOpened } from '../view';
import { useWidgetPrefs } from './useWidgetPrefs';
import strings from './start.strings.en.json';
import '../testWaits';

vi.mock('../door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
  resetComputerOpened();
  tourOpened.now = false;
  sent.retry = 0;
});
afterEach(() => {
  setAskForFixtures(false);
  resetComputerOpened();
  document.body.innerHTML = '';
});

const atlas = fixtureWorld.computers[0]!;
const list = () => screen.queryByRole('list', { name: strings.title });
const found = async () => screen.findByRole('list', { name: strings.title });
const steps = () => within(list()!).getAllByRole('listitem');
const stateOf = () => steps().map((li) => li.getAttribute('data-state'));
const primaries = () => [...document.querySelectorAll('[data-variant="primary"]')].filter((e) => e.matches('a, button'));
const openAtlas = () => act(() => noteComputerOpened(portAddress({ id: atlas.project_id } as never, { id: atlas.id, server_name: atlas.server_name } as never, 1, 'terminal')));

let prefs!: ReturnType<typeof useWidgetPrefs>;
function Probe() {
  prefs = useWidgetPrefs();
  return null;
}

describe('a new account with its first computer', () => {
  it('step 1 is done and says where, step 2 is next and opens the desktop here or the terminal in a tab, step 3 waits', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await found();
    expect(stateOf()).toEqual(['done', 'now', 'later']);
    const [server, computer, bot] = steps();
    // Each step has its heading; that one is done is said in words too, not only by its tick.
    expect(steps().map((li) => within(li).getByRole('heading').textContent)).toEqual([strings.server, strings.computer, started['next.bot']]);
    expect(server).toHaveTextContent(home['steps.status.done']);
    expect(computer).not.toHaveTextContent(home['steps.status.done']);
    // The place stands once, also when the server's label holds it already.
    expect(server!.textContent!.split(atlas.server.city).length - 1).toBe(1);
    expect(computer).toHaveAttribute('aria-current', 'step');
    expect(computer).toHaveTextContent('atlas is running.');
    expect(within(computer!).getByRole('link', { name: 'Open atlas' }).getAttribute('href')).toMatch(/desktop/);
    // The box above asks for the first Bot already: the step does not say that it has to wait.
    expect(bot).toHaveTextContent(strings['bot.text']);
    expect(within(bot!).queryByRole('link')).toBeNull();
    expect(screen.getByText('1 of 3 done')).toBeInTheDocument();
  });

  it('the computer opened: step 3 is next, with New Bot', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await found();
    openAtlas();
    await waitFor(() => expect(stateOf()).toEqual(['done', 'done', 'now']));
    expect(steps()[1]).toHaveTextContent('You opened atlas');
    expect(within(steps()[2]!).getByRole('link', { name: home['actions.bot'] }).getAttribute('href')).toMatch(/\/bots\?drawer=new$/);
  });

  it('goes by itself when the first Bot is there too, on the same page, for an account Home saw from its first day', async () => {
    let items: unknown[] = [];
    const { queryClient } = await renderPage(page, { state: 'newAccount', realm: 'all', rules: [reply(botsListRoute, () => answers.ok({ items }) as never)] });
    render(<Probe />);
    act(() => prefs.setFlag('onboarding'));
    await found();
    const again = async (next: unknown[]) => { items = next; await act(async () => { await queryClient.invalidateQueries(); }); };
    // A Bot before the computer was opened: that step is done, and the card stays for the other.
    await again([{ id: 'bot1' }]);
    await waitFor(() => expect(stateOf()).toEqual(['done', 'now', 'done']));
    openAtlas();
    await waitFor(() => expect(list()).toBeNull());
    // The Bot is deleted again: the first day stays over.
    await again([]);
    expect(list()).toBeNull();
  });

  it('has one primary button on the screen: the card’s, with the Ask strip there', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await found();
    // No Bot yet: the strip offers to make the first one.
    await screen.findByRole('button', { name: home['to.goNone'] });
    // The Welcome waits until this card is through or hidden (tour.test.tsx).
    expect(screen.queryByRole('button', { name: home['intro.hideLabel'] })).toBeNull();
    expect(primaries().map((e) => e.textContent)).toEqual(['Open atlas']);
  });

  // A real new account carries the marks Home stored while its computer was being made; the sample account has none.
  it('an account Home saw from its first day has the question over the card too, while the Welcome waits', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    render(<Probe />);
    act(() => { prefs.setFlag('onboarding'); prefs.setFlag('toured'); });
    const card = await found();
    // The first-day title proves that Home reads the mark (the sample account has no name to welcome).
    expect(await screen.findByRole('heading', { level: 1, name: home['ready.title'].replace('{{name}}', atlas.name) })).toBeInTheDocument();
    const ask = await screen.findByRole('button', { name: home['to.goNone'] });
    expect(ask.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The Welcome is known by its Hide: its first line says what the computer does (Welcome.tsx).
    expect(screen.queryByRole('button', { name: home['intro.hideLabel'] })).toBeNull();
    expect(primaries().map((e) => e.textContent)).toEqual(['Open atlas']);
    // The card put away: the Welcome comes, and the question stays.
    act(() => prefs.setStartHidden(true));
    expect(await screen.findByRole('button', { name: home['intro.hideLabel'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: home['to.goNone'] })).toBeInTheDocument();
  });

  it('in one realm no Bot there says nothing of the account: no card for an account Home did not see from day one', async () => {
    await renderPage(page, { state: 'newAccount' });
    await screen.findByRole('list', { name: now.computers });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(list()).toBeNull();
  });

  it('the Welcome, once asked for, stands above the card and offers no second Open', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all', path: '/home?intro=1' });
    const lead = await screen.findByText(home['intro.lead']);
    expect(lead.compareDocumentPosition(await found()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('link', { name: 'Open atlas' })).toHaveLength(1);
  });
});

describe('it never says more than is known', () => {
  it('a Bot list that does not answer: an account Home did not see from day one gets no card', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all', rules: [reply(botsListRoute, answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findByRole('list', { name: now.computers });
    await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
    expect(list()).toBeNull();
  });

  it('a computer still starting offers no Open yet', async () => {
    // All realms: only there Home knows that this is the account's one computer (data.ts firstMaking). The first visit
    // hands over to the tour (tour.test.tsx); this is Home after it.
    tourOpened.now = true;
    await renderPage(page, { state: 'firstMaking', realm: 'all' });
    await found();
    expect(steps()[1]).toHaveTextContent('atlas is starting.');
    expect(within(steps()[1]!).queryByRole('link')).toBeNull();
  });
});

describe('on the setup screen', () => {
  it('a server ready to claim: the card holds the one Claim button, and it sends once', async () => {
    await renderPage(page, { state: 'heldClaim', realm: 'all' });
    await found();
    expect(stateOf()).toEqual(['now', 'later', 'later']);
    const claim = screen.getAllByRole('button', { name: home['setup.heldClaim.claim'] });
    expect(claim).toHaveLength(1);
    expect(steps()[0]).toContainElement(claim[0]!);
    await userEvent.click(claim[0]!);
    await waitFor(() => expect(sent.retry).toBe(1));
    // Pressed again while it still stands there: within the minute nothing more is sent (data.ts claimRetryMinute).
    const again = screen.queryByRole('button', { name: home['setup.heldClaim.claim'] });
    if (again) await userEvent.click(again);
    await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
    expect(sent.retry).toBe(1);
  });

  it('while a person waits: step 1 says "On the waiting list" and offers nothing; what happens now stands once, on the panel', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    await found();
    expect(stateOf()).toEqual(['wait', 'later', 'later']);
    expect(steps()[0]).toHaveTextContent(strings['server.waiting']);
    expect(steps()[0]).not.toHaveTextContent(strings['server.skip'].replace('{{state}}', strings['server.waiting']));
    expect(steps()[0]).not.toHaveTextContent(strings.busy);
    expect(screen.getAllByText(home['setup.waiting.title'])).toHaveLength(1);
    expect(within(list()!).queryByText(home['setup.waiting.title'])).toBeNull();
    expect(within(list()!).queryByRole('button')).toBeNull();
    expect(within(list()!).queryByRole('link')).toBeNull();
  });

  it('card and list never offer the same thing: the list under the panel holds only what works without a computer, none of it a step of the card', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all' });
    await found();
    // One list of that name: findByRole fails on a second.
    const other = await screen.findByRole('list', { name: started['do.title'] }, { timeout: 10_000 });
    const offered = within(other).getAllByRole('link').map((a) => a.textContent);
    expect(offered).toEqual([started['do.mail'], started['do.domains']]);
    for (const title of [strings.server, strings.computer, started['next.bot']]) {
      expect(list()).toHaveTextContent(title);
      expect(offered).not.toContain(title);
    }
  });

  it('when the person has to do something, step 1 does not say it is in progress; the panel says what to do', async () => {
    await renderPage(page, { state: 'invite', realm: 'all' });
    await found();
    expect(steps()[0]).toHaveTextContent(strings.server);
    expect(steps()[0]).not.toHaveTextContent(strings.busy);
    expect(steps()[0]).toHaveTextContent(strings['server.below']);
    expect(screen.getAllByText(started['offer.title'])).toHaveLength(1);
  });

  it('a claim that was refused: the step no longer says that the server is ready, and keeps its button', async () => {
    await renderPage(page, { state: 'heldClaimRefused', realm: 'all' });
    await found();
    expect(steps()[0]).toHaveTextContent(strings['server.ready']);
    await userEvent.click(screen.getByRole('button', { name: home['setup.heldClaim.claim'] }));
    expect(await screen.findByText(home['setup.heldClaim.failed'])).toBeInTheDocument();
    expect(steps()[0]).not.toHaveTextContent(strings['server.ready']);
    expect(within(steps()[0]!).getByRole('button', { name: home['setup.heldClaim.claim'] })).toBeInTheDocument();
  });
});

describe('a free server to claim with no setup screen', () => {
  // The setup state "empty, free to claim" (core setup.ts freeSetup): no hold, no list, no check.
  const free = (answer: () => unknown) => ({
    state: 'capacity', realm: 'all',
    rules: [reply(freeTierRoute, answers.ok({ data: { claim_blocked_reason: 'none' } })), reply(retrySetupRoute, () => { sent.retry += 1; return answer() as never; })],
  });

  it('the card’s button claims it, and does not lead to a form that needs a server', async () => {
    await renderPage(page, free(() => answers.ok({ data: {} })));
    await found();
    expect(stateOf()).toEqual(['now', 'later', 'later']);
    expect(within(steps()[0]!).queryByRole('link')).toBeNull();
    await userEvent.click(within(steps()[0]!).getByRole('button', { name: home['setup.heldClaim.claim'] }));
    await waitFor(() => expect(sent.retry).toBe(1));
  });

  it('refused: the page says so once', async () => {
    await renderPage(page, free(() => answers.refused(403, 'FREE_TIER_HOLD')));
    await found();
    await userEvent.click(within(steps()[0]!).getByRole('button', { name: home['setup.heldClaim.claim'] }));
    expect(await screen.findAllByText(home['setup.heldClaim.failed'])).toHaveLength(1);
    expect(steps()[0]).not.toHaveTextContent(strings['server.ready']);
  });
});

describe('a claimed server that is still being prepared', () => {
  it('keeps the card above its band: the server is there, the computer is in progress', async () => {
    const claimed = { free_eligible: true, free_ineligibility_reason: null, gate_enabled: false, unlocked: false, has_free_server: true, can_claim: false, signup_code_failed: false, hold: null, free_server_waiting: false, claim_check: null, claim_blocked_reason: 'already_claimed' };
    await renderPage(page, {
      state: 'buyer', realm: 'all',
      rules: [
        reply(freeTierRoute, answers.ok({ statusCode: 200, message: 'Free-tier status retrieved', data: claimed })),
        reply(serversRoute, answers.ok({ data: [{ status: 'active', is_free_tier: true, server: { id: 's2', name: 'ash-3', is_vm: true, is_ready: false } }] })),
      ],
    });
    await found();
    expect(stateOf()).toEqual(['done', 'wait', 'later']);
    expect(steps()[1]).toHaveAttribute('aria-current', 'step');
    expect(steps()[1]).toHaveTextContent(strings.busy);
    expect(within(list()!).queryByRole('button')).toBeNull();
  });
});

describe('hiding it', () => {
  it('Hide takes it away; the switch in Customize brings it back', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    const card = (await found()).closest('section') as HTMLElement;
    await userEvent.click(within(card).getAllByRole('button').find((b) => b.getAttribute('aria-haspopup'))!);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings.hide }));
    await waitFor(() => expect(list()).toBeNull());
    await userEvent.keyboard('c');
    const sw = await screen.findByRole('switch', { name: strings.title });
    expect(sw).not.toBeChecked();
    await userEvent.click(sw);
    expect(sw).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: home['customize.done'] }));
    expect(await found()).toBeInTheDocument();
  });

  it('a person who hid First steps does not see it; the old card in a stored order does nothing', async () => {
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await found();
    render(<Probe />);
    const titles = () => [...document.querySelectorAll('section h2')].map((h) => h.textContent);
    const before = titles();
    expect(before).toContain(strings.title);
    act(() => prefs.move([{ key: 'home:steps', size: 's', order: 50 } as never], 'home:steps', 1));
    expect(titles()).toEqual(before);
    act(() => prefs.hide('home:steps'));
    await waitFor(() => expect(list()).toBeNull());
  });
});
