// What a person reads on the page of one ready-made Bot.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import page from '../page';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready')]);
}, 60_000);

const at = (path: string) => renderPage(page, { path: `/bots${path}` });

describe('the page of one', () => {
  const section = (name: string) => within(screen.getByRole('region', { name }));

  /** One of the short lists inside a part. */
  const facts = (part: string, name: string) => within(section(part).getByRole('list', { name }));

  it('says what Site Guard writes, does, asks, touches, leaves alone and costs', async () => {
    await at('/ready/hoody/site-guard');
    await screen.findByRole('heading', { level: 1, name: 'Site Guard' });
    expect(section('What you get').getByText(/is down since/)).toBeInTheDocument();
    expect(section('How it goes').getByText('Checks every 15 minutes for what is new or due')).toBeInTheDocument();
    expect(section('How it goes').getByText('Writes to you by itself, usually at most 4 messages a day. Urgent news comes in addition.')).toBeInTheDocument();
    expect(section('How it goes').getByText('Which website should I watch?')).toBeInTheDocument();
    const touch = facts('Good to know', 'What it may touch');
    expect(touch.getByText('No sign-in needed')).toBeInTheDocument();
    expect(touch.getByText('Runs its programs without asking you each time')).toBeInTheDocument();
    expect(touch.queryByText(/Needs \d computer/)).toBeNull();
    expect(facts('Good to know', 'What it is told not to do').getByText('Send anything to anyone but you')).toBeInTheDocument();
    expect(section('Good to know').getByText(/^These are instructions, not locks\./)).toBeInTheDocument();
    const costs = facts('What you get', 'What it costs');
    expect(costs.getByText('The AI runs when there is news, and for one short line a week.')).toBeInTheDocument();
    expect(costs.queryByText(/not measured/)).toBeNull();
    expect(costs.queryByText(/each time you give it something/)).toBeNull();
  });

  it('says that Server Caretaker asks nothing at the start and asks before a repair', async () => {
    await at('/ready/hoody/server-caretaker');
    await screen.findByRole('heading', { level: 1, name: 'Server Caretaker' });
    expect(section('How it goes').getByText('Press Add. There are no questions')).toBeInTheDocument();
    expect(facts('Good to know', 'What it may touch').getByText('Asks you first: every repair')).toBeInTheDocument();
    expect(facts('Good to know', 'What it may touch').queryByText('Runs its programs without asking you each time')).toBeNull();
  });

  it('says that Backup Keeper needs two computers, and Paper Clerk takes any file', async () => {
    const { unmount } = await at('/ready/hoody/backup-keeper');
    expect(await screen.findByText('Needs 2 computers')).toBeInTheDocument();
    expect(screen.getByText('Checks every hour for what is new or due')).toBeInTheDocument();
    unmount();
    await at('/ready/hoody/paper-clerk');
    expect(await screen.findByText('Accepts any file you send it')).toBeInTheDocument();
    expect(screen.getByText('Its AI works each time you give it something, and when it has something to tell you by itself, such as a reminder.')).toBeInTheDocument();
  });

  it('lets the person read everything it is made with', async () => {
    await at('/ready/hoody/site-guard');
    await screen.findByRole('heading', { level: 1, name: 'Site Guard' });
    expect(section('Details').getByText(/^1\.0\.0, by Hoody\./)).toBeInTheDocument();
    expect(section('Details').queryByText(/changes/i)).toBeNull();
    await userEvent.click(await screen.findByRole('button', { name: 'First message' }));
    expect(await screen.findByText(/Please watch my website \(your answer to: Which website should I watch\?\)\./)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Its programs' }));
    await userEvent.click(await screen.findByRole('button', { name: 'watch.ts' }));
    expect((await screen.findAllByText(/import/)).length).toBeGreaterThan(0);
  });

  it('shows the first message as the Bot gets it: on a page in Turkish with the line that asks for Turkish', async () => {
    installLanguage('tr', {}, ['tr']);
    try {
      await at('/ready/hoody/site-guard');
      await userEvent.click(await screen.findByRole('button', { name: 'First message' }));
      expect(await screen.findByText(/^Please watch my website \(.*\)\.\s+Lütfen bana Türkçe yaz\.$/)).toBeInTheDocument();
    } finally {
      installLanguage('en', null, []);
    }
  });

  it('says that an unknown Bot does not exist, with the way to the list', async () => {
    const { router } = await at('/ready/hoody/nobody');
    expect((await screen.findAllByText('This ready-made Bot does not exist')).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: 'See all ready-made Bots' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots/ready'));
  });
});
