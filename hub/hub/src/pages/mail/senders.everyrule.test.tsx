// Senders opens with every rule there is, the account's own and those of each mailbox: a sender blocked at an email (a rule of that
// one mailbox) stands in the list at once and can be taken out there. Remove goes where the rule was read. "Look" at held email
// (open=only) leads to the email itself when it is the only one.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN, MB_WORK } from './fixtures';
import { back, lines, listed } from './list.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const rule = (id: string, mailbox: string | null, value: string) => ({ id: `7000000000000000000000${id}`, mailbox_id: mailbox, list: 'block', match: 'address', value, note: null, created_at: NOW - 60 });
afterEach(() => cleanup());

const rows = () => screen.getAllByRole('row');
const rowOf = (value: string) => rows().find((r) => r.textContent?.includes(value))!;

function served() {
  const removed: string[] = [];
  const asked: string[] = [];
  let all = [rule('01', null, 'everywhere@example.test'), rule('02', MB_MAIN, 'kai@relay.example.test'), rule('03', MB_WORK, 'news@example.test')];
  const drop = (kind: string) => (q: { params?: Record<string, string>; path: string }) => {
    const id = q.path.split('/').at(-1)!;
    removed.push(`${kind} ${id}`);
    all = all.filter((r) => r.id !== id);
    return answers.ok({ id, deleted: true });
  };
  const rules = [
    // One page per rule, so a mailbox's second page is read too.
    reply(routes.senderRules, (q) => {
      asked.push(String(q.query.mailbox_id));
      if (q.query.mailbox_id === MB_WORK && !q.query.cursor) return answers.ok({ items: [], next_cursor: 'c1' });
      return answers.ok({ items: all.filter((r) => r.mailbox_id === q.query.mailbox_id), next_cursor: null });
    }),
    reply(routes.senderRulesAccount, () => answers.ok({ items: all.filter((r) => r.mailbox_id === null), next_cursor: null })),
    reply(routes.senderRuleRemove, drop('mailbox') as never),
    reply(routes.senderRuleRemoveAccount, drop('account') as never),
  ];
  return { rules, removed, asked };
}

it('All realms: the account\'s rules and those of every mailbox, each with the mailbox it is for', async () => {
  const s = served();
  await renderPage(page, { path: '/mail/senders', rules: s.rules });
  await screen.findByText('kai@relay.example.test', undefined, WAIT);
  expect(rowOf('kai@relay.example.test')).toHaveTextContent('ada@hoody.email');
  expect(rowOf('everywhere@example.test')).toHaveTextContent(strings['senders.allMailboxes']);
  expect(rowOf('news@example.test')).toHaveTextContent('work@');
  expect(screen.getByText(strings['senders.accountNote'])).toBeInTheDocument();
});

it('a rule of one mailbox is removed there and leaves the list', async () => {
  const s = served();
  await renderPage(page, { path: '/mail/senders', rules: s.rules });
  await screen.findByText('kai@relay.example.test', undefined, WAIT);
  await userEvent.click(within(rowOf('kai@relay.example.test')).getAllByRole('button').at(-1)!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['senders.remove']}`) }, WAIT));
  await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['senders.remove'] }));
  await waitFor(() => expect(s.removed).toEqual([`mailbox ${rule('02', null, '').id}`]), WAIT);
  await waitFor(() => expect(screen.queryByText('kai@relay.example.test')).toBeNull(), WAIT);
  expect(screen.getByText('everywhere@example.test')).toBeInTheDocument();
});

it('a realm view: the rules of its mailboxes, without the account\'s own', async () => {
  const s = served();
  await renderPage(page, { path: '/mail/senders', rules: s.rules, shell: { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] } });
  await screen.findByText('kai@relay.example.test', undefined, WAIT);
  expect(screen.getByText('news@example.test')).toBeInTheDocument();
  expect(screen.queryByText('everywhere@example.test')).toBeNull();
  expect(s.asked).not.toContain('undefined');
});

it('a mailbox whose rules cannot be read is named above the others\' rules, and Try again reads it alone', async () => {
  const s = served();
  let down = true;
  const asked: string[] = [];
  const work = reply(routes.senderRules, (q) => {
    asked.push(String(q.query.mailbox_id));
    if (q.query.mailbox_id === MB_WORK && down) return answers.refused(400, 'VALIDATION_ERROR');
    return answers.ok({ items: q.query.mailbox_id === MB_WORK ? [rule('03', MB_WORK, 'news@example.test')] : q.query.mailbox_id === MB_MAIN ? [rule('02', MB_MAIN, 'kai@relay.example.test')] : [], next_cursor: null });
  });
  await renderPage(page, { path: '/mail/senders', rules: [work, ...s.rules.slice(1)] });
  const said = await screen.findByText((x) => x.startsWith(strings['senders.unread'].split('{{names}}')[0]!), undefined, WAIT);
  expect(said).toHaveTextContent('work@');
  expect(said).not.toHaveTextContent('ada@hoody.email');
  expect(screen.getByText('kai@relay.example.test')).toBeInTheDocument();
  expect(screen.getByText('everywhere@example.test')).toBeInTheDocument();
  down = false;
  asked.length = 0;
  await userEvent.click(screen.getByRole('button', { name: strings['list.moreAgain'] }));
  await screen.findByText('news@example.test', undefined, WAIT);
  expect(new Set(asked)).toEqual(new Set([MB_WORK]));
  expect(screen.queryByText((x) => x.startsWith(strings['senders.unread'].split('{{names}}')[0]!))).toBeNull();
});

it('"Look" at several emails of a folder stays the list', async () => {
  await renderPage(page, { path: `/mail?mb=${MB_MAIN}&box=inbox&open=only` });
  await waitFor(() => expect(lines().length).toBeGreaterThan(1), WAIT);
  expect(document.querySelector('[data-answers]')).toBeNull();
});

it('"Look" at the only held email opens it with its answers; the arrow leads to the Held list', async () => {
  // The sample holds several: here the folder has one.
  const one = { mailbox_id: MB_MAIN, thread_id: 't0020', subject: 'Please send us a key', participants: ['kai@relay.example.test'], message_count: 1, unread_count: 0, last_at: NOW - 3600, has_attachments: false };
  await renderPage(page, { path: `/mail?mb=${MB_MAIN}&box=held&open=only`, rules: [reply(routes.threads, () => answers.ok({ items: [one], next_cursor: null }))] });
  await waitFor(() => expect(document.querySelector('[data-answers]')).not.toBeNull(), WAIT);
  expect(within(document.querySelector<HTMLElement>('[data-answers]')!).getByRole('button', { name: strings['inbox.letIn'] })).toBeInTheDocument();
  expect(screen.getByText(strings['reader.whyTitle'])).toBeInTheDocument();
  await back();
  await listed(1);
  expect(lines()).toHaveLength(1);
});
