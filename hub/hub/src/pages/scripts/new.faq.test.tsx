// Vitest (New script): the scripts page's questions at the bottom of the flow. They are drawn under the step as the kit's
// Questions section, after the step's body, one closed row; opened, each is a closed disclosure with its `#faq-<id>` anchor;
// opening one sends nothing. The two questions a first script raises (what can a script do, how does the assistant write
// one) come first; that nobody has to code is said by the step's own three choices. Replaced: the overview (one computer whose assistant is on) and the bound sends (spies).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const io = vi.hoisted(() => ({ sent: [] as string[] }));

vi.mock('./data', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  const fx = await import('./new/flowfix');
  const spy = (name: string) => async () => { io.sent.push(name); return { outcome: 'done', data: {} }; };
  return {
    ...real,
    useAskStore: () => 0,
    useOverview: fx.overviewOf([fx.comp(fx.ATLAS, 'atlas', 'a.00a1', 'n1')]),
    useScriptsTarget: () => fx.targetOf(fx.shown.id),
    useResolve: () => ({ mutateAsync: async () => ({ outcome: 'done', data: { matched: false } }) }),
    useBoundSends: () => ({ shown: true, validate: spy('validate'), write: spy('write'), instantiate: spy('instantiate') }),
  };
});

import page from './page';
import { pageFaq } from './faq';
import { clearDrafts } from './new/draft';
import { mintDraft } from './new/Flow';
import strings from './strings.en.json';

const SLOW = { timeout: 14000 };
const S = strings as Record<string, string>;
const t = ((k: string) => S[k]) as never;

beforeEach(() => {
  clearDrafts(); mintDraft('aaaaaaaaaa');
  io.sent.length = 0;
});

describe('New script questions', () => {
  it('a first script\'s questions come first, in the flow\'s own words; the step itself says that nobody has to code', () => {
    const { items } = pageFaq(t);
    expect(items.slice(0, 2).map((i) => i.id)).toEqual(['whatCan', 'assistant']);
    for (const text of [S['faq.assistant.a'], S['flow.what.lead']]) expect(text).toContain('you check it before it goes live');
    expect(S['flow.what.aiCardBody']).toBe('The assistant builds it from your words.');
    expect(S['flow.what.writeCard']).toBe('Write the code myself');
    expect(S['flow.what.ideaCard']).toBe('Start from an idea');
  });

  it('are drawn under the step as closed questions with their anchors, and opening one sends nothing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'many', path: '/scripts/new/aaaaaaaaaa' });
    const describeBox = await screen.findByRole('textbox', { name: strings['flow.what.describe'] }, SLOW);
    const heading = await screen.findByRole('heading', { name: kitStrings['faq.title'] }, SLOW);
    const section = heading.closest('section') as HTMLElement;
    expect(section).toBeTruthy();
    // After the step's body in reading order.
    expect(describeBox.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const row = within(section).getByRole('button', { name: kitStrings['faq.title'] });
    expect(row.getAttribute('aria-expanded')).toBe('false');
    openQuestions();
    const { items } = pageFaq(t);
    const questions = items.map((i) => within(section).getByRole('button', { name: i.q }));
    for (const b of questions) expect(b.getAttribute('aria-expanded')).toBe('false');
    for (const i of items) expect(document.getElementById(`faq-${i.id}`), i.id).not.toBeNull();
    const whatCan = within(section).getByRole('button', { name: strings['faq.whatCan.q'] });
    await user.click(whatCan);
    await waitFor(() => expect(whatCan.getAttribute('aria-expanded')).toBe('true'));
    expect(section.textContent).toContain(strings['faq.whatCan.a'].replace(/^- /gm, '').replace(/\n+/g, ''));
    expect(io.sent).toEqual([]);
  });
});
