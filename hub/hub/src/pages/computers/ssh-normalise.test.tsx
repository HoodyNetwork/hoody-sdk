// a public key pasted with a full-width space (U+3000, a CJK input method), a non-breaking space, a tab or a
// line end around it is taken, and what is sent (and shown) is the key with one ASCII space between its parts, the
// form the API stores. Every other character is left for the check and the API to refuse: a zero-width space or a BOM
// is never dropped, a full-width letter is never folded, a second line is still refused. The characters are built
// with String.fromCharCode so no invisible character stands in this file.
import { within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply } from '@core';
import { interpolate } from '@kit';
import { DEFAULT_FORM, check } from './create-logic';
import { routes } from './routes';
import { sshKeySends } from './fixtures';
import { checkSshKey, secretLike } from './ssh-logic';
import page from './page';
import strings from './strings.en.json';

const ch = (code: number): string => String.fromCharCode(code);
const IDEO = ch(0x3000);
const NBSP = ch(0x00a0);
// A real ed25519 public key line (the classifier reads its body as the wire blob).
const ED = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIeWgk0NqcsBos3j2bM4U3Xpses/AuBLHQuHNq5lveFW me@laptop';
const [TYPE = '', BODY = ''] = ED.split(' ');
/** The support ticket's paste: full-width spaces between the parts and a CRLF after it. */
const pasted = (key: string): string => `${key.split(' ').join(IDEO)}\r\n`;

describe('checkSshKey takes the pasted spaces and sends the key one-spaced', () => {
  it('U+3000, NBSP, a tab, runs of them and line ends around the key', () => {
    const ok: string[] = [
      pasted(ED),
      `${IDEO}${IDEO}${TYPE}${IDEO}${IDEO}${BODY}${IDEO}me@laptop${IDEO}`,
      `${TYPE}${NBSP}${BODY}${NBSP}me@laptop`,
      `${TYPE}\t${BODY}\tme@laptop\r\n`,
      `${TYPE}  ${BODY}   me@laptop`,
      `\r\n${ED}${ch(0x2028)}`,
      `${ch(0xfeff)}${ED}`, // a BOM before the key (a .pub file Windows Notepad saved): dropped, as the API does
      `${ED}\r\n${ch(0xfeff)}`,
    ];
    for (const text of ok) expect(checkSshKey(text), JSON.stringify(text)).toEqual({ ok: true, key: ED });
    // Inside the comment a Unicode space becomes one ASCII space, and a run of them one (the API's canonical form).
    expect(checkSshKey(`${TYPE} ${BODY} work${IDEO}laptop`)).toEqual({ ok: true, key: `${TYPE} ${BODY} work laptop` });
    expect(checkSshKey(`${TYPE} ${BODY} work${IDEO}${IDEO}laptop`)).toEqual({ ok: true, key: `${TYPE} ${BODY} work laptop` });
    expect(checkSshKey(`${TYPE} ${BODY} a  b`)).toEqual({ ok: true, key: `${TYPE} ${BODY} a b` });
  });

  it('every other character stays for the check: refused, never dropped or folded', () => {
    const fullWidthA = ch(0xff21);
    const i = BODY.indexOf('A', 8);
    for (const text of [
      `${TYPE}${ch(0x200b)}${BODY} me@laptop`, // zero-width space as the separator
      `${TYPE}${ch(0xfeff)}${BODY}`, // a BOM as the separator
      `${ED}${ch(0xfeff)}x`, // a BOM inside the comment
      `${TYPE} ${BODY} me${ch(0)}@laptop`, // NUL in the comment
      `${TYPE} ${BODY} me${ch(0x1b)}@laptop`, // ESC in the comment
      `${TYPE} ${BODY} me${ch(0x202e)}@laptop`, // a direction override in the comment
      `${TYPE} ${BODY} caf${ch(0xe9)}`, // a letter outside ASCII in the comment
      `${ED}${ch(0x0b)}`, // VT at the end
      `${TYPE} ${BODY.slice(0, i)}${fullWidthA}${BODY.slice(i + 1)} me@laptop`, // a full-width letter in the body
      `${ED}\r\n${ED}`, // two lines
      `${TYPE}${ch(0x2028)}${BODY}`, // a line break between the parts
    ])
      expect(checkSshKey(text).ok, JSON.stringify(text)).toBe(false);
  });

  it('a private key body joined with full-width spaces is still a private key', () => {
    const line = 'FAKEnotAkeyLINE1'.padEnd(70, 'x');
    expect(checkSshKey(`${ED}${IDEO}${line}`)).toEqual({ ok: false, why: 'private' });
    expect(checkSshKey(`${ED}${IDEO}PRIVATE${NBSP}KEY`)).toEqual({ ok: false, why: 'private' });
  });

  it('the box keeps a key pasted with U+3000 as it keeps the same key with ASCII spaces, and still drops a private key', () => {
    const LONG = 'averyveryverylongusernamewithoutanydotsatall1234@example.com'; // a 48-character run, under the 64 of a key body
    for (const strict of [false, true]) {
      expect(secretLike(`${ED} ${LONG}`, strict)).toBe(false);
      expect(secretLike(`${TYPE}${IDEO}${BODY}${IDEO}${LONG}\r\n`, strict)).toBe(false);
      expect(secretLike(`${TYPE}${NBSP}${BODY}\t${LONG}`, strict)).toBe(false);
    }
    const line = 'FAKEnotAkeyLINE1'.padEnd(70, 'x');
    for (const text of [`${ED}${IDEO}${line}`, `${ED}\n${line}`, `-----BEGIN OPENSSH PRIVATE${NBSP}KEY-----`, `${IDEO}${line}`]) expect(secretLike(text, false), JSON.stringify(text)).toBe(true);
  });

  it('Get a computer sends the one-spaced key, and refuses a comment on two lines or with a character the API refuses', () => {
    const form = (ssh: string) => check({ ...DEFAULT_FORM, name: 'atlas-two', server: 's1', ssh }, [{ id: 's1', free: false, kind: 'metal' } as never]);
    const r = form(pasted(ED));
    expect(r.ok).toBe(true);
    expect(r.ok && r.body.ssh_public_key).toBe(ED);
    for (const ssh of [`${TYPE}${IDEO}${BODY}${IDEO}first\r\nsecond`, `${ED}${ch(0x202e)}`, `${ED}${ch(0)}`]) {
      const x = form(ssh);
      expect(x.ok, JSON.stringify(ssh)).toBe(false);
      expect(!x.ok && x.errors.ssh).toBe('ssh_notkey');
    }
  });

  it('Get a computer: "no key" is only spaces and line breaks; a BOM, VT or FF alone, or blank text over the size, is refused', () => {
    const form = (ssh: string) => check({ ...DEFAULT_FORM, name: 'atlas-two', server: 's1', ssh }, [{ id: 's1', free: false, kind: 'metal' } as never]);
    for (const ssh of ['', `${IDEO} \r\n`]) {
      const x = form(ssh);
      expect(x.ok, JSON.stringify(ssh)).toBe(true);
      expect(x.ok && 'ssh_public_key' in x.body).toBe(false);
    }
    for (const ssh of [ch(0xfeff), ch(0x0b), ch(0x0c), `${ch(0xfeff)} `, ' '.repeat(16385)]) {
      const x = form(ssh);
      expect(x.ok, JSON.stringify(ssh.slice(0, 4))).toBe(false);
      expect(!x.ok && x.errors.ssh).toBe('ssh_notkey');
    }
  });
});

describe('Get a computer, the SSH key field', () => {
  async function openMore() {
    await renderPage(page, { path: '/computers' });
    await userEvent.click(await screen.findByRole('button', { name: strings['action.get'] }, { timeout: 8000 }));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) }));
    const field = () => within(d).getByRole('textbox', { name: strings['create.ssh'] }) as HTMLTextAreaElement;
    return { d, field };
  }

  it('a key pasted with U+3000 and a CRLF is taken as pasted, and shown one-spaced once the form sends it', async () => {
    const { d, field } = await openMore();
    expect(field().tagName).toBe('TEXTAREA');
    await userEvent.click(field());
    await userEvent.paste(pasted(ED));
    expect(field().value).toBe(pasted(ED));
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    await waitFor(() => expect(field()).toHaveValue(ED));
  }, 40000);

  it('a comment pasted on two lines keeps its line end in the field and the form refuses it', async () => {
    const { d, field } = await openMore();
    await userEvent.click(field());
    await userEvent.paste(`${TYPE}${IDEO}${BODY}${IDEO}first\r\nsecond`);
    expect(field().value).toMatch(/first\r?\nsecond$/);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    expect(await within(d).findByText(strings['create.error.ssh_notkey'])).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: strings['create.title'] })).toBe(d);
  }, 40000);

  it.each([
    ['a direction override in the comment', `${ED}${ch(0x202e)}x`],
    ['a BOM inside', `${TYPE} ${BODY} me${ch(0xfeff)}@laptop`],
    ['a NUL in the comment', `${TYPE} ${BODY} me${ch(0)}@laptop`],
    ['a BOM alone', ch(0xfeff)],
  ])('%s stays in the field as pasted and the form refuses it: nothing is sent', async (_what, text) => {
    const { d, field } = await openMore();
    await userEvent.click(field());
    await userEvent.paste(text);
    expect(field().value).toBe(text);
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    expect(await within(d).findByText(strings['create.error.ssh_notkey'])).toBeInTheDocument();
    expect(field().value).toBe(text);
    expect(screen.getByRole('dialog', { name: strings['create.title'] })).toBe(d);
  }, 40000);

  it('a text over the size is refused as it comes in, and the form sends nothing until the field changes', async () => {
    const { d, field } = await openMore();
    await userEvent.click(field());
    await userEvent.paste(`${ED}${' '.repeat(20000)}`);
    expect(await within(d).findByText(strings['create.error.ssh_notkey'])).toBeInTheDocument();
    expect(field()).toHaveValue('');
    await userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    expect(within(d).getByText(strings['create.error.ssh_notkey'])).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: strings['create.title'] })).toBe(d);
  }, 40000);
});

describe('a key text Get a computer emptied holds the form until the field is edited', () => {
  // Every create request that reaches the fixture API (answered with a refusal: only the count matters here).
  const creates: unknown[] = [];
  async function openMore() {
    creates.length = 0;
    await renderPage(page, { path: '/computers', rules: [reply(routes.create, (r) => (creates.push(r.body), answers.refused(500, 'INTERNAL')))] });
    await userEvent.click(await screen.findByRole('button', { name: strings['action.get'] }, { timeout: 8000 }));
    const d = await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 });
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`^${strings['create.more']}`) }));
    const field = () => within(d).getByRole('textbox', { name: strings['create.ssh'] }) as HTMLTextAreaElement;
    const go = () => userEvent.click(within(d).getByRole('button', { name: strings['create.go'] }));
    return { d, field, go };
  }
  /** Edited again with a key: the hold goes, and Get computer sends (the fixture rule above counts it). */
  async function thenAKeySends(field: () => HTMLTextAreaElement, go: () => Promise<void>) {
    await userEvent.click(field());
    await userEvent.paste(ED);
    await go();
    await waitFor(() => expect(creates).toHaveLength(1));
    expect((creates[0] as { ssh_public_key?: string }).ssh_public_key).toBe(ED);
  }

  it('a refused key text is cleared immediately and repeated presses send nothing', async () => {
    const { d, field, go } = await openMore();
    await userEvent.click(field());
    await userEvent.paste(`${ED}\nno-port-forwarding ${ED}`);
    expect(field()).toHaveValue('');
    expect(within(d).getByRole('button', { name: strings['create.go'] })).toHaveAccessibleDescription(strings['create.checkSsh']);
    expect(await within(d).findByText(strings['create.error.ssh_private'])).toBeInTheDocument();
    await waitFor(() => expect(field()).toHaveValue(''));
    await go();
    await go();
    expect(within(d).getByText(strings['create.error.ssh_private'])).toBeInTheDocument();
    expect(creates).toHaveLength(0);
    await thenAKeySends(field, go);
  }, 40000);

  it('the page-hide wipe empties a key text that is no key: Get computer then sends nothing', async () => {
    const { d, field, go } = await openMore();
    await userEvent.click(field());
    await userEvent.paste('hello');
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    await waitFor(() => expect(field()).toHaveValue(''));
    await go();
    await go();
    expect(await within(d).findByText(strings['create.error.ssh_notkey'])).toBeInTheDocument();
    expect(creates).toHaveLength(0);
    await thenAKeySends(field, go);
  }, 40000);

  it('the page-hide wipe keeps a blank key text (spaces only) and never holds the form: Get computer sends with no key', async () => {
    const { d, field, go } = await openMore();
    await userEvent.click(field());
    await userEvent.paste(' ');
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    expect(field()).toHaveValue(' ');
    await go();
    await waitFor(() => expect(creates).toHaveLength(1));
    expect(within(d).queryByText(strings['create.error.ssh_notkey'])).toBeNull();
    expect(String((creates[0] as { ssh_public_key?: string | null }).ssh_public_key ?? '').trim()).toBe('');
  }, 40000);
});

describe('the SSH key drawer sends and shows the one-spaced key', () => {
  beforeEach(() => {
    sshKeySends.length = 0;
  });

  async function openDrawer() {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=connect' });
    await userEvent.click(await screen.findByRole('button', { name: /^(Replace key|Add a key)$/ }, { timeout: 8000 }));
    const d = await screen.findByRole('dialog', { name: interpolate(strings['sshd.title'], { name: 'atlas' }) });
    const box = within(d).getByRole('textbox', { name: strings['sshd.field'] }) as HTMLTextAreaElement;
    await userEvent.click(box);
    const save = () => userEvent.click(within(d).getByRole('button', { name: /^(Replace key|Save key)$/ }));
    return { d, box, save };
  }

  it('a key pasted with U+3000 and a CRLF is sent as the key itself, and shown so', async () => {
    const { box, save } = await openDrawer();
    await userEvent.paste(pasted(ED));
    await save();
    await waitFor(() => expect(sshKeySends).toHaveLength(1));
    expect(sshKeySends[0]?.body).toEqual({ ssh_public_key: ED });
    expect(box.value === ED || !box.isConnected).toBe(true);
  });

  it.each([
    ['a direction override in the comment', `${ED}${ch(0x202e)}x`],
    ['a BOM inside the comment', `${TYPE} ${BODY} me${ch(0xfeff)}@laptop`],
  ])('%s is refused on Save: nothing is sent', async (_what, text) => {
    const { d, save } = await openDrawer();
    await userEvent.paste(text);
    await save();
    expect(await within(d).findByText(strings['ssh.error.notkey'])).toBeInTheDocument();
    expect(sshKeySends).toHaveLength(0);
  });

  it('a body with one "=" more than its key encodes (the API refuses that spelling) is refused on Save: nothing is sent', async () => {
    const { d, save } = await openDrawer();
    await userEvent.paste(`${TYPE} ${BODY}= me@laptop`);
    await save();
    expect(await within(d).findByText(strings['ssh.error.notkey'])).toBeInTheDocument();
    expect(sshKeySends).toHaveLength(0);
  });

  it.each([
    ['a text over the size', `${ED}${' '.repeat(20000)}`, 'ssh.error.notkey'],
    ['a comment "PRIVATE  KEY" (two spaces: sent as PRIVATE KEY)', `${TYPE} ${BODY} PRIVATE  KEY`, 'ssh.error.private'],
    ['"ssh-ed25519 " and 68 "A" (a key body that is no key)', `ssh-ed25519 ${'A'.repeat(68)}`, 'ssh.error.private'],
  ])('%s is refused as it comes in and the box keeps none of it; Save sends nothing', async (_what, text, words) => {
    const { d, save } = await openDrawer();
    await userEvent.paste(text);
    expect(await within(d).findByText(strings[words as 'ssh.error.notkey'])).toBeInTheDocument();
    expect(within(d).getByRole('textbox', { name: strings['sshd.field'] })).toHaveValue('');
    await save();
    expect(sshKeySends).toHaveLength(0);
  });
});
