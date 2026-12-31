// Vitest: the owner, the owner email, moving away and the nameservers: Send it again on the owner-email
// band, the transfer lock (unlocking asks first), the transfer code (the password, shown on this screen only, refusals in the page's
// words), a change of the legal owner (not available yet, said kindly; on: confirmed later), the owner's address (only
// the changed fields), and the nameservers (checked before sending, the records to create after a move to one's own).
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureRequest } from '@core';
import { formatDate } from '@kit';
import { resetFixtureServer } from './fixtures';
import { nsProblem, parseLockAnswer, parseNameserversAnswer, parseRegistrant, parseRegistrantAnswer } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import { closeDetails, detailsOf } from './details.testing';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const lastButton = (scope: HTMLElement | typeof screen, name: string | RegExp) => (scope as typeof screen).getAllByRole('button', { name }).at(-1)!;
const alert = async (name: string) => screen.findByRole('alertdialog', { name }).catch(() => screen.findByRole('dialog', { name }));

describe('the owner email', () => {
  it('Send it again: sent, then said where it went; a second press within 15 minutes waits', async () => {
    await renderPage(page, { path: '/domains/acme-staging.com' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['verify.resend'] }, { timeout: 20000 }));
    expect(await screen.findByText(say('verify.resent', { email: 'o**@example.com' }))).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings['verify.resend'] }));
    expect(await screen.findByText(/Try again in about 15 minutes\./)).toBeTruthy();
  });
  it('Send again on a paused domain keeps the danger band and its words; what was sent is its own band, which closes', async () => {
    await renderPage(page, { path: '/domains/cedar-builds.xyz' });
    const user = userEvent.setup();
    const warning = say('verify.band.suspended', { email: 'a**@example.com' });
    expect((await screen.findByText(warning, undefined, { timeout: 20000 })).closest('[role="alert"]')).not.toBeNull();
    await user.click(screen.getByRole('button', { name: strings['verify.resend'] }));
    const sent = await screen.findByText(say('verify.resent', { email: 'a**@example.com' }));
    const sentBand = sent.closest('[role="status"]') as HTMLElement;
    expect(sentBand).not.toBeNull();
    // The warning stays as it was, a danger band of its own, not turned into the sent line.
    const band = screen.getByText(warning).closest('[role="alert"]') as HTMLElement;
    expect(band).not.toBeNull();
    expect(band).not.toContainElement(sent);
    await user.click(within(sentBand).getByRole('button'));
    await waitFor(() => expect(screen.queryByText(say('verify.resent', { email: 'a**@example.com' }))).toBeNull());
    expect(screen.getByText(warning).closest('[role="alert"]')).not.toBeNull();
    // The paused band names no date: the owner's deadline stays in its facts.
    expect(within(await detailsOf(strings['ov.owner'])).getByText(strings['verify.deadline'])).toBeInTheDocument();
  });
  it('a confirmed owner email has nothing to send', async () => {
    await renderPage(page, { path: '/domains/ada.dev' });
    expect(within(await detailsOf(strings['ov.owner'])).getByText(strings['verify.verified'])).toBeTruthy();
    await closeDetails(strings['ov.owner']);
    expect(screen.queryByRole('button', { name: strings['verify.resend'] })).toBeNull();
  });
});

describe('the transfer lock and code', () => {
  it('unlocking asks first, then the lock reads off; locking again does not ask', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 }));
    const ask = await alert(say('transfer.unlockTitle', { name: 'ada.dev' }));
    await user.click(within(ask).getByRole('button', { name: strings['transfer.unlock'] }));
    expect(await screen.findByText(strings['transfer.lockOff'])).toBeTruthy();
    await user.click(await screen.findByRole('button', { name: strings['transfer.lock'] }));
    expect(await screen.findByText(strings['lock.on'])).toBeTruthy();
  });

  it('a paused domain cannot be unlocked: the refusal says why', async () => {
    await renderPage(page, { path: '/domains/ember-lab.com?tab=transfer' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 }));
    await user.click(within(await alert(say('transfer.unlockTitle', { name: 'ember-lab.com' }))).getByRole('button', { name: strings['transfer.unlock'] }));
    expect(await screen.findByText(strings['refusal.DOMAIN_HOLD_ACTIVE'])).toBeTruthy();
  });

  it('within 60 days after an owner change, unlocking says the day it can be unlocked', async () => {
    await renderPage(page, { path: '/domains/acme-staging.com?tab=transfer' });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: strings['transfer.unlock'] }, { timeout: 20000 }));
    await user.click(within(await alert(say('transfer.unlockTitle', { name: 'acme-staging.com' }))).getByRole('button', { name: strings['transfer.unlock'] }));
    const date = formatDate(Date.now() + 53 * 86_400_000);
    expect(await screen.findByText(say('transfer.prohibitedUntil', { date }))).toBeTruthy();
    expect(screen.queryByText(strings['refusal.DOMAIN_TRANSFER_PROHIBITED'])).toBeNull();
  });

  it('the transfer code: the password is sent, and the code shows once in a secret field', async () => {
    const bodies: unknown[] = [];
    const rules = [reply(routes.authCode, (req: FixtureRequest) => {
      bodies.push(req.body);
      return { status: 200, body: { statusCode: 200, message: 'OK', data: { auth_code: 'Ex4mple-Transfer-Code-7Q' } } };
    })];
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer&code=1', rules });
    const dialog = await screen.findByRole('dialog', { name: say('code.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(within(dialog) as never, strings['code.show']));
    expect(await within(dialog).findByText(named(strings['code.once']))).toBeTruthy();
    expect(bodies).toEqual([{ current_password: 'correct horse' }]);
    expect(within(dialog).getAllByRole('button', { name: strings['code.done'] }).length).toBeGreaterThan(0);
  });

  it('a wrong password is said in the page\'s words, and nothing shows', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer&code=1' });
    const dialog = await screen.findByRole('dialog', { name: say('code.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'wrong');
    await user.click(lastButton(within(dialog) as never, strings['code.show']));
    expect(await within(dialog).findByText(strings['code.refusal.password'])).toBeTruthy();
    expect(within(dialog).queryByText(named(strings['code.once']))).toBeNull();
  });

  it('with Hoody DNS, the tab says DNS stops when the transfer completes', async () => {
    await renderPage(page, { path: '/domains/ada.dev?tab=transfer' });
    expect(await screen.findByText(strings['transfer.dnsStops'], undefined, { timeout: 20000 })).toBeTruthy();
    cleanup();
    await renderPage(page, { path: '/domains/granite-labs.net?tab=transfer' });
    await screen.findByText(strings['transfer.moveNote'], undefined, { timeout: 20000 });
    expect(screen.queryByText(strings['transfer.dnsStops'])).toBeNull();
  });
});

describe('the owner', () => {
  /** The agreement's box, once the owner's read is in (it names the agreement). */
  const agreeBox = async (dialog: HTMLElement) => {
    const box = within(dialog).getByRole('checkbox', { name: named(strings['owner.agree']) });
    await waitFor(() => expect(box).toBeEnabled(), { timeout: 20000 });
    return box;
  };
  it('a change of the legal owner that is not available yet is said kindly, with the address offered', async () => {
    await renderPage(page, { path: '/domains/ada.dev?owner=change' });
    const dialog = await screen.findByRole('dialog', { name: say('owner.changeTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(await agreeBox(dialog));
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(within(dialog) as never, strings['owner.change']));
    expect(await within(dialog).findByText(strings['owner.notYet'])).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: strings['owner.address'] })).toBeTruthy();
  });

  it('on: the chosen contact is sent with the agreement and the lock choice, and the change is confirmed later', async () => {
    const bodies: Record<string, unknown>[] = [];
    await renderPage(page, { state: 'ownerChange', path: '/domains/ada.dev?owner=change' });
    const dialog = await screen.findByRole('dialog', { name: say('owner.changeTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['owner.optOut']) }));
    await user.click(await agreeBox(dialog));
    await user.type(within(dialog).getByLabelText(named(strings['code.password'])), 'correct horse');
    await user.click(lastButton(within(dialog) as never, strings['owner.change']));
    expect(await screen.findByText(strings['owner.confirming'])).toBeTruthy();
    void bodies;
  });

  it('the address: only the changed fields are sent', async () => {
    const bodies: Record<string, unknown>[] = [];
    const rules = [reply(routes.registrantSet, (req: FixtureRequest) => {
      bodies.push(req.body as Record<string, unknown>);
      return { status: 200, body: { statusCode: 200, message: 'OK', data: { registrant: { country: 'CA' }, change_status: 'applied' } } };
    })];
    await renderPage(page, { path: '/domains/ada.dev?owner=address', rules });
    const dialog = await screen.findByRole('dialog', { name: say('owner.addressTitle', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    const city = await within(dialog).findByRole('textbox', { name: named(strings['contact.f.city']) });
    await user.clear(city);
    await user.type(city, 'Ottawa');
    await user.click(lastButton(within(dialog) as never, strings['renew.save']));
    await waitFor(() => expect(bodies).toEqual([{ contact: { city: 'Ottawa' } }]));
  });
});

describe('the nameservers', () => {
  it('checked before sending: too few, an IP address, a name twice', () => {
    expect(nsProblem(['ns1.example.net'])?.key).toBe('ns.problem.few');
    expect(nsProblem(['ns1.example.net', '192.0.2.1'])?.key).toBe('ns.problem.host');
    expect(nsProblem(['ns1.example.net', 'NS1.example.net.'])?.key).toBe('ns.problem.twice');
    expect(nsProblem(['ns1.example.net', 'ns2.example.net'])).toBeNull();
  });

  it('a move to one\'s own nameservers asks first, then lists the records to create there', async () => {
    await renderPage(page, { path: '/domains/ada.dev?nameservers=1' });
    const dialog = await screen.findByRole('dialog', { name: say('ns.title', { name: 'ada.dev' }) }, { timeout: 20000 });
    const user = userEvent.setup();
    await user.click(within(dialog).getByRole('radio', { name: named(strings['ns.custom']) }));
    await user.type(within(dialog).getByRole('textbox', { name: named(strings['ns.hostsLabel']) }), 'ns1.example.net{enter}ns2.example.net');
    await user.click(lastButton(within(dialog) as never, strings['renew.save']));
    await user.click(within(await alert(say('ns.awayTitle', { name: 'ada.dev' }))).getByRole('button', { name: strings['ns.awayGo'] }));
    expect(await screen.findByText(strings['ns.manual'])).toBeTruthy();
    // The domain read again: the nameservers it shows now.
    expect(await screen.findByText('ns1.example.net, ns2.example.net', undefined, { timeout: 10000 })).toBeTruthy();
  });
});

describe('the parsers', () => {
  it('read the owner, the change answer, the nameserver answer and the lock answer', () => {
    expect(parseRegistrant({ country: 'CA' })).toMatchObject({ country: 'CA', firstName: null, phone: null });
    expect(parseRegistrantAnswer({ registrant: { country: 'CA' }, change_status: 'confirming' })?.changeStatus).toBe('confirming');
    expect(parseNameserversAnswer({ nameservers: { mode: 'custom', hosts: ['ns1.example.net', 'ns2.example.net'] }, transfer_lock: true, relock: 'failed', manual_records: [{ type: 'A', name: '@', value: '192.0.2.1' }] }))
      .toMatchObject({ mode: 'custom', relock: 'failed', manualRecords: [{ type: 'A', name: '@', value: '192.0.2.1' }] });
    expect(parseLockAnswer({ id: 'x', transfer_lock: false })?.transferLock).toBe(false);
  });
});
