// The line over the list of computers: it has its place before the list is there, and it names a computer that does not answer at all,
// also when the platform itself knows that computer's version.
// drawn: that the line keeps its place while the list is on its way, and gets its words in it, is only there on the drawn page
import { act } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { answers, containersRoute, fixtureWorld, reply } from '@core';
import { renderPage, screen, waitFor } from '@app/testing';
import states from '@kit/states/Heard.strings.en.json';
import page from './page';

const silent = vi.hoisted(() => ({ names: [] as string[] }));
// The versions are still on their way: they hold no name back.
vi.mock('@core', async (load) => ({ ...(await load<object>()), useVersionsHeard: () => ({ reading: true, unread: [], late: false, listLate: false }) }));
vi.mock('@kit/heard', async (load) => ({ ...(await load<object>()), useAnswersHeard: () => ({ reading: false, unread: silent.names }) }));

afterEach(() => { silent.names = []; });

const line = () => document.querySelector('[data-over-list]');
const running = fixtureWorld.computers.filter((c) => c.status === 'running');

it('holds its place while the list is on its way, so the counts push nothing down', async () => {
  let answer!: () => void;
  const gate = new Promise<void>((done) => { answer = done; });
  await renderPage(page, { rules: [reply(containersRoute, async () => { await gate; return answers.ok({ data: { computers: running } }); })] });
  await waitFor(() => expect(line()).toHaveAttribute('data-ahead'), { timeout: 8_000 });
  await act(async () => { answer(); await gate; });
  await waitFor(() => expect(line()).not.toHaveAttribute('data-ahead'), { timeout: 8_000 });
  expect(line()).not.toBeEmptyDOMElement();
}, 30_000);

it('names the computer that does not answer', async () => {
  silent.names = ['nova'];
  await renderPage(page, { rules: [reply(containersRoute, () => answers.ok({ data: { computers: running } }))] });
  expect(await screen.findByText(states.missing.replace('{{names}}', 'nova'), undefined, { timeout: 8_000 })).toBeInTheDocument();
}, 30_000);
