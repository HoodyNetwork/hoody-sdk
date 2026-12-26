// Email's forms kept in the address (`?new=…`, a webhook's `?edit=1`): an address of the same page without that value
// (the command palette's own entry for the page, "Email webhooks" over a new webhook) asks "Discard changes?" while
// something is filled in, as Close does. An empty form asks nothing. While a webhook is being made the step waits: the
// answer carries the secret shown once. A new email's, a reply's and a forward's: compose.words-kept.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import overlayStrings from '@kit/overlays/strings.en.json';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const LONG = { timeout: 60000 };
const NOW = Math.floor(Date.now() / 1000);
const HOOK = '400000000000000000000001';
const SECRET = 'whsec_x0123456789abcdef';
// The subdomain's name can be changed in the All realms view only.
const ALL_REALMS = { realm: 'all', shell: { realms: [], realmId: 'all', computers: [], setRealm: () => undefined } };
afterEach(() => cleanup());

const hookRow = { id: HOOK, kind: 'incoming', target_kind: 'external', url: 'https://hooks.example.test/mail', computer_id: null, port: null, path: null, mailbox_ids: [], timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400 };
const HOOK_RULES: readonly FixtureRule[] = [reply(routes.hook, () => answers.ok(hookRow)), reply(routes.hooks, () => answers.ok({ items: [hookRow] }))];

type R = Awaited<ReturnType<typeof renderPage>>;
/** A step the form may hold with its question, so it is never waited for. */
const go = (r: R, href: string) =>
  act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 20));
  });
const search = (r: R) => r.router.state.location.search as Record<string, unknown>;
const form = (title: string) => screen.findByRole('dialog', { name: new RegExp(title) }, WAIT);
const gone = (title: string) => waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(title) })).toBeNull(), WAIT);
const asks = () => screen.findByText(overlayStrings.discardAsk, undefined, WAIT);
const asksNothing = () => expect(screen.queryByText(overlayStrings.discardAsk)).toBeNull();
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }, WAIT));

/** `field`: the text field typed into; `choice`: the option picked instead, in a form whose fields are choices. */
interface Form {
  readonly what: string;
  readonly at: string;
  readonly param: 'new' | 'edit';
  readonly value: string;
  readonly title: string;
  readonly field?: string;
  readonly choice?: string;
  readonly open?: Partial<typeof ALL_REALMS> & { readonly rules?: readonly FixtureRule[] };
}
const FORMS: readonly Form[] = [
  { what: 'a mailbox', at: '/mail/addresses', param: 'new', value: 'mailbox', title: strings['addr.newMailbox'], field: strings['addr.displayName'] },
  { what: 'an alias', at: '/mail/addresses', param: 'new', value: 'alias', title: strings['addr.newAlias'], field: strings['addr.label'] },
  { what: 'a throwaway', at: '/mail/addresses', param: 'new', value: 'throwaway', title: strings['addr.newThrowaway'], field: strings['addr.label'] },
  { what: 'another name for the subdomain', at: '/mail/addresses', param: 'new', value: 'subdomain', title: strings['subdomain.rename'], field: strings['subdomain.label'], open: ALL_REALMS },
  { what: 'a domain', at: '/mail/domains', param: 'new', value: '1', title: strings['domain.add'], field: strings['domain.name'] },
  { what: 'a forwarding address', at: '/mail/forwarding', param: 'new', value: 'destination', title: strings['fwd.addDest'], field: strings['senders.address'] },
  { what: 'a forwarding rule', at: '/mail/forwarding', param: 'new', value: 'rule', title: strings['fwd.newRule'], choice: strings['fwd.modes.forward_only'] },
  { what: 'a webhook', at: '/mail/hooks', param: 'new', value: '1', title: strings['hook.add'], field: strings['hook.url'] },
  { what: "a webhook's settings", at: `/mail/hooks/${HOOK}`, param: 'edit', value: '1', title: strings['hook.edit'], field: strings['hook.url'], open: { rules: HOOK_RULES } },
  { what: 'a blocked sender', at: '/mail/senders', param: 'new', value: '1', title: strings['senders.addBlock'], field: strings['col.label'] },
];

describe.each(FORMS)('$what half filled in', ({ at, param, value, title, field, choice, open }) => {
  const start = () => renderPage(page, { path: `${at}?${param}=${value}`, ...open });
  const box = async () => {
    const d = within(await form(title));
    return field !== undefined ? d.findByRole('textbox', { name: field }, WAIT) : d.findByRole('radio', { name: new RegExp(choice!) }, WAIT);
  };

  it('this page without the form: asks; Keep editing keeps it, Discard closes it', LONG, async () => {
    const r = await start();
    // A field may wait for the page's own reads (the subdomain's name): filled in once it takes text.
    await waitFor(async () => expect(await box()).toBeEnabled(), WAIT);
    if (field !== undefined) await userEvent.type(await box(), 'x7');
    else await userEvent.click(await box());
    const filled = field !== undefined ? ((await box()) as HTMLInputElement).value : '';
    const kept = async () => (field !== undefined ? expect(await box()).toHaveValue(filled) : expect(await box()).toBeChecked());
    if (field !== undefined) expect(filled).toMatch(/x7$/);
    await kept();
    await go(r, at);
    await asks();
    expect(search(r)).toMatchObject({ [param]: value });
    await press(overlayStrings.keepEditing);
    await waitFor(asksNothing, WAIT);
    await kept();
    await go(r, at);
    await asks();
    await press(overlayStrings.discard);
    await gone(title);
    expect(search(r)).not.toHaveProperty(param);
  });

  it('nothing filled in: goes at once', LONG, async () => {
    const r = await start();
    await box();
    await go(r, at);
    await gone(title);
    asksNothing();
  });
});

it('a webhook being made: the step waits, and the secret shown once is still shown', LONG, async () => {
  const made = reply(routes.hookAdd, () => answers.slow({ hook: hookRow, secret: SECRET }, 1500));
  const r = await renderPage(page, { path: '/mail/hooks?new=1', shell: ALL_REALMS.shell, rules: [made] });
  const d = within(await form(strings['hook.add']));
  await userEvent.type(await d.findByRole('textbox', { name: strings['hook.url'] }, WAIT), 'https://hooks.example.test/in');
  await waitFor(() => expect(d.getByRole('button', { name: strings['hook.create'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
  await userEvent.click(d.getByRole('button', { name: strings['hook.create'] }));
  await go(r, '/mail/hooks');
  expect(await screen.findByText(overlayStrings.busyLeave, undefined, WAIT)).toBeInTheDocument();
  expect(search(r)).toMatchObject({ new: '1' });
  expect(await screen.findByText(strings['hook.secretOnce'], undefined, WAIT)).toBeInTheDocument();
});
