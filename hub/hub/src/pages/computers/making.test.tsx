// A computer that is being made, on the Computers page: its row says that it is being made, and once that takes longer than a
// minute one quiet sentence above the list (and above the computer's own page) says why, with nothing to press.
import { computerSel, fixtureWorld, LONG_MAKING_MS, reply, answers } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 20000 };
const NEW = { ...computers[0]!, id: '0b'.repeat(12), name: 'birch', project_id: fixtureWorld.projects[0]!.id };
let age = 0;
let status = 'creating';
let more: string[] = [];
const list = () => ['birch', ...more].map((name, i) => ({ ...NEW, id: `${i}b`.repeat(12), name, status, owned_since: new Date(Date.now() - age).toISOString() })).concat(computers[1]! as never);
const rules = () => [reply(routes.list, () => answers.ok({ data: { computers: list(), pagination: { total: list().length, page: 1, limit: 100, totalPages: 1 } } }))];
const open = (path = '/computers') => renderPage(page, { path, rules: rules(), realm: 'all' });
const why = strings['making.long'].replace('{{name}}', 'birch');

beforeEach(() => { age = 0; status = 'creating'; more = []; });

describe('a computer that is being made', () => {
  it('in its first minute: its row says so, and nothing else does', async () => {
    await open();
    expect(await screen.findByText(strings['making.note'], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['state.starting.note'])).toBeNull();
    expect(screen.queryByText(why)).toBeNull();
  }, 40000);

  it('after a minute: one sentence says why it takes so long, with nothing to press in it', async () => {
    age = LONG_MAKING_MS + 5_000;
    await open();
    const note = (await screen.findByText(why, {}, WAIT)).closest('[data-notice]') as HTMLElement;
    expect(note).toHaveAttribute('data-notice', 'calm');
    expect(within(note).queryByRole('button')).toBeNull();
    expect(within(note).queryByRole('link')).toBeNull();
  }, 40000);

  it('four at once: the sentence for two of them, so that the list stays in view; each row says it', async () => {
    age = LONG_MAKING_MS + 5_000;
    more = ['cherry', 'maple', 'willow'];
    await open();
    await screen.findByText(why, {}, WAIT);
    expect(screen.getAllByText((s) => s.endsWith(strings['making.long'].split('{{name}}')[1]!))).toHaveLength(2);
    expect(screen.getAllByText(strings['making.note'])).toHaveLength(4);
  }, 40000);

  it('on its own page too', async () => {
    age = LONG_MAKING_MS + 5_000;
    await open(`/computers?sel=${encodeURIComponent(computerSel(NEW))}`);
    await waitFor(() => expect(screen.getAllByText(why)).toHaveLength(1), WAIT);
  }, 40000);

  it('one that has run before and starts again is starting, not being made', async () => {
    age = 90 * 24 * 3_600_000;
    status = 'starting';
    await open();
    expect(await screen.findByText(strings['state.starting.note'], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(strings['making.note'])).toBeNull();
    expect(screen.queryByText(why)).toBeNull();
  }, 40000);
});
