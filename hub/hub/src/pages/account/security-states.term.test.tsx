// The account's security sections in the terminal, in the states where a reader is easily misled:
//   - nothing could be read: the Security checklist is one line with one Try again, never three stacked;
//   - one read still out: the lines that did answer are drawn, the other keeps a skeleton row;
//   - a checklist line too long for the narrow rail puts its button on a row of its own, under the whole sentence;
//   - Sign-in sessions keep where a session signed in from at 80 columns, and give up Keys made first;
//   - ended sessions at 120 columns keep each address and each reason whole;
//   - Security history keeps Through (Browser or Hoody CLI) at 80 columns, and a refused event's words whole;
//   - turned on and turned off stay whole in Security history at 80 columns, so the two never read the same, and so does
//     every address in From;
//   - two-step sign-in off while the profile loads: the checklist waits for it instead of guessing the password line;
//   - a refused password change puts the focus back on Current password, the first of the emptied fields;
//   - the two-step status that could not be read is one error block, not a setting row;
//   - an email change that waits has its own checklist line, naming the address.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

const S = strings;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string | undefined => focusedNode(tree())?.name;
function all(nodes: readonly SemNode[], pred: (n: SemNode) => boolean, out: SemNode[] = []): SemNode[] {
  for (const n of nodes) {
    if (pred(n)) out.push(n);
    all(n.children, pred, out);
  }
  return out;
}
const region = (): SemNode => {
  const r = all(tree(), (n) => n.role === 'region' && n.name === S['sum.railTitle'])[0];
  if (!r) throw new Error(`no Security region\n${s!.frame}`);
  return r;
};
const buttons = (root: SemNode, name: string): SemNode[] => all([root], (n) => n.role === 'button' && n.name === name);
/** The table's header row in the frame: the line that starts a table with this first column. */
// The header row starts at the pane's edge: after a card's or the sidebar's rule, or at the line's start (an open card on a narrow screen).
const headerLine = (first: string): string => s!.frame.split('\n').find((l) => new RegExp(`(?:^|│)\\s+${first}\\s`).test(l)) ?? '';
const says = (root: SemNode, text: string): SemNode | undefined => all([root], (n) => n.name === text && n.role !== 'button')[0];

test('nothing could be read: the checklist is one line with one Try again', async () => {
  s = await renderPage({ page: 'account', fx: 'error', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  expect(s.frame).toContain(S['sum.allUnknown']);
  expect(buttons(r, S['sum.tryAgain']), s.frame).toHaveLength(1);
  expect(s.frame).not.toContain(S['sum.emailUnknown']);
  expect(s.failures).toEqual([]);
}, 240_000);

test('one status could not be read: its own line and Try again, the others as read', async () => {
  s = await renderPage({ page: 'account', fx: 'twofa-unreadable', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  expect(s.frame).toContain(S['sum.twofaUnknown']);
  expect(s.frame).toContain(S['sum.emailOk']);
  expect(buttons(r, S['sum.tryAgain']), s.frame).toHaveLength(1);
}, 240_000);

test('the profile still loading: the two-step and sessions lines are already drawn', async () => {
  s = await renderPage({ page: 'account', fx: 'emails-loading', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  expect(says(r, S['sum.twofaOn']), s.frame).toBeDefined();
  expect(buttons(r, S['sum.review']), s.frame).toHaveLength(1);
  // The email line is not guessed while its read is out.
  expect(s.frame).not.toContain(S['sum.emailOk']);
  expect(s.frame).not.toContain(S['sum.emailNo']);
}, 240_000);

test('a line too long for the rail: the button sits on its own row under the whole sentence', async () => {
  s = await renderPage({ page: 'account', fx: 'email-unverified', cols: 200, rows: 50 });
  await s.settle();
  const r = region();
  const sentence = says(r, S['sum.emailNo']);
  const resend = buttons(r, S['p.resend'])[0];
  expect(sentence, s.frame).toBeDefined();
  expect(resend, s.frame).toBeDefined();
  const [, sy, sw, sh] = sentence!.box;
  const [, by, bw, bh] = resend!.box;
  expect(Math.min(sw, sh, bw, bh), s.frame).toBeGreaterThan(0);
  // Under the sentence's last line: the sentence is never split around the button.
  expect(by, s.frame).toBeGreaterThanOrEqual(sy + sh);
}, 240_000);

test('a line that fits keeps its button at the end of its row', async () => {
  s = await renderPage({ page: 'account', fx: 'email-unverified', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  const sentence = says(r, S['sum.emailNo']);
  const resend = buttons(r, S['p.resend'])[0];
  expect(sentence, s.frame).toBeDefined();
  expect(resend, s.frame).toBeDefined();
  expect(resend!.box[1], s.frame).toBe(sentence!.box[1]);
}, 240_000);

test('nobody else signed in: the line says so in words', async () => {
  s = await renderPage({ page: 'account', fx: 'sessions-empty', cols: 120, rows: 40 });
  await s.settle();
  expect(s.frame).toContain(S['sum.sessionsNone']);
  expect(s.frame).not.toContain('0 other');
}, 240_000);

test('an email change that waits: the checklist says so, naming the address', async () => {
  s = await renderPage({ page: 'account', fx: 'email-pending-other', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  expect(says(r, S['sum.emailPending'].replace('{{email}}', 'someone.else@example.com')), s.frame).toBeDefined();
  expect(s.frame).toContain('◷');
}, 240_000);

test('sign-in sessions at 80 columns keep where each signed in from, and give up Keys made first', async () => {
  s = await renderPage({ page: 'account', cols: 80, rows: 24, path: '/account?section=sessions' });
  await s.settle();
  const header = headerLine(S['s.col.device']);
  expect(header, s.frame).toContain(S['s.col.where']);
  expect(header, s.frame).not.toContain(S['s.col.keys']);
}, 240_000);

test('ended sessions at 120 columns say where each signed in from and why it ended, both whole', async () => {
  s = await renderPage({ page: 'account', cols: 120, rows: 40, path: '/account?state=ended&section=sessions' });
  await s.settle();
  const header = headerLine(S['s.col.device']);
  expect(header, s.frame).toContain(S['s.col.ended']);
  expect(header, s.frame).toContain(S['s.col.where']);
  // Each fixture row (device, its address and country, why it ended) on its own line, none of them cut.
  const rows: ReadonlyArray<readonly [string, string, string]> = [
    ['Safari on iPhone', '192.0.2.88 · US', S['s.r.user_revoked']],
    ['build-server', '203.0.113.90 · SG', S['s.r.expired']],
    ['Edge on Windows', '198.51.100.130 · GB', S['s.r.password_changed']],
    ['Chrome on Android', '192.0.2.12 · IN', S['s.r.others_revoked']],
    ['Chrome on macOS', '203.0.113.24 · SG', S['s.r.two_factor_changed']],
    ['Firefox on Linux', '198.51.100.7 · DE', S['s.r.session_cap']],
  ];
  const lines = s.frame.split('\n');
  for (const [device, where, reason] of rows) {
    const line = lines.find((l) => l.includes(device)) ?? '';
    expect(line, s.frame).toContain(where);
    expect(line, s.frame).toContain(reason);
  }
}, 240_000);

test('security history at 80 columns keeps Through', async () => {
  s = await renderPage({ page: 'account', cols: 80, rows: 24, path: '/account?section=history' });
  await s.settle();
  const header = headerLine(S['h.col.event']);
  expect(header, s.frame).toContain(S['h.col.client']);
  expect(header, s.frame).toContain(S['h.col.where']);
  // The country words are whole, never cut to fit a fixed width.
  expect(s.frame).not.toContain('country…');
}, 240_000);

test('security history with Everything at 80 columns keeps the words of a refused event whole, and Through', async () => {
  s = await renderPage({ page: 'account', cols: 80, rows: 24, path: '/account?section=history&history=all' });
  await s.settle();
  expect(headerLine(S['h.col.event']), s.frame).toContain(S['h.col.client']);
  expect(s.frame).toContain(S['h.e.login_failed']);
  expect(s.frame).not.toContain('Sign-in…');
}, 240_000);

test('security history with Everything at 80 columns: turned on and turned off never read the same, and every address is whole', async () => {
  s = await renderPage({ page: 'account', fx: 'history-pairs', cols: 80, rows: 24, path: '/account?section=history&history=all' });
  await s.settle();
  // Each event's words whole: cut to fit, "turned on" and "turned off" would both read "turned o…".
  for (const k of ['h.e.otp_enabled', 'h.e.otp_disabled', 'h.e.token_gate_enabled', 'h.e.token_gate_disabled'] as const) {
    expect(s.frame, k).toContain(S[k]);
  }
  // Every address whole too: From keeps them and only a country may be cut; Through gives way when all do not fit.
  const rows = s.frame.split('\n').filter((l) => / days? ago /.test(l));
  expect(rows.length, s.frame).toBeGreaterThan(5);
  // The cut mark may stand right after an address when the country has no cell left, so each row's address is
  // read up to it and must be one of the addresses the history holds, digit for digit.
  const whole = ['203.0.113.24', '198.51.100.7', '192.0.2.88', '203.0.113.90', '198.51.100.201', '198.51.100.130', '192.0.2.12'];
  for (const line of rows) expect(whole, line).toContain(/ago\s+([\d.]+)(?: |…|$)/.exec(line)?.[1] ?? '');
  for (const ip of whole) expect(s.frame, ip).toContain(ip);
}, 240_000);

test('two-step sign-in off while the profile still loads: the checklist waits, never says a password alone signs in', async () => {
  s = await renderPage({ page: 'account', fx: 'twofa-off-profile-loading', cols: 120, rows: 40 });
  await s.settle();
  const r = region();
  // Whether the account has a password is not known yet: the line keeps its skeleton row, with no Turn on.
  expect(says(r, S['sum.twofaOff']), s.frame).toBeUndefined();
  expect(s.frame).not.toContain(S['sum.twofaOff']);
  expect(buttons(r, S['2fa.turnOn']), s.frame).toHaveLength(0);
}, 240_000);

test('a refused password change: the focus is back on Current password', async () => {
  s = await renderPage({ page: 'account', fx: 'pw-wrong', cols: 120, rows: 40, path: '/account?sheet=password' });
  await s.settle();
  expect(focused(), s.frame).toBe(S['pw.current']);
  await s.keys.type('an-old-Password-1');
  await s.keys.press('tab');
  expect(focused(), s.frame).toBe(S['pw.new']);
  await s.keys.type('a-new-Password-22');
  await s.keys.press('tab');
  for (let i = 0; i < 4 && focused() !== S['pw.again']; i++) await s.keys.press('tab');
  expect(focused(), s.frame).toBe(S['pw.again']);
  await s.keys.type('a-new-Password-22');
  await s.keys.press('enter');
  await s.releaseHeld();
  await s.settle();
  expect(s.frame).toContain(S['err.password']);
  expect(focused(), s.frame).toBe(S['pw.current']);
}, 240_000);

test('two-step status that could not be read: one error block with one Try again in its section', async () => {
  s = await renderPage({ page: 'account', fx: 'twofa-unreadable', cols: 120, rows: 40, path: '/account?section=two-step' });
  await s.settle();
  expect(s.frame).toContain(S['2fa.unreadLine']);
  expect(s.frame).toContain(S['2fa.unreadHelp']);
  // The failure's own words and its help are not laid side by side as a label column and a value column.
  const line = s.frame.split('\n').find((l) => l.includes(S['2fa.unreadLine'])) ?? '';
  expect(line, s.frame).not.toContain(S['2fa.title'] + '  ');
  expect(line, s.frame).not.toContain('The Hub could');
}, 240_000);

test('a two-step change that may have gone through: the section banner names the change, above the row', async () => {
  s = await renderPage({ page: 'account', fx: 'twofa-pending', cols: 120, rows: 40, path: '/account?sheet=off&section=two-step' });
  await s.settle();
  expect(focused(), s.frame).toBe(S['pw.current']);
  await s.keys.type('pw');
  await s.keys.press('tab');
  await s.keys.type('123456');
  await s.keys.press('enter');
  await s.releaseHeld();
  await s.keys.press('escape');
  await s.settle();
  const lines = s.frame.split('\n');
  const at = lines.findIndex((l) => l.includes(S['2fa.held.off']));
  // The setting row: the section's label and its state word on one line.
  const row = lines.findIndex((l) => new RegExp(`${S['2fa.title']}\\s+\\S* ?${S['2fa.on']}\\b`).test(l));
  expect(at, s.frame).toBeGreaterThan(-1);
  expect(row, s.frame).toBeGreaterThan(-1);
  // Above the setting row and from the section's left edge, not squeezed into the row's value column.
  expect(at, s.frame).toBeLessThan(row);
  expect(lines[at]!.indexOf(S['2fa.held.off']), s.frame).toBeLessThan(lines[row]!.indexOf(S['2fa.on'], lines[row]!.indexOf(S['2fa.title']) + S['2fa.title'].length));
}, 240_000);

test('new backup codes: Done says why it waits', async () => {
  s = await renderPage({ page: 'account', cols: 120, rows: 40, path: '/account?sheet=codes' });
  await s.settle();
  expect(focused(), s.frame).toBe(S['pw.current']);
  await s.keys.type('pw');
  await s.keys.press('tab');
  await s.keys.type('123456');
  await s.keys.press('enter');
  await s.releaseHeld();
  await s.settle();
  const done = all(tree(), (n) => n.role === 'button' && n.name === S['2fa.done'])[0];
  expect(done, s.frame).toBeDefined();
  expect(done!.states.disabled, s.frame).toBe(true);
  expect(done!.description ?? '', JSON.stringify(done)).toContain(S['2fa.reason.saved']);
}, 240_000);
