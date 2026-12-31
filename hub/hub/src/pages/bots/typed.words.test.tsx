// Vitest: words a person typed on a Bot's page are never thrown away by a background read. One rule, every place that takes
// words: the message bar, a task's message, a Bot setting, a new key (and the approval card that holds a reason). Each is written in,
// then every read the page holds fails (as when the connection drops, a sign-in is refused or an answer is "not found") and
// later answers again: the same field, with the same words, all the way.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import convStrings from '@kit/agent/Conversation.strings.en.json';
import { openMoreChoices } from './gate.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const WORDS = 'half a thought';
type QueryClient = Awaited<ReturnType<typeof renderPage>>['queryClient'];
const failures: [string, () => Error][] = [
  ['the connection drops', () => new Error('network')],
  ['401', () => Object.assign(new Error('no'), { kind: 'forbidden', status: 401 })],
  ['403', () => Object.assign(new Error('no'), { kind: 'forbidden', status: 403 })],
  ['404', () => Object.assign(new Error('no'), { kind: 'not_found', status: 404 })],
];

/** The page says the Bot is out of date (its notice; a place that sends words says it too, for its Send). */
const saysStale = () => screen.queryAllByText(strings['bot.stale']).length > 0;

/** Every read the page holds an answer of (or only those of one kind: `only`) fails, its last answer kept (a failed refresh); the
 *  returned call answers them again. */
function failReads(client: QueryClient, error: Error, only?: string): () => void {
  const held = client.getQueryCache().findAll().filter((q) => q.state.data !== undefined && q.state.status === 'success' && (only === undefined || q.queryKey[2] === only));
  expect(held.some((q) => q.queryKey[2] === 'view'), 'the Bot read is one of them').toBe(true);
  act(() => { for (const q of held) q.setState({ ...q.state, status: 'error', error, fetchStatus: 'idle' }); });
  return () => act(() => { for (const q of held) q.setState({ ...q.state, status: 'success', error: null, fetchStatus: 'idle' }); });
}

const places: { name: string; extra: string; box: () => Promise<HTMLElement> }[] = [
  {
    name: 'the message bar', extra: '',
    box: () => waitFor(() => within(document.querySelector('[data-say-dock]') as HTMLElement).getByRole('textbox'), { timeout: 15000 }),
  },
  {
    name: 'a message about a task', extra: '&tab=work&msg=s-wait',
    box: () => screen.findByRole('textbox', { name: strings['task.msgLabel'] }, { timeout: 15000 }),
  },
  {
    name: 'a Bot\'s setting', extra: '&settings=behaviour',
    box: () => screen.findByRole('textbox', { name: strings['behaviour.instructions'] }, { timeout: 15000 }),
  },
  {
    name: 'a new key\'s name', extra: '&tab=link&drawer=key',
    box: () => screen.findByRole('textbox', { name: strings['keyForm.name'] }, { timeout: 15000 }),
  },
];

// The card holds the reason typed in it. Here its conversation stays loading, so its fields wait and take no words: the card
// itself (the same element all along, never drawn anew) is what is checked.
describe('a task\'s approval card', () => {
  it.each(failures)('is never drawn anew when a background read fails (%s) and answers again', async (_name, failure) => {
    const { queryClient } = await renderPage(page, { state: 'tasksLive', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=work&wview=list&wsel=s-wait` });
    const view = await screen.findByRole('dialog', { name: 'Deploy the staging site' }, { timeout: 15000 });
    await openMoreChoices(view);
    const add = await within(view).findByRole('button', { name: convStrings['agent.addReason'] });
    const answer = failReads(queryClient, failure());
    await waitFor(() => expect(saysStale()).toBe(true));
    expect(add.isConnected, 'the same card while the reads fail').toBe(true);
    answer();
    await waitFor(() => expect(saysStale()).toBe(false));
    expect(add.isConnected, 'the same card once they answer').toBe(true);
  }, 60000);
});

// While only the Bot's own refresh has failed, a request it waits on may not be shown, and any message ends that request (and goes
// to whatever Bot has the address now): neither place that sends words sends any, by the button or by Enter, until a read answers.
describe('nothing is sent on a page whose Bot could not be refreshed', () => {
  it.each([
    // Taken, the message would stand in the conversation as one that waits, or the box say that it was not sent.
    ['the message bar', '', strings['say.send'], strings['say.notSent'], () => document.querySelector('[data-say-dock]') as HTMLElement, 0],
    ['a message about a task', '&tab=work&msg=s-wait', strings['task.msgSend'], strings['task.msgSent'], () => screen.getByRole('textbox', { name: strings['task.msgLabel'] }).closest('[role="dialog"]') as HTMLElement, 1],
  ] as const)('%s: Send waits and the words stay; it can send again once the Bot is read', async (_name, extra, send, sent, scope, place) => {
    const { queryClient } = await renderPage(page, { state: 'tasksLive', path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
    const field = await (places[place] as (typeof places)[number]).box();
    await userEvent.type(field, WORDS);
    const button = () => within(scope()).getByRole('button', { name: send });
    const off = () => button().getAttribute('aria-disabled') === 'true' || (button() as HTMLButtonElement).disabled;
    expect(off(), 'Send takes the words before').toBe(false);
    const answer = failReads(queryClient, new Error('network'), 'view');
    await waitFor(() => expect(off(), 'Send waits').toBe(true));
    await userEvent.click(button());
    await userEvent.click(field);
    await userEvent.keyboard('{Enter}');
    expect((field as HTMLTextAreaElement).value.trim()).toBe(WORDS);
    expect(screen.queryByText(sent)).toBeNull();
    answer();
    await waitFor(() => expect(off(), 'Send takes the words again').toBe(false));
    expect((field as HTMLTextAreaElement).value.trim()).toBe(WORDS);
  }, 60000);
});

describe.each(places)('words typed in $name', ({ extra, box }) => {
  it.each(failures)('stay when a background read fails (%s) and when it answers again', async (_name, failure) => {
    const { queryClient } = await renderPage(page, { state: 'tasksLive', path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
    const field = await box();
    await userEvent.clear(field);
    await userEvent.type(field, WORDS);
    const answer = failReads(queryClient, failure());
    await waitFor(() => expect(saysStale()).toBe(true));
    expect(field.isConnected, 'the same field while the reads fail').toBe(true);
    expect(field).toHaveValue(WORDS);
    answer();
    await waitFor(() => expect(saysStale()).toBe(false));
    expect(field.isConnected, 'the same field once they answer').toBe(true);
    expect(field).toHaveValue(WORDS);
  }, 60000);
});
