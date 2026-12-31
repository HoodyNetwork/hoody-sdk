// Vitest: what the Hub sends along with a new ticket stands in the window word for word, goes out only while its switch is
// on, and comes off again when a message returns to the person.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { resetAttempts } from '@core/attempts';
import { FIXTURE_TARGET } from '@core/transport';
import { beforeEach, describe, expect, it } from 'vitest';
import { withAlong, withoutAlong, type Along } from './along.pure';
import { requestLog } from './fixtures';
import { resetPrefillForTests } from './links';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 10000 };
const DISK: Along = { sign: 'disk', name: 'Disk', line: '95% full,\n 2.8 GB free', kind: 'Disk' };
const sent = () => (requestLog.find((r) => r.route === 'create')?.body ?? {}) as Record<string, string>;

describe('along.pure', () => {
  it('adds one line for each thing, and takes them off again', () => {
    const whole = withAlong('It is slow.\n', [DISK]);
    expect(whole).toBe('It is slow.\n\nSent along by the Hub:\nDisk: 95% full, 2.8 GB free');
    expect(withoutAlong(whole)).toBe('It is slow.');
  });
  it('with nothing to send along the words stay as they are', () => {
    expect(withAlong('It is slow.\n', [])).toBe('It is slow.\n');
    expect(withoutAlong('It is slow.\n')).toBe('It is slow.\n');
  });
});

describe('New ticket about something the Hub sees', () => {
  beforeEach(() => {
    resetAttempts();
    resetPrefillForTests();
    requestLog.length = 0;
  });

  async function openAboutDisk() {
    const id = FIXTURE_TARGET.container.id;
    await renderPage(page, { state: 'diskFull', path: '/support?new=1', shell: { realms: [], realmId: 'all', computerId: id, computers: [{ id, name: 'atlas', running: true }] } });
    await userEvent.click(await screen.findByRole('radio', { name: /is 95% full/ }, T));
    await userEvent.type(screen.getByRole('textbox', { name: new RegExp(`^${strings['new.message']}`) }), 'Please help.');
  }
  const send = () => userEvent.click(screen.getByRole('button', { name: strings['action.sendTicket'] }));

  it('the card fills in the subject, and its facts go along as shown', async () => {
    await openAboutDisk();
    const shown = await screen.findByText(/^95% full, /, undefined, T);
    await send();
    await waitFor(() => expect(sent()['body']).toBeDefined(), T);
    expect(sent()['subject']).toMatch(/^The disk of .+ is 95% full$/);
    expect(sent()['body']).toContain('Please help.\n\nSent along by the Hub:\nComputer: ');
    // A no-break space of a number goes out as a plain one.
    expect(sent()['body']).toContain(`Disk: ${shown.textContent?.replace(/\s+/gu, ' ')}`);
  });

  it('switched off, only the person’s own words go out', async () => {
    await openAboutDisk();
    await userEvent.click(await screen.findByRole('switch', { name: strings['along.switch'] }, T));
    expect(screen.getByText(strings['along.none'])).toBeInTheDocument();
    await send();
    await waitFor(() => expect(sent()['body']).toBe('Please help.'), T);
  });
});
