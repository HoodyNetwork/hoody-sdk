// Vitest: the security rules for the Email page's own screens.
//   - Reply all shows every address it sends to (Reply-To, the sender, To and Cc without the mailbox's own names, each once),
//     and the reply's From is the one the server will use, chosen before sending.
//   - One cleaned file name decides the warning and the saved file, the .eml included.
//   - "Verified Hoody sender" shows only when the API itself confirms it.
//   - Private key material is refused in the page before anything leaves; nothing claims stored mail is encrypted.
//   - A second-factor code is asked for when mail is pointed at a shared mailbox or a domain changes realms.
//   (Removing an export needs the manage permission: exports-readonly.test.tsx.)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { api, fixtureWorld, FIXTURE_OTP_CODE, newKey } from '@core';
import { setOtpPrompt } from '@core/api';
import { MB_MAIN, MB_SHARED, PD_MAIN, served, world } from './fixtures';
import {
  armorPublicKey, attachmentMark, dataOf, isPrivateKeyBlock, keyFileKind, parseDomain, parseMessageDetail, parsePaged, parseAddress, pgpPasteState, PGP_ARMORED_MAX, replyRecipients, savedFileName,
} from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const USER = fixtureWorld.account.username;
const PRIMARY = `${USER}@${PD_MAIN.name}`;
const SUBDOMAIN = `${USER}.${PD_MAIN.name}`;
const OLD_SENTENCE = 'The address it was sent to';

afterEach(() => {
  cleanup();
  setOtpPrompt(null);
});

/** What a drawer shows: its words and the values of its fields. */
const shown = (root: HTMLElement): string =>
  `${root.textContent ?? ''}\n${[...root.querySelectorAll('input,textarea')].map((e) => (e as HTMLInputElement).value).join('\n')}`;
// The reply's audience is one chip per address (a list under the field's name).
const valueOf = (name: string): string => within(screen.getByRole('list', { name })).getAllByRole('listitem').map((li) => li.querySelector('[data-literal]')?.textContent ?? '').join(', ');

describe('Reply all shows the whole audience', () => {
  const own = new Set([PRIMARY, `shop@${SUBDOMAIN}`]);
  const detail = (o: { from: string; replyTo?: string | null; to?: string[]; cc?: string[] }) => ({ from: o.from, replyTo: o.replyTo ?? null, to: o.to ?? [], cc: o.cc ?? [] });
  it('Reply-To other than the sender: both are shown, the sender once, the mailbox never, tagged forms included', () => {
    const r = replyRecipients(detail({ from: 'x@evil.example', replyTo: 'ceo@corp.example', to: [PRIMARY, 'x@evil.example'], cc: [`${USER}+promo@${PD_MAIN.name}`, 'a@example.test', 'A@example.test'] }), { all: true, replyOnly: false, own });
    expect(r).toEqual({ to: ['ceo@corp.example', 'x@evil.example'], cc: ['a@example.test'] });
  });
  it('the sender in Cc is not dropped when a Reply-To comes first; no Reply-To: the sender alone leads', () => {
    expect(replyRecipients(detail({ from: 's@example.test', replyTo: 'r@example.test', to: [PRIMARY], cc: ['s@example.test'] }), { all: true, replyOnly: false, own })).toEqual({ to: ['r@example.test'], cc: ['s@example.test'] });
    expect(replyRecipients(detail({ from: 's@example.test', to: [PRIMARY, 's@example.test'], cc: ['t@example.test'] }), { all: true, replyOnly: false, own })).toEqual({ to: ['s@example.test'], cc: ['t@example.test'] });
  });
  it('a plain reply goes to the Reply-To (or the sender) only; reply-only sending goes to the sender only', () => {
    expect(replyRecipients(detail({ from: 's@example.test', replyTo: 'r@example.test', to: [PRIMARY, 'o@example.test'] }), { all: false, replyOnly: false, own })).toEqual({ to: ['r@example.test'], cc: [] });
    expect(replyRecipients(detail({ from: 's@example.test', replyTo: 'r@example.test', to: [PRIMARY, 'o@example.test'] }), { all: true, replyOnly: true, own })).toEqual({ to: ['s@example.test'], cc: [] });
    expect(replyRecipients(detail({ from: 's@example.test', replyTo: '', to: [] }), { all: false, replyOnly: false, own })).toEqual({ to: ['s@example.test'], cc: [] });
  });
  it('in the page: a crafted message shows the Reply-To and the sender in To and the rest in Cc', async () => {
    await renderPage(page, { rules: world({ craftedReply: true }), path: `/mail?reply=${MB_MAIN}/m0001/all` });
    await screen.findByRole('dialog', { name: strings['compose.replyAllTitle'] }, WAIT);
    await waitFor(() => expect(valueOf(strings['compose.to'])).toBe('ceo@corp.example, x@evil.example'), WAIT);
    expect(valueOf(strings['compose.cc'])).toBe('dup@example.test, cc2@example.test');
  });
  it('in the page: a plain reply to the same message shows the Reply-To alone', async () => {
    await renderPage(page, { rules: world({ craftedReply: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(valueOf(strings['compose.to'])).toBe('ceo@corp.example'), WAIT);
    expect(screen.queryByRole('list', { name: strings['compose.cc'] })).toBeNull();
  });
});

describe('the reply says the From it will use', () => {
  it('mail that came to a catch-all name: that name is the From, never the old fixed sentence', async () => {
    await renderPage(page, { rules: world({ catchAllReply: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(`shop-x@${SUBDOMAIN}`), WAIT);
    expect(shown(d)).not.toContain(OLD_SENTENCE);
  });
  it('the owner can pick another of the mailbox\'s addresses, and its id is sent; unpicked, none is sent', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ catchAllReply: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(`shop-x@${SUBDOMAIN}`), WAIT);
    const ads = parsePaged(dataOf(await api(routes.addresses, { query: { mailbox_id: MB_MAIN } })), parseAddress)!.items;
    const shop = ads.find((a) => a.address === `shop@${SUBDOMAIN}`)!;
    await user.click(within(d).getByRole('button', { name: new RegExp(strings['compose.from']) }));
    await user.click(await screen.findByRole('option', { name: new RegExp(`^shop@`) }, WAIT));
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(send);
    await waitFor(() => expect((served.reply as { from_address_id?: string } | null)?.from_address_id).toBe(shop.id), WAIT);
    expect(served.reply).not.toHaveProperty('expect_from');
  });
  const pressSend = async (user: ReturnType<typeof userEvent.setup>, d: HTMLElement) => {
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(send);
  };
  it('mail that came to a stored address: unpicked, the reply names the From it showed (expect_from) and sends no From id', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ arrivalReply: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(`shop@${SUBDOMAIN}`), WAIT);
    await pressSend(user, d);
    await waitFor(() => expect(served.reply).toMatchObject({ expect_from: `shop@${SUBDOMAIN}` }), WAIT);
    expect(served.reply).not.toHaveProperty('from_address_id');
  });
  it('mail that came to a catch-all name (no stored address): the reply names that name, and sends no From id', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ catchAllReply: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(`shop-x@${SUBDOMAIN}`), WAIT);
    await pressSend(user, d);
    await waitFor(() => expect(served.reply).toMatchObject({ expect_from: `shop-x@${SUBDOMAIN}` }), WAIT);
    expect(served.reply).not.toHaveProperty('from_address_id');
  });
  it('the catch-all is switched off while the reply is open: the send is refused, the From line shows the new address, and the next send names it', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ catchAllReply: true, catchAllOffAtSend: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(`shop-x@${SUBDOMAIN}`), WAIT);
    await pressSend(user, d);
    // Said once, under From, with the address it changed from: the footer no longer repeats it.
    await waitFor(() => expect(within(d).getByText(strings['compose.fromChangedFrom'].replace('{{old}}', `shop-x@${SUBDOMAIN}`))).toBeTruthy(), WAIT);
    expect(served.reply).toBeNull();
    await waitFor(() => expect(shown(d)).toContain(PRIMARY), WAIT);
    await user.click(within(d).getByRole('button', { name: strings['compose.send'] }));
    await waitFor(() => expect(served.reply).toMatchObject({ expect_from: PRIMARY }), WAIT);
  });
  it('an older API (no reply_from): the mailbox\'s main address is shown, said to be the main address, and is what is sent', async () => {
    const user = userEvent.setup();
    served.reply = null;
    await renderPage(page, { rules: world({ oldApi: true }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(shown(d)).toContain(PRIMARY), WAIT);
    expect(shown(d)).toContain(strings['compose.fromWhy.primary']);
    expect(shown(d)).not.toContain(OLD_SENTENCE);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(send);
    const ads = parsePaged(dataOf(await api(routes.addresses, { query: { mailbox_id: MB_MAIN } })), parseAddress)!.items;
    await waitFor(() => expect((served.reply as { from_address_id?: string } | null)?.from_address_id).toBe(ads.find((a) => a.kind === 'primary')!.id), WAIT);
  });
  it('the fixed sentence is gone from the page\'s words', () => {
    expect(Object.values(strings as Record<string, string>)).not.toContain(OLD_SENTENCE);
  });
});

describe('one cleaned name decides the warning and the saved file', () => {
  it('a name with characters the saved name drops is rated as it will be saved', () => {
    expect(attachmentMark('invoice.exe​', 'none')).toEqual({ name: 'invoice.exe', risk: 'warning' });
    expect(attachmentMark('invoice.pdf​​.exe​', 'none')).toEqual({ name: 'invoice.pdf.exe', risk: 'warning' });
    expect(attachmentMark('notes.txt', 'none')).toEqual({ name: 'notes.txt', risk: null });
    // The store's own rating is never lowered.
    expect(attachmentMark('report.pdf', 'high').risk).toBe('warning');
    expect(attachmentMark('report.pdf', 'low').risk).toBe('caution');
  });
  it('a long name is cut in its stem so the last extension survives, and the rating reads that extension', () => {
    const long = `${'a'.repeat(116)}.exe.txt`;
    const m = attachmentMark(long, 'none');
    expect(m.name.endsWith('.txt')).toBe(true);
    expect(m.name.length).toBeLessThanOrEqual(120);
    expect(m.risk).toBeNull();
    expect(savedFileName(long)).toBe(m.name);
    // An extension that is itself risky stays, and is rated.
    expect(attachmentMark(`${'a'.repeat(130)}.exe`, 'none').risk).toBe('warning');
  });
  it('the raw message is saved under a name that always ends .eml, whatever the subject holds', () => {
    const n = savedFileName(`${'s'.repeat(116)}.cmd and more words`, 'message', '.eml');
    expect(n.endsWith('.eml')).toBe(true);
    expect(n.length).toBeLessThanOrEqual(120);
    expect(savedFileName('', 'message', '.eml')).toBe('message.eml');
    expect(savedFileName('Re: Lunch? ‮', 'message', '.eml')).toBe('Re Lunch.eml');
  });
  it('letters and digits of any script are kept, as the Hub\'s own file saving keeps them', () => {
    expect(savedFileName('報告書.pdf')).toBe('報告書.pdf');
    expect(savedFileName('Résumé août.pdf')).toBe('Résumé août.pdf');
    expect(attachmentMark('報告書.exe', 'none')).toEqual({ name: '報告書.exe', risk: 'warning' });
    expect(attachmentMark('報告書\u202Efdp.exe', 'none')).toEqual({ name: '報告書fdp.exe', risk: 'warning' });
    expect(savedFileName('字'.repeat(300)).length).toBe(120);
    expect(savedFileName('日本語の件名', 'message', '.eml')).toBe('日本語の件名.eml');
  });
  it('the page\'s saved name is the Hub\'s own: the two rules give the same name for the same input', async () => {
    const { safeName } = await import('@core/kit-io');
    for (const n of ['報告書.pdf', 'Résumé août.pdf', '???.pdf', '.pdf', 'a/b\\c:d.txt', '../../x.exe', 'tøst 😀.png', '字'.repeat(130), 'ok name-1_2.txt', ' . ', '​​'])
      expect(savedFileName(n)).toBe(safeName(n));
  });
  it('a last extension with a letter outside ASCII warns; an honest non-Latin name with an ASCII extension does not', () => {
    expect(attachmentMark('invoice.jſ', 'none')).toEqual({ name: 'invoice.jſ', risk: 'warning' });
    expect(attachmentMark('photo.pıf', 'none')).toEqual({ name: 'photo.pıf', risk: 'warning' });
    expect(attachmentMark('報告書.pdf', 'none')).toEqual({ name: '報告書.pdf', risk: 'caution' });
    expect(attachmentMark('報告書.txt', 'none')).toEqual({ name: '報告書.txt', risk: null });
    expect(attachmentMark('Résumé août.docx', 'none').risk).toBeNull();
    expect(attachmentMark('報告書', 'none').risk).toBeNull(); // no extension at all
    expect(attachmentMark('a.exe.jſ', 'none').risk).toBe('warning'); // only the LAST extension counts, and it is odd
  });
  it('a name with nothing but removed characters before its extension keeps the extension', () => {
    expect(savedFileName('???.pdf')).toBe('download.pdf');
    expect(savedFileName('😀.png', 'file')).toBe('file.png');
    expect(savedFileName('.pdf')).toBe('download.pdf');
  });
  it('a name already clean is saved as it is', () => {
    expect(savedFileName('invoice-october.pdf')).toBe('invoice-october.pdf');
    expect(savedFileName('​​')).toBe('download');
  });
});

describe('"Verified Hoody sender" rests on the API\'s own confirmation', () => {
  const base = {
    mailbox_id: MB_MAIN, message_id: 'm1', thread_id: 't1', folder: 'inbox', from: 'team@hoody.email', from_name: 'Hoody', to_address_id: null, tag: null, subject: 'Hi', snippet: 'Hi', received_at: 100, size: 10,
    unread: false, flagged: false, has_attachments: false, verified_hoody_sender: true, send_id: null, trashed_at: null,
    to: [PRIMARY], cc: [], reply_to: null, text: 'hi', has_html: false, remote_resources: 0, attachments: [], verdicts: { spf: 'pass', dkim: 'pass', dmarc: 'pass', spam: 'clean', ai: 'not_run', hook: 'none' }, verdict_reasons: [], encrypted: false,
  };
  it('the store\'s word alone is not enough; the API\'s confirmation is', () => {
    expect(parseMessageDetail(base)?.verifiedByApi).toBe(false);
    expect(parseMessageDetail({ ...base, verified_hoody_sender_confirmed: false })?.verifiedByApi).toBe(false);
    expect(parseMessageDetail({ ...base, verified_hoody_sender_confirmed: true })?.verifiedByApi).toBe(true);
    expect(parseMessageDetail({ ...base, verified_hoody_sender: false, verified_hoody_sender_confirmed: true })?.verifiedByApi).toBe(false);
    expect(parseMessageDetail({ ...base, verified_hoody_sender_confirmed: 'yes' })).toBeNull();
  });
  it('in the reader: shown when confirmed, hidden when the API does not say', async () => {
    await renderPage(page, { path: `/mail?group=0&sel=${MB_MAIN}/m0002` });
    expect(await screen.findByText(strings['verdict.hoody'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
    await renderPage(page, { rules: world({ oldApi: true }), path: `/mail?group=0&sel=${MB_MAIN}/m0002` });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    expect(screen.queryByText(strings['verdict.hoody'])).toBeNull();
  });
});

describe('private key material never leaves the page', () => {
  const packet = (tag: number, body: number[]) => new Uint8Array([0xc0 | tag, body.length, ...body]);
  const join2 = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));
  const pub = packet(6, [4, 1, 2, 3, 4, 5]);
  const secret = packet(5, [4, 1, 2, 3, 4, 5, 6]);
  const block = (kind: string, bytes: Uint8Array) => armorPublicKey(bytes).replace(/PUBLIC/g, kind);
  it('a binary file holding a secret packet anywhere is secret, whatever comes first', () => {
    expect(keyFileKind(pub)).toBe('public');
    expect(keyFileKind(join2(pub, secret))).toBe('secret');
    expect(keyFileKind(join2(pub, packet(13, [65, 66]), packet(7, [4, 9, 9])))).toBe('secret');
    // Packets that do not add up are never called a public key.
    expect(keyFileKind(Uint8Array.from([0xc6, 0x30, 1, 2]))).toBe('unknown');
  });
  it('a paste holding a public block and any secret material, or secret packets in a public block, is private', () => {
    expect(pgpPasteState(armorPublicKey(pub))).toBe('ok');
    expect(pgpPasteState(`${armorPublicKey(pub)}\n${block('SECRET', secret)}`)).toBe('private');
    expect(pgpPasteState(`${armorPublicKey(pub)}\n${block('PRIVATE', secret)}`)).toBe('private');
    expect(pgpPasteState(armorPublicKey(join2(pub, secret)))).toBe('private');
    expect(pgpPasteState('hello')).toBe('notKey');
    expect(isPrivateKeyBlock(['-----BEGIN PGP', 'SECRET KEY BLOCK-----'].join(' '))).toBe(true);
  });
});

describe('a realm-limited owner still sees the domains', () => {
  it('the reduced owner view (name, state, catch-all) reads, keeps its catch-all, and stays reduced', () => {
    expect(parseDomain({ id: 'd1', name: 'a.example', state: 'active', catch_all_enabled: true, catch_all_mailbox_id: MB_MAIN })).toMatchObject({ reduced: true, catchAll: true, catchAllMailboxId: MB_MAIN });
    expect(parseDomain({ id: 'd1', name: 'a.example', state: 'active', catch_all_enabled: false, catch_all_mailbox_id: null })).toMatchObject({ reduced: true, catchAll: false, catchAllMailboxId: null });
    expect(parseDomain({ id: 'd1', name: 'a.example', state: 'active', catch_all_enabled: 'yes', catch_all_mailbox_id: null })).toBeNull();
    expect(parseDomain({ id: 'd1', name: 'a.example', state: 'active' })).toMatchObject({ reduced: true });
  });
  it('the list in the page shows every domain, with its management left off', async () => {
    await renderPage(page, { rules: world({ reducedDomains: true }), path: '/mail/domains' });
    expect(await screen.findByText('ada.example.test', {}, WAIT)).toBeTruthy();
    expect(screen.getByText('shop.example.test')).toBeTruthy();
  });
});

describe('the name handed to the browser is the cleaned one', () => {
  const saved = (): { names: string[]; restore: () => void } => {
    const names: string[] = [];
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) { names.push(this.download); };
    return { names, restore: () => { HTMLAnchorElement.prototype.click = orig; } };
  };
  it('Download saves the attachment under the name shown as "Saved as", and the raw email always ends .eml', async () => {
    const user = userEvent.setup();
    const spy = saved();
    try {
      await renderPage(page, { rules: world({ oddAttachment: true }), path: `/mail?group=0&sel=${MB_MAIN}/m0001` });
      await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
      // The pane's own header: the nearest one outside the conversation (each email has its own inside it).
      const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
      let head: Element | undefined;
      for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
      const pane = head as HTMLElement;
      const cleaned = savedFileName(`${'a'.repeat(130)}.exe`);
      expect(cleaned.endsWith('.exe') && cleaned.length <= 120).toBe(true);
      expect(await screen.findByText(strings['attach.savedAs'].replace('{{name}}', cleaned), {}, WAIT)).toBeTruthy();
      await user.click(await screen.findByRole('button', { name: strings['attach.download'] }, WAIT));
      await waitFor(() => expect(spy.names).toEqual([cleaned]), WAIT);
      await user.click(within(pane).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
      await user.click(await screen.findByRole('menuitem', { name: strings['reader.eml'] }, WAIT));
      await waitFor(() => expect(spy.names.length).toBe(2), WAIT);
      expect(spy.names[1]!.endsWith('.eml')).toBe(true);
    } finally {
      spy.restore();
    }
  });
});

describe('the quota tiles tell a zero ceiling and an unknown one from "no limit"', () => {
  const tile = async (rules: ReturnType<typeof world>): Promise<string> => {
    await renderPage(page, { rules, path: '/mail/addresses' });
    const label = await screen.findByText(strings['usage.label.max_aliases'], {}, WAIT);
    return label.parentElement?.parentElement?.textContent ?? '';
  };
  it('a plan with no aliases reads 0, never "No limit"', async () => {
    const text = await tile(world({ realmLimited: true, zeroAliases: true }));
    expect(text).toContain('0');
    expect(text).not.toContain(strings['usage.unlimited']);
  });
});

describe('only one public key block is ever sent', () => {
  const packet = (tag: number, body: number[]) => new Uint8Array([0xc0 | tag, body.length, ...body]);
  const join2 = (...p: Uint8Array[]) => Uint8Array.from(p.flatMap((x) => [...x]));
  const pub = packet(6, [4, 1, 2, 3, 4, 5]);
  const secret = packet(5, [4, 1, 2, 3, 4, 5, 6]);
  it('text around the block, a second block, or more than the API takes is not a key', () => {
    const good = armorPublicKey(pub);
    expect(pgpPasteState(good)).toBe('ok');
    expect(pgpPasteState(`  \r\n${good.replace(/\n/g, '\r\n')}\r\n`)).toBe('ok');
    expect(pgpPasteState(`note\n${good}`)).toBe('notKey');
    expect(pgpPasteState(`${good}\ntrailing words`)).toBe('notKey');
    expect(pgpPasteState(`${good}\n${armorPublicKey(join2(pub, secret))}`)).toBe('notKey');
    expect(pgpPasteState(`${good}${good}`)).toBe('notKey');
    expect(pgpPasteState(`${good}\n${' '.repeat(PGP_ARMORED_MAX)}`)).toBe('notKey');
  });
  const open = async () => {
    const user = userEvent.setup();
    served.pgpAdd.length = 0;
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=pgp` });
    await screen.findByRole('list', { name: strings['pgp.listLabel'] }, WAIT);
    await user.click(await screen.findByRole('button', { name: strings['pgp.add'] }, WAIT));
    const d = await screen.findByRole('dialog', { name: strings['pgp.add'] }, WAIT);
    return { user, d, field: within(d).getByRole('textbox', { name: strings['pgp.paste'] }) as HTMLTextAreaElement, add: within(d).getByRole('button', { name: strings['pgp.add'] }) };
  };
  it('a paste with anything beside the one block keeps Add off: no request is made', async () => {
    const { user, field, add } = await open();
    await user.click(field);
    await user.paste(`${armorPublicKey(pub)}\n${armorPublicKey(join2(pub, secret))}`);
    await waitFor(() => expect(add.getAttribute('aria-disabled')).toBe('true'), WAIT);
    await user.click(add);
    expect(served.pgpAdd).toEqual([]);
  });
  it('one clean block is sent as exactly that block', async () => {
    const { user, field, add } = await open();
    await user.click(field);
    await user.paste(`\n${armorPublicKey(pub)}\n`);
    await waitFor(() => expect(add.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.click(add);
    await waitFor(() => expect(served.pgpAdd.length).toBe(1), WAIT);
    expect((served.pgpAdd[0] as { armored: string }).armored).toBe(armorPublicKey(pub).trim());
  });
});

describe('nothing claims stored mail is encrypted', () => {
  it('the page has no switch or words for encrypting stored email', () => {
    const words = Object.entries(strings as Record<string, string>);
    expect(words.filter(([k]) => k.startsWith('pgp.atRest'))).toEqual([]);
    expect(words.filter(([, v]) => /stored encrypted|encrypt stored|encrypted at rest|can't be read here/i.test(v))).toEqual([]);
  });
  it('the mailbox\'s keys section draws no encryption switch', async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=pgp` });
    // The keys list has drawn, so the section's body is on screen.
    await screen.findByRole('list', { name: strings['pgp.listLabel'] }, WAIT);
    expect(screen.queryByRole('switch', { name: /encrypt/i })).toBeNull();
    expect(screen.queryByText(/encrypt stored email/i)).toBeNull();
  });
  it('the page never sends the encryption field', () => {
    const src = readFileSync(join(import.meta.dirname, 'routes.ts'), 'utf8');
    expect(src).not.toContain('pgp_encrypt_fingerprint');
  });
});

describe('the second-factor code is asked for when mail is pointed at a shared mailbox', () => {
  it('each route that may need it declares the code and the answers that ask for it, as the page\'s other 2FA routes do', () => {
    // Restoring a mailbox and changing an address of one shared with a project take the code too.
    for (const r of [routes.accountSet, routes.domainSet, routes.addressAdd, routes.mailboxSet, routes.mailboxRestore, routes.addressSet]) {
      expect(r.body, `${r.method} ${r.path}`).toContain('otp_code');
      expect(r.codes, `${r.method} ${r.path}`).toEqual(expect.arrayContaining(['OTP_REQUIRED', 'INVALID_OTP_CODE']));
    }
  });
  const asks = () => {
    const seen = { n: 0 };
    setOtpPrompt({ ask: async () => (seen.n++, FIXTURE_OTP_CODE), cancel: () => {} });
    return seen;
  };
  it('the account\'s default mailbox', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    const r = (await api(routes.accountSet, { body: { default_mailbox_id: MB_SHARED } as never })) as { data?: { default_mailbox_id?: string } };
    expect(seen.n).toBe(1);
    expect(dataOf(r) as { default_mailbox_id?: string }).toMatchObject({ default_mailbox_id: MB_SHARED });
  });
  it('claiming or renaming the subdomain, when the catch-all is on and the default mailbox is shared', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    expect(routes.subdomainSet.body).toContain('otp_code');
    expect(routes.subdomainSet.codes).toEqual(expect.arrayContaining(['OTP_REQUIRED', 'INVALID_OTP_CODE']));
    // The default becomes the shared mailbox (one code), then the rename needs one more.
    await api(routes.accountSet, { body: { default_mailbox_id: MB_SHARED } as never });
    expect(seen.n).toBe(1);
    const r = (await api(routes.subdomainSet, { body: { label: 'renamed-sub' } as never, query: { with_mailboxes: 'true' } as never })) as { data?: { subdomain?: { label?: string } } };
    expect(seen.n).toBe(2);
    expect(dataOf(r) as { subdomain?: { label?: string } }).toMatchObject({ subdomain: { label: 'renamed-sub' } });
  });
  it('a domain\'s catch-all target, and a change of its realms', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    const d = (dataOf(await api(routes.domains, {})) as { items: { id: string }[] }).items[0]!;
    await api(routes.domainSet, { params: { id: d.id }, body: { catch_all_enabled: true, catch_all_mailbox_id: MB_SHARED } as never });
    await api(routes.domainSet, { params: { id: d.id }, body: { realm_ids: [fixtureWorld.realms[0]!.id] } as never });
    expect(seen.n).toBe(2);
    expect(served.otp.slice(-2)).toEqual([FIXTURE_OTP_CODE, FIXTURE_OTP_CODE]);
  });
  it('a new address on a shared mailbox', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    await api(routes.addressAdd, { body: { mailbox_id: MB_SHARED, kind: 'alias', local_part: 'sales' } as never, idem: newKey() });
    expect(seen.n).toBe(1);
  });
  it('a target that is not shared asks for nothing', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    await api(routes.accountSet, { body: { default_mailbox_id: MB_MAIN } as never });
    expect(seen.n).toBe(0);
  });
});

describe('the daily cap is the mailbox owner\'s', () => {
  it('a capped person can still send from a shared mailbox they do not own; their own mailbox stays blocked', async () => {
    const user = userEvent.setup();
    await renderPage(page, { rules: world({ sendsUsed: 100, editor: true }), path: `/mail?reply=${MB_SHARED}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['compose.body'] }), 'Thanks');
    const send = within(d).getByRole('button', { name: strings['compose.send'] });
    await waitFor(() => expect(send.getAttribute('aria-disabled'), shown(d)).not.toBe('true'), WAIT);
    expect(within(d).queryByText(strings['compose.capFull'])).toBeNull();
  });
  it('on their own mailbox the same cap still stops Send and says why', async () => {
    await renderPage(page, { rules: world({ sendsUsed: 100 }), path: `/mail?reply=${MB_MAIN}/m0001` });
    const d = await screen.findByRole('dialog', { name: strings['compose.replyTitle'] }, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['compose.capFull']).length).toBeGreaterThan(0), WAIT);
  });
});

describe('2FA on a mailbox shared with a project: restore and address changes', () => {
  const asks = () => {
    const seen = { n: 0 };
    setOtpPrompt({ ask: async () => (seen.n++, FIXTURE_OTP_CODE), cancel: () => {} });
    return seen;
  };
  const SHARED_ADDR = 'ad0000000000000000000005';
  it('restoring a shared mailbox asks for the code once, and the code goes out once', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    const before = served.otp.length;
    await api(routes.mailboxRestore, { params: { id: MB_SHARED }, body: {} as never });
    expect(seen.n).toBe(1);
    expect(served.otp.slice(before)).toEqual([FIXTURE_OTP_CODE]);
  });
  it('pausing an address of a shared mailbox asks nothing; resuming it asks once, and the code is not stored', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    await api(routes.addressSet, { params: { id: SHARED_ADDR }, body: { state: 'paused' } as never });
    expect(seen.n).toBe(0);
    const r = (await api(routes.addressSet, { params: { id: SHARED_ADDR }, body: { state: 'active' } as never })) as { data?: Record<string, unknown> };
    expect(seen.n).toBe(1);
    expect(dataOf(r) as Record<string, unknown>).toMatchObject({ state: 'active' });
    expect(dataOf(r) as Record<string, unknown>).not.toHaveProperty('otp_code');
  });
  it('a mailbox that is not shared asks nothing', async () => {
    await renderPage(page, { state: 'shared', path: '/mail' });
    const seen = asks();
    await api(routes.mailboxRestore, { params: { id: MB_MAIN }, body: {} as never });
    expect(seen.n).toBe(0);
  });
});
