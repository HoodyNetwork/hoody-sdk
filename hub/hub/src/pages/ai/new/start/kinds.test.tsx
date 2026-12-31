// The page "New": an agent or a Bot, one text for both. On the fixtures, through the page's own route.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import beforeStrings from '../../../../kit/chat/before/strings.en.json';
import { fixtureWorld } from '@core';
import { interpolate } from '@kit';
import botWords from '../../../bots/parts/newbot2/strings.en.json';
import botStrings from '../../../bots/strings.en.json';
import { links } from '../../links';
import page from '../../page';
import newStrings from '../NewChat.strings.en.json';
import strings from './start.strings.en.json';

const SLOW = { timeout: 15_000 };
const agentTab = () => screen.findByRole('tab', { name: strings['kind.agent'] }, SLOW);
const botTab = () => screen.findByRole('tab', { name: strings['kind.bot'] }, SLOW);
const chatBox = () => screen.findByPlaceholderText<HTMLTextAreaElement>(newStrings.placeholder, undefined, SLOW);
const botBox = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: botWords['job.here'] }, SLOW);
const chosen = async () => ((await agentTab()).getAttribute('aria-selected') === 'true' ? 'agent' : 'bot');
const open = (path: string) => renderPage(page, { path });

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); });

describe('New: agent or Bot', () => {
  it('the address of a new chat opens the agent, and each of the two says in a sentence what it is', async () => {
    await open(links.newChat);
    await chatBox();
    expect(await agentTab()).toHaveAccessibleDescription(strings['kind.agent.says']);
    expect(await botTab()).toHaveAccessibleDescription(`${strings['kind.bot.advised']} ${strings['kind.bot.says']}`);
    expect(await chosen()).toBe('agent');
    expect(screen.queryByRole('button', { name: botStrings['newBot.create'] })).toBeNull();
  }, 60_000);

  it('keeps what was typed when the choice changes, there and back', async () => {
    await open(links.newChat);
    await userEvent.type(await chatBox(), 'Watch my repository');
    await userEvent.click(await botTab());
    const box = await botBox();
    await waitFor(() => expect(box).toHaveValue('Watch my repository'));
    await userEvent.type(box, ' for new issues');
    await userEvent.click(await agentTab());
    await waitFor(async () => expect(await chatBox()).toHaveValue('Watch my repository for new issues'));
  }, 60_000);

  it('keeps the Bot\'s own name too, while the agent is looked at', async () => {
    await open(links.startBot());
    await botBox();
    const name = () => screen.getByRole<HTMLInputElement>('textbox', { name: botStrings['newBot.name'] });
    await userEvent.clear(name());
    await userEvent.type(name(), 'issue-watch');
    await userEvent.click(await agentTab());
    await chatBox();
    await userEvent.click(await botTab());
    await botBox();
    expect(name()).toHaveValue('issue-watch');
  }, 60_000);

  it('the arrow keys choose, and the address says which one', async () => {
    const r = await open(links.newChat);
    (await agentTab()).focus();
    await userEvent.keyboard('{ArrowLeft}');
    await botBox();
    expect(await botTab()).toHaveFocus();
    expect(r.router.state.location.search).toMatchObject({ make: 'bot' });
    await userEvent.keyboard('{ArrowRight}');
    await chatBox();
    expect(r.router.state.location.search).toMatchObject({ make: 'agent' });
  }, 60_000);

  it('the menu\'s "New" opens the one chosen last and names it in the address; every way to a new chat opens the agent', async () => {
    const r = await open(links.newChat);
    await userEvent.click(await botTab());
    await botBox();
    // Another page and back: the same browser, the page drawn anew.
    const to = async (path: string) => {
      await act(async () => { r.router.history.push(links.agents); });
      await waitFor(() => expect(screen.queryByRole('tab', { name: strings['kind.agent'] })).toBeNull(), SLOW);
      await act(async () => { r.router.history.push(path); });
    };
    await to(links.newChat);
    await chatBox();
    await to(links.newChatWith('reviewer'));
    await chatBox();
    // Those were no choice of the person's.
    await to(links.startLast);
    await botBox();
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ make: 'bot' }));
    await userEvent.click(await agentTab());
    await chatBox();
    await to(links.startLast);
    await chatBox();
  }, 120_000);

  it('has the form of a new Bot itself: the name in sight and changeable, and Create asks for what is missing', async () => {
    await open(links.startBot());
    await botBox();
    const name = screen.getByRole<HTMLInputElement>('textbox', { name: botStrings['newBot.name'] });
    const first = name.value;
    expect(first).not.toBe('');
    await userEvent.click(screen.getByRole('button', { name: botStrings['newBot.reroll'] }));
    await waitFor(() => expect(name.value).not.toBe(first));
    await userEvent.click(screen.getByRole('button', { name: botStrings['newBot.create'] }));
    expect(await screen.findByText(botWords['job.missing'])).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  }, 60_000);

  it('the ready-made Bots are one press away, and the way back keeps the text', async () => {
    await open(links.startBot());
    await userEvent.type(await botBox(), 'My own words');
    await userEvent.click(screen.getByRole('button', { name: /ready-made/ }));
    const shelf = await screen.findByRole('dialog', { name: botStrings['newBot.title'] }, SLOW);
    expect(within(shelf).getByRole('group', { name: botWords.shelf })).toBeInTheDocument();
    await userEvent.click(within(shelf).getByRole('radio', { name: botWords['start.own'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(await botBox()).toHaveValue('My own words');
  }, 60_000);

  it('the menu\'s "New" opens a Bot while nobody has chosen, and the address says so', async () => {
    const r = await open(links.startLast);
    await botBox();
    expect(await chosen()).toBe('bot');
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ make: 'bot' }));
  }, 60_000);

  it('has six examples for each of the two: a press fills the box, another one takes its place, own words stay', async () => {
    const { id, name } = fixtureWorld.computers[0]!;
    await renderPage(page, { path: links.startBot(), shell: { realms: [], realmId: 'all', computers: [{ id, name }] } });
    const box = await botBox();
    await userEvent.clear(box);
    const cards = () => within(screen.getByRole('region', { name: beforeStrings.starters })).getAllByRole('button');
    expect(cards()).toHaveLength(6);
    await userEvent.click(screen.getByRole('button', { name: botWords['go.site'] }));
    await waitFor(() => expect(box).toHaveValue(botWords['go.site']));
    expect(box).toHaveFocus();
    const botDisk = interpolate(botWords['go.disk'], { computer: name });
    await userEvent.click(screen.getByRole('button', { name: botDisk }));
    await waitFor(() => expect(box).toHaveValue(botDisk));
    await userEvent.click(await agentTab());
    const chat = await chatBox();
    expect(cards()).toHaveLength(6);
    const disk = interpolate(strings['go.disk'], { computer: name });
    await userEvent.click(screen.getByRole('button', { name: disk }));
    await waitFor(() => expect(chat).toHaveValue(disk));
    await userEvent.click(screen.getByRole('button', { name: strings['go.alias'] }));
    await waitFor(() => expect(chat).toHaveValue(strings['go.alias']));
    await userEvent.type(chat, ' Call it demo.');
    await userEvent.click(screen.getByRole('button', { name: strings['go.all'] }));
    await waitFor(() => expect(chat).toHaveValue(`${strings['go.alias']} Call it demo.\n${strings['go.all']}`));
  }, 60_000);

  it('offers an example for the Bot too: a press writes it into the field, and it is gone beside a written text', async () => {
    await open(`${links.newChat}?make=bot`);
    const box = await botBox();
    // A message not sent is kept from page to page: the test before left one.
    await userEvent.clear(box);
    const shown = box.placeholder;
    await userEvent.click(await screen.findByRole('button', { name: botWords['job.use.this'] }));
    await waitFor(() => expect(box).toHaveValue(shown));
    expect(screen.queryByRole('button', { name: botWords['job.use.this'] })).toBeNull();
  }, 60_000);

  it('the clock lists the messages sent before, and finds them by a word', async () => {
    await open(links.newChat);
    await chatBox();
    await userEvent.click(screen.getByRole('button', { name: beforeStrings.open }));
    const list = await screen.findByRole('list', { name: beforeStrings.open }, SLOW);
    expect(within(list).getAllByRole('listitem').length).toBeGreaterThan(1);
    await userEvent.type(screen.getByRole('searchbox', { name: beforeStrings.search }), 'no message holds this');
    expect(await screen.findByText(beforeStrings.nothing)).toBeInTheDocument();
  }, 60_000);

  it('tells the whole difference in three rows on one press', async () => {
    await open(links.newChat);
    const more = await screen.findByRole('button', { name: strings.diff }, SLOW);
    expect(screen.queryByRole('table')).toBeNull();
    await userEvent.click(more);
    expect(within(screen.getByRole('table')).getAllByRole('rowheader')).toHaveLength(3);
    await userEvent.click(more);
    expect(screen.queryByRole('table')).toBeNull();
  }, 60_000);
});
