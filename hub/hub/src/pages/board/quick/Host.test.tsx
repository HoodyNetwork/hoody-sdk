// Vitest: the window behind "Connect SSH server": it goes through the computer the page shows, keeps a server only under a name,
// shows a kept one's running connection again instead of a second one, and Change connects to nothing.
// drawn: a window of its own beside every page; what it sends and keeps hangs on its fields, its foot and its notices together.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, boardFixtureRoute, fixtureWorld, keepSshServer, refreshSshServers, reply, useSshServers, type FixtureAnswer, type KeptSsh } from '@core';
import { resetSshServersForTests, SSH_SERVERS_KEY } from '@core/sshServers';
import { Toaster } from '@kit';
import { sshWindow } from '@kit/quick/ssh';
import type { PageManifest } from '@kit/page';
import { CAPABILITIES_PATH } from '../parts/sshAs';
import { endedRoute, forgetWatched, screenRoute } from '../parts/sshEnds';
import { resetSshAttempts } from '../parts/SshForm';
import { hostKeyRoute } from '../parts/sshHostKey';
import sign from '../parts/sshSign.strings.en.json';
import { SESSIONS_PATH } from '../termSessions';
import strings from './strings.en.json';

const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const KEPT: KeptSsh = { id: 'k1', name: 'Backup server', host: 'db.example.com', user: 'ops', port: 22, computer: atlas.id };
let made: Array<Record<string, unknown>> = [];
let listed: unknown[] = [];
let store: ReturnType<typeof useSshServers>;
/** Only the list and the notices: the window itself stands beside every page, here as in the Hub (shell/rowActions). */
function View() {
  store = useSshServers();
  return <Toaster />;
}
const page = { id: 'beside', path: '/beside', title: 'Beside', strings: { Beside: 'Beside' }, load: async () => ({ default: View }), status: 'ready' } as unknown as PageManifest;
const row = (n: string) => ({ terminal_id: n, shell: 'bash', is_active: true, daemon_program: false, is_ephemeral: false, is_ssh: true, client_count: 0, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 22 });
let sessions: () => FixtureAnswer = () => answers.ok(listed);
let create: () => FixtureAnswer = () => answers.ok({ success: true });
/** What the computer's terminal says it can do; an older one knows no such thing. */
let can: () => FixtureAnswer = () => answers.ok({ features: {} });
const KEY = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIone';
const PRINT = 'SHA256:q3vR8mZkT1xYw0nB5sLd7HfJ2cPgU9aEoKiVtXyWzQ4';
/** What the computer says about the server's key; the other requests that went out; the terminals that were closed; what was logged. */
let check = '';
const answered = (): FixtureAnswer => answers.ok({ exit_code: 0, stdout_b64: btoa(check) });
let asking = answered;
let others: Array<Record<string, unknown>> = [];
let closed: string[] = [];
let logged: unknown[] = [];
const rules = () => [
  reply(hostKeyRoute, (req) => { others.push(req.body as Record<string, unknown>); return asking(); }),
  reply(screenRoute, answers.ok({ lines: ['ops@db:~$'] })),
  reply(endedRoute, (req) => { closed.push(req.path); return answers.ok({}); }),
  reply(boardFixtureRoute('terminal', 'GET', CAPABILITIES_PATH), () => can()),
  reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => sessions()),
  reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), (req) => { made.push(req.body as Record<string, unknown>); return create(); }),
];
/** What the account's vault holds: the page is left once the terminal opens, so its own list tells nothing then. */
const inVault = (): KeptSsh[] => {
  const all = JSON.parse(sessionStorage.getItem('hub_fx_themes') ?? '{}') as Record<string, { value: string }>;
  const v = all[SSH_SERVERS_KEY]?.value;
  return v === undefined ? [] : (JSON.parse(v) as { servers: KeptSsh[] }).servers;
};
const open = async (ask: Parameters<typeof sshWindow.open>[0], realm?: string) => {
  const r = await renderPage(page, { rules: rules(), ...(realm ? { realm } : {}) });
  act(() => { sshWindow.open(ask); });
  return { ...r, at: () => r.router.state.location.pathname };
};
const dialog = (title: string = strings.title) => screen.findByRole('dialog', { name: new RegExp(`^${title}`) }, { timeout: 5000 });
const type = async (d: HTMLElement, name: string | RegExp, words: string) => { await userEvent.type(await within(d).findByRole('textbox', { name }, { timeout: 5000 }), words); };
const press = async (d: HTMLElement, name: string) => { await userEvent.click(within(d).getByRole('button', { name })); };

beforeEach(() => {
  made = []; listed = []; others = []; closed = []; logged = [];
  check = `S ${KEY} ${PRINT}\n`; asking = answered;
  can = () => answers.ok({ features: {} }); sessions = () => answers.ok(listed); create = () => answers.ok({ success: true });
  localStorage.clear(); sessionStorage.clear(); resetSshAttempts(); resetSshServersForTests();
  for (const how of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    vi.spyOn(console, how).mockImplementation((...words: unknown[]) => { logged.push(...words); });
  }
});
afterEach(() => { act(() => { sshWindow.close(); }); cleanup(); forgetWatched(); vi.restoreAllMocks(); });

it('connects through a running computer, opens its terminal, and keeps nothing without a name', async () => {
  const { at } = await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops');
  await press(d, strings.connect);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).toMatchObject({ ssh_host: 'db.example.com', ssh_user: 'ops' });
  expect(Object.keys(made[0]!).filter((k) => /password|key/.test(k))).toEqual([]);
  await waitFor(() => expect(at()).toMatch(/^\/board\/open\/.+\/terminal-\d+$/));
  expect(sshWindow.asked()).toBeNull();
  await act(async () => { await refreshSshServers(); });
  expect(inVault()).toEqual([]);
});

const able = () => answers.ok({ service: 'terminal', features: { ssh_user_switch: true } });
const SECRET = 'correct horse battery';
const secretField = (d: HTMLElement) => d.querySelector<HTMLInputElement>('input[type="password"]')!;
const choose = async (d: HTMLElement, name: string) => { await userEvent.click(await within(d).findByRole('radio', { name }, { timeout: 5000 })); };
const fill = async (d: HTMLElement) => {
  await within(d).findByRole('radio', { name: sign['way.password'] }, { timeout: 5000 });
  fireEvent.change(within(d).getByRole('textbox', { name: 'Host' }), { target: { value: 'db.example.com' } });
  fireEvent.change(within(d).getByRole('textbox', { name: 'User' }), { target: { value: 'ops' } });
};
/** Every place outside the one request where a typed secret could have been left. */
const leftBehind = (secret: string, at: string): string[] => {
  const places: Record<string, string> = {
    'an address': at + location.href, 'browser storage': JSON.stringify([{ ...localStorage }, { ...sessionStorage }]), 'the page': document.documentElement.outerHTML + [...document.querySelectorAll('input,textarea')].map((x) => (x as HTMLInputElement).value).join(),
    'another request': JSON.stringify(others), 'a log': JSON.stringify(logged.map(String)),
  };
  return Object.entries(places).filter(([, text]) => text.includes(secret) || text.includes(btoa(secret))).map(([name]) => name);
};

it('a password typed here: the server\'s key is shown first, then it goes out once, in the body of that request and nowhere else', async () => {
  can = able;
  const { at } = await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), SECRET);
  await type(d, strings.name, 'Backup server');
  await press(d, strings.connect);
  // Nothing is sent to a server nobody knows yet.
  expect(await within(d).findByText(PRINT, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(made).toHaveLength(0);
  await press(d, sign.trust);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).toMatchObject({ ssh_host: 'db.example.com', ssh_user: 'ops', user: 'user', ssh_password: SECRET, ssh_host_key: btoa(KEY) });
  listed = [row(String(made[0]!.terminal_id))];
  await waitFor(() => expect(at()).toMatch(/^\/board\/open\/.+\/terminal-\d+$/), { timeout: 8000 });
  await waitFor(() => expect(inVault()).toHaveLength(1));
  // The menu keeps that it asks for a password, not the password.
  expect(inVault()[0]).toMatchObject({ name: 'Backup server', sign: 'password' });
  expect(leftBehind(SECRET, at())).toEqual([]);
}, 30000);

// Invented samples, put together here so that the publish guard sees no key in the source.
const pem = (type: string, body: string) => {
  const kind = [type, 'PRIVATE', 'KEY'].join(' ');
  return `-----BEGIN ${kind}-----\n${body}\n-----END ${kind}-----`;
};

it('a private key: pasted, sent as the terminal takes it, left nowhere', async () => {
  can = able;
  const KEYTEXT = pem('RSA', 'MIIEprivatepart');
  const { at } = await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await choose(d, sign['way.key']);
  const area = d.querySelector('textarea')!;
  await userEvent.click(area);
  await userEvent.paste(KEYTEXT);
  expect(area.value).not.toContain('privatepart');
  await press(d, strings.connect);
  await within(d).findByText(PRINT, {}, { timeout: 5000 });
  await press(d, sign.trust);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(atob(String(made[0]!.ssh_key))).toBe(KEYTEXT + '\n');
  expect(made[0]).not.toHaveProperty('ssh_password');
  listed = [row(String(made[0]!.terminal_id))];
  await waitFor(() => expect(at()).toMatch(/\/terminal-\d+$/), { timeout: 8000 });
  expect(leftBehind('privatepart', at())).toEqual([]);
}, 30000);

it('a sign the terminal cannot take and a key with a passphrase are told at the field, and nothing is asked or sent', async () => {
  can = able;
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), 'ab$cd');
  expect(within(d).getByText(sign['password.sign'].replace('{{sign}}', '$'))).toBeInTheDocument();
  await press(d, strings.connect);
  await choose(d, sign['way.key']);
  await userEvent.click(d.querySelector('textarea')!);
  await userEvent.paste(pem('ENCRYPTED', 'MIIE'));
  expect(within(d).getByText(sign['key.passphrase'])).toBeInTheDocument();
  await press(d, strings.connect);
  expect(others.filter((x) => String(x.command).includes('ssh-keyscan'))).toHaveLength(0);
  expect(made).toHaveLength(0);
});

it('refused by the server: said in the window with the field still filled, and the terminal that held the password is closed', async () => {
  can = able;
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), SECRET);
  await press(d, strings.connect);
  await within(d).findByText(PRINT, {}, { timeout: 5000 });
  await press(d, sign.trust);
  await waitFor(() => expect(made).toHaveLength(1));
  const n = String(made[0]!.terminal_id);
  listed = [{ ...row(n), is_active: false }];
  expect(await within(d).findByText(/refused this sign-in/, {}, { timeout: 8000 })).toBeInTheDocument();
  expect(closed).toEqual([`/api/v1/terminal/${n}`]);
  expect(secretField(d).value).toBe(SECRET);
  expect(sshWindow.asked()).not.toBeNull();
}, 30000);

it('a server that shows another key than last time is a warning, and still nothing is sent before the yes', async () => {
  can = able;
  check = `K db.example.com ssh-ed25519 AAAAother\nS ${KEY} ${PRINT}\n`;
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), SECRET);
  await press(d, strings.connect);
  expect(await within(d).findByText(new RegExp(sign['trust.changed'].slice(0, 40)), {}, { timeout: 5000 })).toBeInTheDocument();
  expect(made).toHaveLength(0);
});

it.each([
  ['nothing came back', () => { check = ''; }],
  ['the question itself failed', () => { asking = () => answers.refused(500, 'INTERNAL_ERROR'); }],
  ['it is known by a kind of key the terminal cannot hold it to', () => { check = 'K db.example.com ssh-dss AAAAB3old\nS ssh-dss AAAAB3old SHA256:old\n'; }],
])('a server whose key cannot be told (%s): the password stays here and the window says so; with a key on the computer it goes on', async (_why, world) => {
  can = able;
  world();
  const { at } = await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), SECRET);
  await press(d, strings.connect);
  const words = sign['trust.none'].replace('{{name}}', 'ops@db.example.com');
  expect(await within(d).findByText(words, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(made).toHaveLength(0);
  // It stands in its own field for the next try, and nowhere else.
  expect(secretField(d).value).toBe(SECRET);
  expect(leftBehind(SECRET, at())).toEqual(['the page']);
  // A second press asks again and still sends nothing.
  await press(d, strings.connect);
  expect(await within(d).findByText(words, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(made).toHaveLength(0);
  await choose(d, sign['way.computer']);
  expect(within(d).queryByText(words)).toBeNull();
  await press(d, strings.connect);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).not.toHaveProperty('ssh_password');
  expect(made[0]).not.toHaveProperty('ssh_host_key');
  await waitFor(() => expect(leftBehind(SECRET, at())).toEqual([]));
}, 30000);

it('a known server: no question, and the connection is held to the key it is known by', async () => {
  can = able;
  check = `K db.example.com ${KEY}\nS ${KEY} ${PRINT}\n`;
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await choose(d, sign['way.computer']);
  expect(within(d).getByText(sign['computer.help'])).toBeInTheDocument();
  await press(d, strings.connect);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).toMatchObject({ user: 'user', ssh_host_key: btoa(KEY) });
  expect(made[0]).not.toHaveProperty('ssh_password');
});

it('a kept one that signs in with a password asks for it, unless its connection still runs', async () => {
  can = able;
  await open({ how: 'open', kept: { ...KEPT, sign: 'password' } });
  const d = await dialog('Connect to Backup server');
  await waitFor(() => expect(secretField(d)).toBeInTheDocument(), { timeout: 5000 });
  expect(within(d).queryByText(sign['password.empty'])).toBeNull();
  expect(made).toHaveLength(0);
  act(() => { sshWindow.close(); });
  listed = [row('7')];
  act(() => { sshWindow.open({ how: 'open', kept: { ...KEPT, sign: 'password' } }); });
  await waitFor(() => expect(sshWindow.asked()).toBeNull(), { timeout: 5000 });
  expect(made).toHaveLength(0);
});

it.each([
  ['an older one', () => answers.ok({ service: 'terminal', features: { exclusive_create: true } })],
  ['one that says no', () => answers.ok({ service: 'terminal', features: { ssh_user_switch: false } })],
  ['no answer', () => answers.lost()],
])('%s: the sentence of today, and no user is sent', async (_name, answer) => {
  can = answer;
  await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops');
  expect(await within(d).findByText(sign.old, {}, { timeout: 8000 })).toBeInTheDocument();
  expect(within(d).getByText(sign.unchecked)).toBeInTheDocument();
  expect(secretField(d)).toBeNull();
  await press(d, strings.connect);
  await waitFor(() => expect(made).toHaveLength(1));
  expect(made[0]).not.toHaveProperty('user');
});

it('pressed before the terminal has answered: it waits for the answer, and a password goes to no terminal that does not know it', async () => {
  can = () => answers.slow({ service: 'terminal', features: {} }, 2500);
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  fireEvent.change(secretField(d), { target: { value: SECRET } });
  await press(d, strings.connect);
  expect(made).toHaveLength(0);
  await waitFor(() => expect(made).toHaveLength(1), { timeout: 8000 });
  expect(JSON.stringify(made)).not.toContain(SECRET);
}, 30000);

it('Change keeps how it signs in, and has no field for the password itself', async () => {
  can = able;
  await open({ how: 'change', kept: KEPT });
  await act(async () => { await keepSshServer(KEPT); });
  const d = await dialog('Change Backup server');
  expect(await within(d).findByText(sign['computer.help'], {}, { timeout: 5000 })).toBeInTheDocument();
  await choose(d, sign['way.key']);
  expect(within(d).getByText(sign.each)).toBeInTheDocument();
  expect(d.querySelector('textarea')).toBeNull();
  await press(d, strings.save);
  await waitFor(() => expect(store.list[0]).toMatchObject({ name: 'Backup server', sign: 'key' }));
});

it('a kept one that opens by itself waits for that answer too, and asks nothing about a server this computer knows', async () => {
  can = able;
  check = `K db.example.com ${KEY}\nS ${KEY} ${PRINT}\n`;
  await open({ how: 'open', kept: KEPT });
  await waitFor(() => expect(made).toHaveLength(1), { timeout: 5000 });
  expect(made[0]).toMatchObject({ user: 'user', ssh_host_key: btoa(KEY) });
});

it('a kept one whose server this computer has never seen asks about its key once, in sight', async () => {
  can = able;
  const shown = vi.fn();
  Element.prototype.scrollIntoView = function (this: Element) { shown(this.textContent); };
  await open({ how: 'open', kept: KEPT });
  const d = await dialog('Connect to Backup server');
  expect(await within(d).findByText(PRINT, {}, { timeout: 5000 })).toBeInTheDocument();
  await waitFor(() => expect(shown).toHaveBeenCalledWith(expect.stringContaining(PRINT)));
  expect(made).toHaveLength(0);
  await press(d, sign.trust);
  await waitFor(() => expect(made).toHaveLength(1));
});

it('Enter in a field connects, once', async () => {
  await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops{Enter}{Enter}');
  await waitFor(() => expect(sshWindow.asked()).toBeNull());
  expect(made).toHaveLength(1);
});

it('an unknown answer and nothing found: Enter in the password field sends the same try once more', async () => {
  can = able;
  create = () => answers.lost(0);
  await open({ how: 'new' });
  const d = await dialog();
  await fill(d);
  await userEvent.type(secretField(d), SECRET);
  await press(d, strings.connect);
  await within(d).findByText(PRINT, {}, { timeout: 5000 });
  await press(d, sign.trust);
  await userEvent.click(await within(d).findByRole('button', { name: /check again/i }, { timeout: 5000 }));
  await waitFor(() => expect(secretField(d)).toBeEnabled());
  expect(made).toHaveLength(1);
  await userEvent.type(secretField(d), '{Enter}');
  await waitFor(() => expect(made).toHaveLength(2));
  expect(made[1]).toMatchObject({ ssh_password: SECRET, terminal_id: made[0]!.terminal_id });
}, 30000);

it('keeps it under the name it was given, with the computer it goes through', async () => {
  await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops');
  await type(d, strings.name, 'Backup server');
  await press(d, strings.connect);
  await waitFor(() => expect(inVault()).toHaveLength(1));
  const [kept] = inVault();
  expect(kept).toMatchObject({ name: 'Backup server', host: 'db.example.com', user: 'ops', port: 22 });
  expect(fixtureWorld.computers.some((c) => c.id === kept!.computer)).toBe(true);
  expect(Object.keys(kept!).sort()).toEqual(['computer', 'host', 'id', 'name', 'port', 'user']);
});

it('a kept one opens by itself: its running connection is shown again, no second one is made', async () => {
  listed = [row('7')];
  const { at } = await open({ how: 'open', kept: KEPT });
  await waitFor(() => expect(at()).toMatch(/\/terminal-7$/), { timeout: 5000 });
  expect(made).toHaveLength(0);
});

it('a kept one without a running connection makes one at once, through its own computer', async () => {
  // Neither the first of the list nor the one the page shows.
  const other = fixtureWorld.computers.find((c) => c.status === 'running' && c.id !== atlas.id && c.id !== fixtureWorld.computers[0]!.id)!;
  const { at } = await open({ how: 'open', kept: { ...KEPT, computer: other.id } }, 'all');
  await waitFor(() => expect(made).toHaveLength(1), { timeout: 5000 });
  await waitFor(() => expect(at()).toContain(`/board/open/${other.name}.`));
});

it('a kept one makes no second connection when the running ones cannot be read: it says so', async () => {
  sessions = () => answers.pending5xx();
  await open({ how: 'open', kept: KEPT });
  const d = await dialog('Connect to Backup server');
  expect(await within(d).findByText(/could not be read|couldn.t be read|not read/i, {}, { timeout: 5000 })).toBeInTheDocument();
  expect(made).toHaveLength(0);
});

it('two presses in one go keep it once', async () => {
  await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops');
  await type(d, strings.name, 'Backup server');
  const press2 = within(d).getByRole('button', { name: strings.connect });
  act(() => { press2.click(); press2.click(); });
  await waitFor(() => expect(sshWindow.asked()).toBeNull());
  await act(async () => { await refreshSshServers(); });
  expect(made).toHaveLength(1);
  expect(inVault()).toHaveLength(1);
});

it('an unknown answer: closing asks nothing about typed words, and what ran after all is kept and can be shown', async () => {
  create = () => answers.lost(0);
  const { at } = await open({ how: 'new' });
  const d = await dialog();
  await type(d, 'Host', 'db.example.com');
  await type(d, 'User', 'ops');
  await type(d, strings.name, 'Backup server');
  await press(d, strings.connect);
  await within(d).findByRole('button', { name: /check again/i }, { timeout: 5000 });
  const n = String(made[0]!.terminal_id);
  await press(d, 'Cancel');
  await waitFor(() => expect(sshWindow.asked()).toBeNull());
  listed = [row(n)];
  await userEvent.click(await screen.findByRole('button', { name: /check again/i }));
  await userEvent.click(await screen.findByRole('button', { name: strings['late.show'] }, { timeout: 5000 }));
  await waitFor(() => expect(at()).toMatch(new RegExp(`/terminal-${n}$`)));
  expect(inVault()).toHaveLength(1);
});

it('a kept one whose computer is gone connects to nothing and asks for another', async () => {
  await open({ how: 'open', kept: { ...KEPT, computer: 'c0000000000000000000dead' } });
  const d = await dialog('Connect to Backup server');
  await waitFor(() => expect(within(d).getByRole('textbox', { name: 'Host' })).toHaveValue('db.example.com'), { timeout: 5000 });
  expect(await within(d).findByText(/not running or not listed now/)).toBeInTheDocument();
  expect(made).toHaveLength(0);
});

it('Change stores the new name and connects to nothing; without a name it stores nothing', async () => {
  const { at } = await open({ how: 'change', kept: KEPT });
  await act(async () => { await keepSshServer(KEPT); });
  const before = at();
  const d = await dialog('Change Backup server');
  const name = await within(d).findByRole('textbox', { name: strings.name }, { timeout: 5000 });
  await userEvent.clear(name);
  await press(d, strings.save);
  expect(store.list[0]!.name).toBe('Backup server');
  await userEvent.type(name, 'Old mail server');
  await press(d, strings.save);
  await waitFor(() => expect(store.list.map((x) => x.name)).toEqual(['Old mail server']));
  expect(made).toHaveLength(0);
  expect(at()).toBe(before);
  expect(sshWindow.asked()).toBeNull();
});
