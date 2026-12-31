// Vitest: what the account's security sections say in the states where a reader is easily misled (fixture transport).
//   - Two-step sign-in that could not be read is an error block with one Try again, never a setting row whose help says
//     "Try again" beside the button.
//   - When no security read answered, the Security card has one line for all with one Try again; the profile says why it
//     failed.
//   - An account with no password is told to set one first: the line's Turn on is not the primary action.
//   - A two-step setup that was started and not finished says so in its row, with Start setup again.
//   - Two-step sign-in is said and offered once in the card: in its own line, never in one above it too.
//   - Security history's description follows the Sign-ins | Everything choice; a refused row says refused once; an event
//     the page has no words for is capitalised like the rest.
//   - A failed address lookup is the row's value with a warning mark, never help text under the label.
//   - While the profile loads, Password offers no Change password.
//   - An email change that waits is marked, says what Change email does meanwhile, and has its own checklist line.
//   - A display name that is not set gives its place to the username.
//   - A suspended account's notice offers its notifications and says what the page still shows.
//   - A refused password change puts the focus back on Current password, the first of the emptied fields.
//   - With nobody else signed in the first view counts one device and offers no other one to end.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { resetMailAsks } from './data';
import { locks } from './parts/locks';
import page from './page';
import strings from './strings.en.json';

const S = strings;
const SLOW = { timeout: 8000 };

beforeEach(() => {
  bootFixtureCore();
  locks.clear();
  resetMailAsks();
});

/** A card of the page, or a part or line of the Security card. */
const section = async (id: string): Promise<HTMLElement> =>
  waitFor(
    () => {
      const el = document.querySelector<HTMLElement>(`[data-section="${id}"], [data-place="${id}"]`);
      if (!el) throw new Error(`no section ${id}`);
      return el;
    },
    SLOW,
  );
/** What the first view lists as things to look at. */
const checklist = (): Promise<HTMLElement> => screen.findByRole('list', { name: S['safe.todo'] }, SLOW);

describe('account: two-step sign-in that could not be read', () => {
  it('is one error block with one Try again, and no sentence that says Try again beside it', async () => {
    await renderPage(page, { state: 'twofa-unreadable' });
    // The block takes the place of the loading row: look for the section once the answer is there.
    const line = await screen.findByText(S['2fa.unreadLine'], undefined, SLOW);
    const sec = await section('two-step');
    expect(sec).toContainElement(line);
    expect(within(sec).getByText(S['2fa.unreadHelp'])).toBeInTheDocument();
    expect(S['2fa.unreadHelp']).not.toMatch(/try again/i);
    expect(within(sec).getAllByRole('button', { name: S['sum.tryAgain'] })).toHaveLength(1);
    // Not a setting row: the section's title is not repeated as a row label beside the failure.
    expect(within(sec).queryAllByText(S['2fa.title']).filter((el) => el !== line && !el.closest('h2,h3,[role="heading"]'))).toEqual([]);
  });
});

describe('account: nothing could be read', () => {
  it('the checklist is one line with one Try again', async () => {
    await renderPage(page, { state: 'error' });
    const line = (await screen.findByText(S['sum.allUnknown'], undefined, SLOW)).closest('[role="alert"]') as HTMLElement;
    expect(within(line).getAllByRole('button', { name: S['sum.tryAgain'] })).toHaveLength(1);
    // The settings beside it say what could not be read; the way to read again stands once, in that line.
    expect(within(await section('security')).queryByRole('button', { name: S['sum.tryAgain'] })).toBeNull();
  });

  it('the profile says why it did not load', async () => {
    await renderPage(page, { state: 'error', path: '/account?section=profile' });
    const sec = await section('profile');
    await within(sec).findByText(S.loadFailed, undefined, SLOW);
    // More than the title and its button: the reason the read gave.
    const words = (sec.textContent ?? '').replace(S['p.title'], '').replace(S.loadFailed, '').replace(S['sum.tryAgain'], '').trim();
    expect(words.length).toBeGreaterThan(10);
  });
});

describe('account: no password yet', () => {
  it('two-step sign-in says to set a password first and does not make Turn on the primary action', async () => {
    await renderPage(page, { state: 'no-password' });
    const sec = await section('two-step');
    expect(await within(sec).findByText(S['2fa.leadOffNoPassword'], undefined, SLOW)).toBeInTheDocument();
    expect(within(sec).queryByText(S['2fa.leadOff'])).toBeNull();
    const on = within(sec).getByRole('button', { name: S['2fa.turnOn'] });
    expect(on.className).not.toMatch(/primary/);
    // The password row's own action is there to press first.
    expect(within(await section('password')).getByRole('button', { name: S['pw.set'] })).toBeInTheDocument();
  });

  it('an account with a password has Turn on as the first thing to do, the one primary button; its own row has it once more, quiet', async () => {
    await renderPage(page, { state: 'twofa-off' });
    const todo = await checklist();
    expect(within(todo).getByRole('button', { name: S['2fa.turnOn'] }).className).toMatch(/primary/);
    const sec = await section('two-step');
    expect(await within(sec).findByText(S['2fa.leadOff'], undefined, SLOW)).toBeInTheDocument();
    expect(within(sec).getByRole('button', { name: S['2fa.turnOn'] }).className).not.toMatch(/primary/);
    const card = await section('security');
    expect(within(card).getAllByRole('button', { name: S['2fa.turnOn'] })).toHaveLength(1);
  });

  it('the card is one list of lines: password, two-step sign-in, passcode, with no part title between them', async () => {
    await renderPage(page, { state: 'twofa-off' });
    const card = await section('security');
    await within(card).findByRole('button', { name: S['2fa.turnOn'] }, SLOW);
    const names = [S['pw.row'], S['2fa.title'], S['lock.title']];
    const rows = [...card.querySelectorAll('[data-sg-row]')].map((r) => names.find((n) => (r.textContent ?? '').startsWith(n)));
    expect(rows).toEqual(names);
    expect(within(card).getAllByRole('heading')).toHaveLength(1);
  });
});

describe('account: a two-step setup that was not finished', () => {
  it('its row says so and offers Start setup again, which opens the setup', async () => {
    await renderPage(page, { state: 'twofa-unfinished' });
    const sec = await section('two-step');
    expect(await within(sec).findByText(S['2fa.unfinished'], undefined, SLOW)).toBeInTheDocument();
    expect(within(sec).queryByText(S['2fa.off'])).toBeNull();
    await userEvent.click(within(sec).getByRole('button', { name: S['2fa.restart'] }));
    expect(await screen.findByRole('dialog', { name: S['2fa.setupTitle'] }, SLOW)).toBeInTheDocument();
  });
});

describe('account: security history', () => {
  it('describes sign-ins by default', async () => {
    await renderPage(page, { path: '/account' });
    const sec = await section('history');
    expect(await within(sec).findByText(S['h.lead'], undefined, SLOW)).toBeInTheDocument();
    expect(within(sec).queryByText(S['h.leadAll'])).toBeNull();
  });

  it('describes everything when Everything is shown; a refused row says refused once; an unknown event is capitalised', async () => {
    await renderPage(page, { path: '/account?histhistory=all' });
    const sec = await section('history');
    expect(await within(sec).findByText(S['h.leadAll'], undefined, SLOW)).toBeInTheDocument();
    expect(within(sec).queryByText(S['h.lead'])).toBeNull();
    await userEvent.click(await within(sec).findByRole('button', { name: 'Show more' }, SLOW));
    const refused = await within(sec).findAllByText(S['h.e.login_failed'], undefined, SLOW);
    expect(refused.length).toBeGreaterThan(0);
    for (const cell of [...refused, ...within(sec).getAllByText(S['h.e.otp_verify_failed'])]) {
      expect(within(cell.closest('tr,[role="row"]') as HTMLElement).queryByText(S['h.refused'])).toBeNull();
      // The words themselves carry the warning mark.
      expect(cell.closest('[class*="pill"]')?.className).toMatch(/warn/);
    }
    // The fixture's event with no words of its own ('backup code used').
    expect(within(sec).getByText('Backup code used')).toBeInTheDocument();
    expect(within(sec).queryByText('backup code used')).toBeNull();
  });
});

describe('account: this browser\'s address could not be read', () => {
  it('says so as the row\'s value, marked, not as help under the label', async () => {
    await renderPage(page, { state: 'ip-error' });
    const sec = await section('sessions');
    const said = await within(sec).findByText(S['s.ip.failed'], undefined, SLOW);
    // Beside its warning mark, in the value: never the muted help paragraph under the label.
    expect(said.parentElement?.parentElement?.querySelector('svg')).not.toBeNull();
    expect(said.closest('[class*="help"]')).toBeNull();
  });
});

describe('account: while the profile loads', () => {
  it('Password offers nothing to press', async () => {
    await renderPage(page, { state: 'emails-loading' });
    const sec = await section('password');
    // The two-step status has answered by now (its section shows its row), the profile has not.
    await within(await section('two-step')).findByText(S['2fa.on'], undefined, SLOW);
    expect(within(sec).queryByRole('button', { name: S['pw.change'] })).toBeNull();
    expect(within(sec).queryByRole('button', { name: S['pw.set'] })).toBeNull();
  });
});

describe('account: an email change that waits', () => {
  it('is marked as pending and says what Change email does meanwhile', async () => {
    await renderPage(page, { state: 'email-waiting', path: '/account?section=profile' });
    const sec = await section('profile');
    const pill = await within(sec).findByText(S['e.waitingPill'], undefined, SLOW);
    // The yellow "!": the link in the new mailbox waits for the person.
    expect(pill.closest('[class*="pill"]')?.className).toMatch(/accent/);
    expect(within(sec).getByText(S['e.waitingHelp'])).toBeInTheDocument();
    expect(within(sec).getByRole('button', { name: S['e.cancel'] })).toBeInTheDocument();
  });

  it('the checklist says a change to which address waits, also one asked from another sign-in', async () => {
    await renderPage(page, { state: 'email-pending-other' });
    const list = await checklist();
    const line = S['safe.emailChangeWhy'].replace('{{email}}', 'someone.else@example.com');
    expect(await within(list).findByText(line, undefined, SLOW)).toBeInTheDocument();
  });

  it('no such line when no change waits, only the address that is not verified', async () => {
    await renderPage(page, { state: 'unverified' });
    const list = await checklist();
    expect(await within(list).findByText(S['safe.email'], undefined, SLOW)).toBeInTheDocument();
    expect(within(list).queryByText(S['safe.emailChange'])).toBeNull();
  });
});

describe('account: a display name that is not set', () => {
  it('gives its place to the username, never an empty line or a "Not set"', async () => {
    await renderPage(page, { state: 'unverified', path: '/account?section=profile' });
    const sec = await section('profile');
    expect((await within(sec).findAllByText('ada', undefined, SLOW))[0]!.tagName).toBe('BDI');
    expect(within(sec).queryByText(S['p.none'])).toBeNull();
    expect(within(sec).getByRole('button', { name: S['p.rename'] })).toBeInTheDocument();
  });
});

describe('account: suspended', () => {
  it('the notice offers the notifications and says what the page still shows', async () => {
    await renderPage(page, { state: 'suspended' });
    const title = await screen.findByText(S['suspended.title'], undefined, SLOW);
    const alert = title.closest('[role="alert"]') as HTMLElement;
    expect(alert).not.toBeNull();
    expect(within(alert).getByRole('button', { name: S['rel.openNamed'].replace('{{name}}', S['rel.notifications']) })).toBeInTheDocument();
    expect(within(alert).getByText(S['suspended.body'])).toBeInTheDocument();
    expect(screen.queryByText(S['suspended.lead'])).toBeNull();
  });
});

describe('account: a refused password change', () => {
  for (const state of ['pw-wrong', 'pw-rate'] as const) {
    it(`${state}: the emptied form takes the focus back to Current password`, async () => {
      await renderPage(page, { state, path: '/account?sheet=password' });
      const d = await screen.findByRole('dialog', { name: S['pw.change'] }, SLOW);
      await userEvent.type(within(d).getByLabelText(S['pw.current']), 'an-old-Password-1');
      await userEvent.type(within(d).getByLabelText(S['pw.new']), 'a-new-Password-22');
      await userEvent.type(within(d).getByLabelText(S['pw.again']), 'a-new-Password-22');
      await userEvent.click(within(d).getByRole('button', { name: S['pw.save'] }));
      await waitFor(() => expect(within(d).getByLabelText(S['pw.again'])).toHaveValue(''), SLOW);
      await waitFor(() => expect(document.activeElement).toBe(within(d).getByLabelText(S['pw.current'])), SLOW);
      expect(within(d).getByLabelText(S['pw.current'])).toHaveValue('');
    });
  }
});

describe('account: nobody else is signed in', () => {
  it('the first view counts one device, and there is no other one to end', async () => {
    await renderPage(page, { state: 'sessions-empty' });
    expect(await screen.findByText(S['safe.devices_one'].replace('{{count}}', '1'), undefined, SLOW)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: S['s.endOthers'] })).toBeNull();
  });
});
