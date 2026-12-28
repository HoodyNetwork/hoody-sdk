// Vitest: Schedules, Logs and AI say in one sentence what the page is for before the person has a computer, once each. A list
// that could not be read, and a computer that stands still, get their own words: the first schedule is not offered there.
// drawn: "once each" is counted over the whole page as a person sees it, head, list and empty state together
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { buyerFixtures } from '@core';
import type { PageManifest } from '@kit';
import newChat from '../pages/ai/new/NewChat.strings.en.json';
import ai from '../pages/ai/page';
import logs from '../pages/logs/page';
import logsStrings from '../pages/logs/strings.en.json';
import schedules from '../pages/schedules/page';
import schedulesStrings from '../pages/schedules/strings.en.json';

const SLOW = { timeout: 20_000 };
afterEach(cleanup);

describe('an account without a computer', () => {
  // `state`: the page's own fixture state that holds no computer.
  it.each<[string, PageManifest, string, string, string]>([
    ['Schedules', schedules, '/schedules', 'no-computer', schedulesStrings.subtitle],
    ['Logs', logs, '/logs', 'noComputer', logsStrings['subtitle.none']],
    ['AI', ai, '/ai/new', 'buyer', newChat.leadHere],
  ])('%s says once what it is for', async (_, page, path, state, sentence) => {
    await renderPage(page, { path, state, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] }, rules: buyerFixtures('buyer') });
    expect(await screen.findAllByText(sentence, undefined, SLOW)).toHaveLength(1);
  }, 60_000);
});

describe('Schedules in another state', () => {
  it.each([
    ['the computer is stopped', 'stopped', schedulesStrings['st.title.stopped']],
    ['the list of computers was not read', 'computers-unknown', schedulesStrings['st.title.computersUnknown']],
  ])('%s: that is said, and no first schedule is offered', async (_, state, title) => {
    await renderPage(schedules, { path: '/schedules', state });
    expect(await screen.findByText(title, undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByText(schedulesStrings['empty.body2'])).toBeNull();
  }, 60_000);
});
