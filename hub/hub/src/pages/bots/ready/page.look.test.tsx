// The page of one ready-made Bot: the Bot at work first, then what the person does and gets, then the quiet facts, none of
// them lost. And the ways to it: from the page without any Bot, and from New Bot.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import page from '../page';

/** One part of the page, by its title. */
const part = async (name: string) => within(await screen.findByRole('region', { name }, { timeout: 5000 }));

describe('a Bot that keeps watch', () => {
  it('shows its message first, then how it goes, then the facts', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    expect((await part('What you get')).getByText(/is down since/)).toBeVisible();
    const order = screen.getAllByRole('region').map((r) => r.id).filter((id) => id.startsWith('ready-'));
    expect(order).toEqual(['ready-example', 'ready-goes', 'ready-good', 'ready-details']);
  }, 60_000); // the first drawing in this file loads the page's code as well: on a busy computer that alone takes 13 seconds
  it('says what Add asks and what the Bot does then', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    const goes = await part('How it goes');
    for (const line of ['Press Add and answer 1 question', 'Which website should I watch?', 'Looks every 15 minutes', 'Its own program does this, without AI.', 'Writes to you when something is wrong or new', /^In its chat on your Bots page/, /^Writes to you by itself, usually at most \d+ messages a day/]) expect(goes.getByText(line)).toBeVisible();
  });
  it('says under the message what can cost, and when its AI works, and nothing that sounds unfinished', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    const costs = (await part('What you get')).getByRole('list', { name: 'What it costs' });
    expect(within(costs).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Two things can cost money: the AI, paid through the model you choose, and the computer it lives on, which has to stay on.',
      'The AI runs when there is news, and for one short line a week.',
    ]);
  });
  it('a Bot that needs two computers says that both have to stay on', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/backup-keeper' });
    const costs = (await part('What you get')).getByRole('list', { name: 'What it costs' });
    expect(within(costs).getByText(/and the computers it needs, which have to stay on\.$/)).toBeVisible();
  });
  it('keeps what it may touch and its limits, and says that limits are no locks', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    const good = await part('Good to know');
    expect(within(good.getByRole('list', { name: 'What it may touch' })).getByText('Reads public web pages')).toBeVisible();
    expect(within(good.getByRole('list', { name: 'What it is told not to do' })).getByText('Send anything to anyone but you')).toBeVisible();
    expect(good.getByText(/^These are instructions, not locks\./)).toBeVisible();
  });
  it('names its job, its maker and its version once, small, with the details', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    const details = await part('Details');
    // Name and value, each in its own place: no loose line that says both.
    expect(details.getByText('Its job')).toBeVisible();
    expect(details.getByText(/^Watches one website/)).toBeVisible();
    expect(details.getByText('Version')).toBeVisible();
    expect(details.getByText(/^\d+\.\d+\.\d+, by Hoody\./)).toBeVisible();
    expect(screen.getAllByText(/\bby Hoody\b/)).toHaveLength(1);
  });
});

describe('the other two ways', () => {
  it('a Bot that waits for work: the person sends something, then it answers', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/paper-clerk' });
    const steps = (await part('How it goes')).getAllByRole('listitem').map((li) => li.textContent ?? '');
    expect(steps[1]).toContain('Send it a document, or write what you need');
    expect(steps[2]).toContain('Answers you');
    // What it says by itself is said with the step it comes from (its program finds what is due), not with the answer.
    expect(steps[2]).not.toContain('Writes to you by itself');
    expect(steps[3]).toContain('Its own program looks for what is new or due, without AI.');
    expect(steps[3]).toContain('Writes to you by itself');
    expect((await part('What you get')).getByText('Its AI works each time you give it something, and when it has something to tell you by itself, such as a reminder.')).toBeVisible();
  });
  it('a Bot that asks nothing says so', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/server-caretaker' });
    expect((await part('How it goes')).getByText('Press Add. There are no questions')).toBeVisible();
  });
});

describe('the Bot in its working clothes', () => {
  /** The drawings in one part of the page, with their width. */
  const drawings = async (name: string) => {
    const region = await screen.findByRole('region', { name }, { timeout: 5000 });
    expect(within(region).queryByRole('img')).toBeNull();
    return [...region.querySelectorAll('[data-drawing]')].map((svg) => ({ hidden: svg.getAttribute('aria-hidden'), width: svg.getAttribute('width') }));
  };
  it('stands beside its message on its own page, and a screen reader hears nothing of it', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/site-guard' });
    expect(await drawings('What you get')).toEqual([{ hidden: 'true', width: '144' }]);
    expect(document.querySelectorAll('[data-drawing]')).toHaveLength(1);
  });
  it('a Bot nobody drew keeps its mark there', async () => {
    await renderPage(page, { path: '/bots/ready/hoody/paper-clerk' });
    expect(await drawings('What you get')).toEqual([]);
  });
  it('is the picture of each Bot to begin with, for a person without any', async () => {
    await renderPage(page, { path: '/bots', state: 'empty' });
    const picks = await drawings('Good first Bots');
    expect(picks).toHaveLength((await part('Good first Bots')).getAllByRole('button').length);
    expect(new Set(picks.map((p) => p.width))).toEqual(new Set(['96']));
  });
  it('stands small in its row of the list, and a Bot nobody drew has its mark there', async () => {
    await renderPage(page, { path: '/bots/ready' });
    const rowDrawings = (id: string) => [...document.querySelectorAll(`tr[data-row-id="${id}"] [data-drawing]`)].map((svg) => ({ hidden: svg.getAttribute('aria-hidden'), width: svg.getAttribute('width') }));
    await waitFor(() => expect(rowDrawings('hoody/site-guard')).toEqual([{ hidden: 'true', width: '48' }]), { timeout: 5000 });
    expect(document.querySelector('tr[data-row-id="hoody/paper-clerk"]')).not.toBeNull();
    expect(rowDrawings('hoody/paper-clerk')).toEqual([]);
  });
});

describe('the ways to them', () => {
  it('a person without any Bot sees the ones to begin with, and the way to all', async () => {
    await renderPage(page, { path: '/bots', state: 'empty' });
    const picks = await part('Good first Bots');
    expect(picks.getByRole('button', { name: /^Site Guard/ })).toBeVisible();
    expect(picks.getByRole('button', { name: /^Morning Brief/ })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ready-made Bots' })).toBeVisible();
  });
  it('a person with Bots does not', async () => {
    await renderPage(page, { path: '/bots' });
    expect(await screen.findByRole('button', { name: 'Ready-made Bots' }, { timeout: 5000 })).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Good first Bots' })).toBeNull();
  });
});
