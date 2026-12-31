// The Add storage window as a person meets it, on real core (sample answers): choose a service, its fields, the folder's name, Connect.
// Connecting opens the folder too. What was typed stays after a refusal and is gone after anything else.
import { bootFixtureCore, queryClient, type FixtureRequest } from '@core';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a router harness: the tables read the URL; not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import type { ReactElement } from 'react';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { storageRules, type StorageOpts } from './fixtures';
import { SECRET_KEYS } from './providers';
import { StorageTab, type StorageComputer } from './StorageTab';
import strings from './strings.en.json';
import { choose, connect, dlg, more, next } from './testing.add';

const routed = (node: ReactElement) => <RouterProvider router={createRouter({ routeTree: createRootRoute({ component: () => node }), history: createMemoryHistory({ initialEntries: ['/'] }) })} />;
const C = { id: 'c'.repeat(24), name: 'atlas', status: 'running', project_id: 'p'.repeat(24), server_id: 's'.repeat(24), server_name: 'n12' } as StorageComputer;
const SECRET = 'sample-secret-value';
const TOKEN = '{"access_token":"sample-ACCESS","token_type":"Bearer","refresh_token":"sample-REFRESH","expiry":"2026-12-30T10:00:00Z"}';

function boot(o: StorageOpts = {}) {
  const sent: FixtureRequest[] = [];
  bootFixtureCore({ rules: storageRules(Object.assign(o, { onSend: (r: FixtureRequest) => sent.push(r) })) });
  render(routed(<QueryClientProvider client={queryClient}><StorageTab computer={C} canWrite /></QueryClientProvider>));
  return { connects: () => sent.filter((r) => r.path.startsWith('/api/v1/backends/')), opens: () => sent.filter((r) => r.path.includes('mount')) };
}
async function open(service?: string, nth?: number) {
  await userEvent.click(await waitFor(() => {
    const b = screen.getByRole('button', { name: strings.add });
    expect(b).not.toHaveAttribute('aria-disabled', 'true');
    return b;
  }));
  if (service) await choose(service, nth);
}
const word = (k: keyof typeof strings, v: Record<string, string> = {}) => strings[k].replace(/{{(\w+)}}/g, (_m, x: string) => v[x] ?? '');
const field = (label: string) => within(dlg()).getByLabelText(new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), { selector: 'input, textarea' });
const text = (s: string) => within(dlg()).getByText(s);
const type = (label: string, v: string) => userEvent.type(field(label), v);
const button = (k: keyof typeof strings) => within(dlg()).getByRole('button', { name: strings[k] });
/** Every command the window shows, one line each. */
const commands = () => within(within(dlg()).getByRole('group', { name: strings['add.run'] })).getAllByRole('listitem').map((li) => li.querySelector('code')!.textContent);
const command = () => commands()[0];
const paste = async (label: string, v: string) => { await userEvent.click(field(label)); await userEvent.paste(v); };
const s3 = async () => { await type(strings['f.access_key_id'], 'AKID'); await type(strings['f.secret_access_key'], SECRET); };
/** Everything the query and mutation caches and the browser hold, as text. */
const kept = () => JSON.stringify([
  queryClient.getQueryCache().getAll().map((x) => x.state.data), queryClient.getMutationCache().getAll().map((x) => x.state.variables),
  // eslint-disable-next-line no-restricted-globals -- the test reads what the browser keeps, to prove no secret is stored
  { ...localStorage }, { ...sessionStorage },
]);

afterEach(() => {
  cleanup();
  queryClient.clear();
  // eslint-disable-next-line no-restricted-globals -- holds live in localStorage; each test starts clean
  localStorage.clear();
});

describe('step 1: which service', () => {
  it('six services to press and a search for the others; no field, and nothing is sent', async () => {
    const { connects } = boot();
    await open();
    expect(within(within(dlg()).getByRole('list', { name: strings['add.where'] })).getAllByRole('button').map((b) => b.textContent)).toEqual(
      ['Google Drive', 'Dropbox', 'Microsoft OneDrive', 'MEGA', 'Amazon S3', 'Box']);
    expect(within(dlg()).queryAllByRole('textbox')).toHaveLength(0);
    expect(connects()).toHaveLength(0);
  });
  it('is off while the open folders are read only in part, and says so: nothing could be sent at the end', async () => {
    boot({ seed: { mounts: [{ id: 'not-a-mount-id' }] as never } });
    await waitFor(() => expect(screen.getByRole('button', { name: strings.add }).parentElement!.textContent).toBe(strings.add + strings['why.unread']), { timeout: 5000 });
  });
  it('the services like S3 stand under their own heading; the platform\'s own storage is not offered', async () => {
    boot();
    await open();
    await userEvent.click(within(dlg()).getByRole('button', { name: /SFTP or Nextcloud/ }));
    expect(await screen.findByRole('group', { name: strings['pick.s3'] })).toBeInTheDocument();
    await userEvent.type(await screen.findByRole('combobox'), 'Hoody');
    await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0));
  });
  it('Back leads to the choice again, and another service starts with empty fields', async () => {
    boot();
    await open('Amazon S3');
    await s3();
    await userEvent.click(button('add.back'));
    await choose('MEGA');
    expect(field(strings['f.pass'])).toHaveValue('');
  });
});

describe('step 2: its fields', () => {
  it.each([['Hetzner Object Storage', 0, 's3', { provider: 'Hetzner', access_key_id: 'AKID', secret_access_key: SECRET, endpoint: 'fsn1.example.com' }]] as const)('%s opens the S3 fields with its provider set', async (name, nth, kind, body) => {
    const { connects } = boot();
    await open(name, nth);
    await s3();
    const endpoint = within(dlg()).queryByLabelText(new RegExp(`^${strings['f.endpoint']}`));
    if (endpoint) await userEvent.type(endpoint, 'fsn1.example.com');
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.path).toBe(`/api/v1/backends/${kind}`);
    expect(connects()[0]!.body).toMatchObject(body);
  });
  it('Backblaze B2 among the services like S3 opens its own fields; the options stay folded, and a number takes no letters', async () => {
    const { connects } = boot();
    await open('Backblaze B2', 1);
    await type('Account', 'acct123');
    expect(field('Key')).toHaveAttribute('type', 'password');
    await type('Key', SECRET);
    expect(button('add.more')).toHaveAttribute('aria-expanded', 'false');
    await more();
    await userEvent.click(within(dlg()).getByRole('checkbox', { name: /^Hard delete/ }));
    // Letters do not go in.
    await type('Lifecycle', 'ten');
    expect(field('Lifecycle')).toHaveValue('');
    await type('Lifecycle', '7');
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toEqual({ account: 'acct123', key: SECRET, hard_delete: true, lifecycle: 7 });
  });
  it('Next is off and the footer names the first empty field; with the last one filled it is on', async () => {
    boot();
    await open('Amazon S3');
    const need = (k: keyof typeof strings) => word('add.need', { field: strings[k] });
    expect(button('add.next')).toHaveAttribute('aria-disabled', 'true');
    expect(button('add.next')).toHaveAccessibleDescription(need('f.access_key_id'));
    await type(strings['f.access_key_id'], 'AKID');
    expect(button('add.next')).toHaveAccessibleDescription(need('f.secret_access_key'));
    await type(strings['f.secret_access_key'], SECRET);
    expect(button('add.next')).not.toHaveAttribute('aria-disabled', 'true');
  });
  it('a value the program takes no other of is sent without being shown', async () => {
    const { connects } = boot();
    await open('Oracle Cloud Infrastructure Object Storage');
    expect(within(dlg()).queryByLabelText(/^Provider/)).toBeNull();
    for (const [k, v] of [['Namespace', 'ns'], ['Region', 'eu-frankfurt-1'], ['Compartment', 'ocid1.compartment']] as const) {
      if (!within(dlg()).queryByLabelText(new RegExp(`^${k}`))) await more();
      await type(k, v);
    }
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toEqual({ namespace: 'ns', region: 'eu-frankfurt-1', compartment: 'ocid1.compartment', provider: 'no_auth' });
  });
  it('secrets nobody reviewed as plain are masked: HTTP headers, Proton Drive\'s client UID and its 2FA code', async () => {
    boot();
    await open('HTTP');
    await more();
    expect(field('Headers')).toHaveAttribute('type', 'password');
    await userEvent.click(button('add.back'));
    await choose('Proton Drive');
    await more();
    expect(field('2fa')).toHaveAttribute('type', 'password');
    expect(field('Client uid')).toHaveAttribute('type', 'password');
    expect(SECRET_KEYS).toEqual(expect.arrayContaining(['headers', 'client_uid', '2fa']));
  });
  it('a password in an address and a port out of range are said at the field, each once, and nothing goes on', async () => {
    boot();
    await open('SFTP server');
    await type(strings['f.host'], ['https://ada:', 'pw@files.example.dev'].join(''));
    await type(strings['f.user'], 'ada');
    await type(strings['f.pass'], SECRET);
    await more();
    await userEvent.clear(field(strings['f.port']));
    await type(strings['f.port'], '70000');
    expect(within(dlg()).getAllByText(strings['f.port.help'])).toHaveLength(1);
    expect(text(strings['f.address.creds'])).toBeInTheDocument();
    await next();
    expect(within(dlg()).queryByText(strings['add.name'])).toBeNull();
  });
  it('SFTP takes a private key in the password\'s place; its line ends go as \\n', async () => {
    const { connects } = boot();
    await open('SFTP server');
    await type(strings['f.host'], 'files.example.dev');
    await type(strings['f.user'], 'ada');
    const pem = () => within(dlg()).queryByRole('textbox', { name: strings['f.key_pem'] });
    expect(pem()).toBeNull();
    await userEvent.click(button('add.useKey'));
    expect(within(dlg()).queryByLabelText(new RegExp(`^${strings['f.pass']}$`))).toBeNull();
    await userEvent.type(pem()!, '-----BEGIN KEY-----{Enter}AAAA{Enter}-----END KEY-----');
    expect((pem() as HTMLTextAreaElement).value).not.toContain('AAAA');
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toMatchObject({ host: 'files.example.dev', user: 'ada', key_pem: '-----BEGIN KEY-----\\nAAAA\\n-----END KEY-----' });
  });
  it('FTP goes with port 21 unless another one is typed', async () => {
    const { connects } = boot();
    await open('FTP server');
    await type(strings['f.host'], 'ftp.example.com');
    await type(strings['f.user'], 'me');
    await type(strings['f.pass'], SECRET);
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toEqual({ host: 'ftp.example.com', port: 21, user: 'me', pass: SECRET });
  });
  it('typed keys are wiped when the page is hidden away', async () => {
    boot();
    await open('Amazon S3');
    await s3();
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    await waitFor(() => expect(field(strings['f.secret_access_key'])).toHaveValue(''));
    expect(field(strings['f.access_key_id'])).toHaveValue('AKID');
  });
});

describe('storage with a token', () => {
  it('Google Drive: one command, where to get rclone, that the shared sign-in may stop; what it printed is sent once', async () => {
    const { connects } = boot();
    await open('Google Drive');
    expect(command()).toBe('rclone authorize "drive"');
    expect(within(dlg()).getByRole('link', { name: new RegExp(strings['add.getRclone']) })).toHaveAttribute('href', 'https://rclone.org/downloads/');
    expect(text(strings['add.google'])).toBeInTheDocument();
    await paste(strings['add.paste'], `Paste the following into your remote machine --->\n${TOKEN}\n<---End paste`);
    expect((field(strings['add.paste']) as HTMLTextAreaElement).value).not.toContain('sample-ACCESS');
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.path).toBe('/api/v1/backends/drive');
    expect(connects()[0]!.body).toEqual({ token: TOKEN });
    await waitFor(() => expect(kept()).not.toContain('sample-ACCESS'));
  });
  it('text that is no token is refused at the field, without repeating it', async () => {
    boot();
    await open('Dropbox');
    await paste(strings['add.paste'], 'sl.PASTED-WRONG');
    expect(text(strings['f.token.bad'])).toBeInTheDocument();
    expect(within(dlg()).queryByText(/PASTED-WRONG/, { ignore: 'textarea, script, style' })).toBeNull();
    expect(within(dlg()).queryByText(strings['add.google'])).toBeNull();
  });
  it('an own client ID changes the command, needs its secret, and is refused when a shell would act on it', async () => {
    const { connects } = boot();
    await open('Dropbox');
    await paste(strings['add.paste'], TOKEN);
    await more();
    await type(strings['f.client_id'], '$(id)');
    expect(text(strings['f.client_id.bad'])).toBeInTheDocument();
    expect(command()).toBe('rclone authorize "dropbox"');
    await userEvent.clear(field(strings['f.client_id']));
    await type(strings['f.client_id'], 'my-app-id');
    expect(command()).toBe('rclone authorize "dropbox" "my-app-id" "<your client secret>"');
    expect(text(strings['f.client_id.needs'])).toBeInTheDocument();
    await type(strings['f.client_secret'], SECRET);
    await connect();
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toEqual({ token: TOKEN, client_id: 'my-app-id', client_secret: SECRET });
  });
  it('a kind whose name has spaces gets the command with rclone\'s own name', async () => {
    boot();
    await open('Google Cloud Storage');
    expect(command()).toBe('rclone authorize "google cloud storage"');
  });
  it('OneDrive takes token, drive and kind of drive out of one paste, and says it opens as a plain folder', async () => {
    const { connects } = boot();
    await open('Microsoft OneDrive');
    // A line each: the first one asks questions, so the next must not come along with its copy.
    expect(commands()).toEqual(['rclone config', 'rclone config show onedrive', 'rclone config delete onedrive']);
    await paste(strings['add.paste.one'], `[od]\ntype = onedrive\ntoken = ${TOKEN}`);
    await next();
    expect(within(dlg()).queryByText(strings['add.name'])).toBeNull();
    await paste(strings['add.paste.one'], '\ndrive_id = b!drive\ndrive_type = personal');
    await next();
    expect(dlg()).toHaveTextContent(strings['token.box']);
    await userEvent.click(button('connect.go'));
    await waitFor(() => expect(connects()).toHaveLength(1));
    expect(connects()[0]!.body).toEqual({ token: TOKEN, drive_id: 'b!drive', drive_type: 'personal' });
  });
});

describe('step 3 and after', () => {
  it('connects and opens the folder in one go under the suggested name, then says where it is and how a terminal opens it', async () => {
    const { connects, opens } = boot();
    await open('Amazon S3');
    expect(within(dlg()).getByRole('heading', { name: 'Connect Amazon S3' })).toBeInTheDocument();
    await s3();
    await next();
    expect(within(dlg()).getByRole('heading', { name: 'Connect Amazon S3' })).toBeInTheDocument();
    expect(field(strings['mount.label'])).toHaveValue('Amazon S3');
    expect(text(strings['connect.nothingSent'])).toBeInTheDocument();
    expect(connects()).toHaveLength(0);
    await userEvent.click(button('connect.go'));
    expect(await screen.findByText(word('add.done', { name: 'Amazon S3' }))).toBeInTheDocument();
    expect(text(strings['add.sudo'])).toBeInTheDocument();
    expect(connects().map((r) => r.body)).toEqual([{ provider: 'AWS', access_key_id: 'AKID', secret_access_key: SECRET }]);
    expect(opens().map((r) => (r.body as { label: string }).label)).toEqual(['Amazon S3']);
    await waitFor(() => expect(kept()).not.toContain(SECRET));
    // The cross in the corner has the same name; the foot's button is the last one.
    await userEvent.click(within(dlg()).getAllByRole('button', { name: strings['add.close'] }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open('Amazon S3');
    expect(field(strings['f.secret_access_key'])).toHaveValue('');
  });
  it('a name another folder has is refused', async () => {
    const B1 = 'a'.repeat(16);
    const { connects } = boot({ seed: {
      backends: [{ id: B1, backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:00:00Z', mount_paths: [] }],
      mounts: [{ id: `mount_${'b'.repeat(32)}`, backend_id: B1, mount_path: '/mnt/hoody/box', label: 'Backups', status: 'active' }],
    } });
    await screen.findByText('Backups at /mnt/hoody/box');
    await open('Amazon S3');
    await s3();
    await next();
    await userEvent.clear(field(strings['mount.label']));
    await type(strings['mount.label'], 'Backups');
    expect(text(strings['add.name.taken'])).toBeInTheDocument();
    // Off with its reason: it can still be reached with the keyboard, and a press sends nothing.
    expect(button('connect.go')).toHaveAttribute('aria-disabled', 'true');
    expect(button('connect.go')).toHaveAccessibleDescription(strings['add.check']);
    await userEvent.click(button('connect.go'));
    expect(connects()).toHaveLength(0);
  });
  it('refused: the sentence stands above the fields, everything typed stays, and Connect tries again at once under the same folder name', async () => {
    const o: StorageOpts = { refuse: true };
    const { connects, opens } = boot(o);
    await open('Amazon S3');
    await s3();
    await next();
    await userEvent.clear(field(strings['mount.label']));
    await type(strings['mount.label'], 'Team files');
    await userEvent.click(button('connect.go'));
    const why = await screen.findByText(strings['connect.failed']);
    expect(why.compareDocumentPosition(field(strings['f.access_key_id'])) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(field(strings['f.access_key_id'])).toHaveValue('AKID');
    expect(field(strings['f.secret_access_key'])).toHaveValue(SECRET);
    expect(within(dlg()).queryByRole('button', { name: strings['add.next'] })).toBeNull();
    o.refuse = false;
    await userEvent.click(button('connect.go'));
    expect(await screen.findByText(word('add.done', { name: 'Amazon S3' }))).toBeInTheDocument();
    expect(connects()).toHaveLength(2);
    expect(opens().map((r) => (r.body as { label: string }).label)).toEqual(['Team files']);
  });
  it('keys that are wiped in the last step lead back to their fields', async () => {
    boot();
    await open('Amazon S3');
    await s3();
    await next();
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(await within(dlg()).findByLabelText(new RegExp(`^${strings['f.secret_access_key']}`))).toHaveValue('');
    expect(button('add.next')).toHaveAttribute('aria-disabled', 'true');
  });
  it('also where the service could do without the password: nothing goes out without the one that was typed', async () => {
    const { connects } = boot();
    await open(strings['prov.ftp']);
    await type(strings['f.host'], 'files.example.com');
    await type(strings['f.user'], 'ada');
    await type(strings['f.pass'], SECRET);
    await next();
    expect(button('connect.go')).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    expect(await within(dlg()).findByLabelText(new RegExp(`^${strings['f.pass']}`))).toHaveValue('');
    expect(within(dlg()).queryByRole('button', { name: strings['connect.go'] })).toBeNull();
    // Next stays on, so the empty field is named; the line goes as something is typed there again.
    expect(within(dlg()).getByText(strings['add.cleared'])).toBeInTheDocument();
    await type(strings['f.pass'], SECRET);
    expect(within(dlg()).queryByText(strings['add.cleared'])).toBeNull();
    expect(connects()).toHaveLength(0);
  });
  it('refused, then the typed password is wiped: it is not sent again without it by one press', async () => {
    const { connects } = boot({ refuse: true });
    await open(strings['prov.ftp']);
    await type(strings['f.host'], 'files.example.com');
    await type(strings['f.pass'], SECRET);
    await connect();
    await screen.findByText(strings['connect.failed']);
    expect(button('connect.go')).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('pagehide')); });
    await userEvent.click(await within(dlg()).findByRole('button', { name: strings['add.next'] }));
    expect(field(strings['mount.label'])).toBeInTheDocument();
    expect(connects()).toHaveLength(1);
  });
  it('refused, and the name was taken meanwhile: the way leads to the name again, and nothing is sent under the old one', async () => {
    const B1 = 'a'.repeat(16);
    let taken = false;
    const { connects } = boot({ refuse: true, seed: { backends: [{ id: B1, backend_type: 'sftp', server: 'sftp:generic', user: 'deploy', connected: true, created_at: '2026-10-24T06:00:00Z', mount_paths: [] }], mounts: [] },
      meanwhile: (st) => { if (taken && !st.mounts.length) st.mounts.push({ id: `mount_${'b'.repeat(32)}`, backend_id: B1, mount_path: '/mnt/hoody/box', label: 'Team files', status: 'active' } as never); } });
    await open('Amazon S3');
    await s3();
    await next();
    await userEvent.clear(field(strings['mount.label']));
    await type(strings['mount.label'], 'Team files');
    await userEvent.click(button('connect.go'));
    await screen.findByText(strings['connect.failed']);
    taken = true;
    await act(async () => { await queryClient.invalidateQueries(); });
    await userEvent.click(await within(dlg()).findByRole('button', { name: strings['add.next'] }));
    expect(await screen.findByText(strings['add.name.taken'])).toBeInTheDocument();
    expect(connects()).toHaveLength(1);
  });
  it('while the window is open the page behind says nothing about it', async () => {
    boot({ refuse: true });
    await open('Amazon S3');
    await s3();
    await connect();
    await screen.findByText(strings['connect.failed']);
    expect(screen.getAllByText(strings['connect.failed'])).toHaveLength(1);
  });
  it('connected without its folder: only the folder is opened again, never connected twice', async () => {
    const o: StorageOpts = { mountRefused: true };
    const { connects, opens } = boot(o);
    await open('Amazon S3');
    await s3();
    await connect();
    expect(await screen.findByText(strings['add.half'])).toBeInTheDocument();
    o.mountRefused = false;
    await userEvent.click(button('add.openFolder'));
    expect(await screen.findByText(word('add.done', { name: 'Amazon S3' }))).toBeInTheDocument();
    expect(connects()).toHaveLength(1);
    expect(opens()).toHaveLength(2);
  });
  it('no answer: the window says what may have happened, once, under the name that was chosen; nothing is sent again', async () => {
    const { connects } = boot({ pending: true });
    await open('Amazon S3');
    await s3();
    await connect();
    expect(await screen.findAllByText(word('held.connect', { name: 'Amazon S3' }))).toHaveLength(1);
    expect(screen.queryByText(/didn.t go through|failed/i)).toBeNull();
    await waitFor(() => expect(kept()).not.toContain(SECRET));
    expect(connects()).toHaveLength(1);
  });
  it('typed details are asked about before they are thrown away', async () => {
    boot();
    await open('Amazon S3');
    await s3();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await screen.findByRole('button', { name: /discard/i }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await open('Amazon S3');
    expect(field(strings['f.access_key_id'])).toHaveValue('');
  });
});
