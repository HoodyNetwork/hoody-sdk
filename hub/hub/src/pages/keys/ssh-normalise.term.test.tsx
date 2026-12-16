// Keys > SSH key > Replace in the terminal: a paste goes into the box through the editor's own filter, as it
// always did, and Save checks the box's value. A key pasted with full-width spaces (U+3000) and a CRLF is sent
// one-spaced; a value the check refuses (a character outside printable ASCII the filter keeps) sends nothing.
// Characters are built with String.fromCharCode.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { makeT } from '@kit';
import { sent, sshSetBodies } from './fixtures';
import keysStrings from './strings.en.json';

const t = makeT(keysStrings);
const ch = (code: number): string => String.fromCharCode(code);
// A real ed25519 public key line (the API takes it).
const ED = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIeWgk0NqcsBos3j2bM4U3Xpses/AuBLHQuHNq5lveFW me@laptop';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const norm = (x: string): string => x.replace(/\s+/g, ' ').trim();
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
const nodes = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  const out: SemNode[] = [];
  const walk = (ns: readonly SemNode[]): void => { for (const n of ns) { out.push(n); walk(n.children); } };
  walk(semanticsOf({ root: r.root, stdin: r.stdin }));
  return out;
};
const field = (p: PageSession): SemNode | undefined => nodes(p).find((n) => n.role === 'textbox' && norm(n.name).startsWith(t('ssh.field')));
async function settled(p: PageSession): Promise<string> {
  for (let i = 0; i < 6; i++) { await p.settle(); await sleep(40); }
  return p.settle();
}
/** A bracketed paste, as a terminal sends one: the text's own UTF-8 bytes, a leading BOM included. */
async function paste(p: PageSession, text: string): Promise<string> {
  const stdin = (p.renderer as unknown as { stdin: { emit(ev: 'data', data: Buffer): void } }).stdin;
  stdin.emit('data', Buffer.concat([Buffer.from('\x1b[200~'), Buffer.from(text, 'utf8'), Buffer.from('\x1b[201~')]));
  return settled(p);
}

/** The SSH key editor, opened in the fixture state that counts and records every save (sshMakeUse: no key yet). */
async function openEditor(): Promise<PageSession> {
  sshSetBodies.length = 0;
  s = await renderPage({ page: 'keys', path: '/keys/ssh', fx: 'sshMakeUse', cols: 120, rows: 40 });
  await s.settle();
  const replace = nodes(s).find((n) => n.role === 'button' && (norm(n.name) === t('ssh.replace') || norm(n.name) === t('ssh.set')));
  expect(replace).toBeDefined();
  act(replace!, 'press');
  await s.settle();
  const box = field(s);
  expect(box).toBeDefined();
  act(box!, 'focus');
  await s.settle();
  return s;
}

async function save(p: PageSession): Promise<string> {
  // Opened through Replace, the button says so (ssh.saveReplace); Set says ssh.save.
  const b = nodes(p).find((n) => n.role === 'button' && (norm(n.name) === t('ssh.saveReplace') || norm(n.name) === t('ssh.save')));
  expect(b).toBeDefined();
  act(b!, 'press');
  return settled(p);
}

test('a value Save refuses (an accented letter in the comment) sends nothing and says why', async () => {
  const p = await openEditor();
  const before = sent.setSsh;
  const text = ED.replace('me@laptop', `caf${ch(0xe9)}@laptop`);
  await paste(p, text);
  expect(field(p)?.value).toBe(text);
  const f = await save(p);
  expect(norm(f)).toContain(norm(t('ssh.e.notkey')));
  expect(sent.setSsh).toBe(before);
  expect(sshSetBodies).toEqual([]);
  expect(p.failures).toEqual([]);
}, 240_000);

test('a key pasted with full-width spaces and a CRLF is sent one-spaced by Save', async () => {
  const p = await openEditor();
  const before = sent.setSsh;
  await paste(p, `${ED.split(' ').join(ch(0x3000))}\r\n`);
  const f = await save(p);
  expect(norm(f)).not.toContain(norm(t('ssh.e.notkey')));
  for (let i = 0; i < 20 && sent.setSsh === before; i++) await settled(p);
  expect(sent.setSsh).toBe(before + 1);
  expect(sshSetBodies).toEqual([ED]);
  expect(p.failures).toEqual([]);
}, 240_000);
