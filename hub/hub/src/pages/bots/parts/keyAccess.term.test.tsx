// Bots in the terminal, what a key can do: New key offers both rights with "Can only chat" picked, the key list says each
// key's right in a word, and keys from before are named with both ways to decide.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';
import { act, getByRef, semanticsOf, type SemNode } from '../../../term/prim/semantics';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
async function open(fx: string, more = '') {
  const s = await renderPage({ page: 'bots', fx, path: `/bots?sel=${KEY}&tab=link${more}`, cols: 120, rows: 60, strictGlobals: true });
  close = () => s.close();
  const tree = () => semanticsOf({ root: (s.renderer as never as { root: unknown }).root, stdin: (s.renderer as never as { stdin: unknown }).stdin } as never);
  const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
  const press = async (name: string) => {
    const n = flat(tree()).find((x) => x.role === 'button' && x.name === name);
    expect(n, name).toBeDefined();
    act(getByRef(tree(), n!.ref)!, 'press');
    await s.settle(); await s.releaseHeld();
    return s.settle();
  };
  return { s, press };
}
/** The frame as one line of words: a sentence may wrap anywhere. */
const words = (frame: string) => frame.replace(/[│┃▌]/g, ' ').replace(/\s+/g, ' ');

test('New key: both rights, "Can only chat" first, with what the same key shares', async () => {
  const { s } = await open('idle', '&drawer=key');
  const frame = words(await s.settle());
  expect(s.failures).toEqual([]);
  expect(frame).toContain('What can this key do?');
  expect(frame).toContain('Can only chat');
  expect(frame).toContain('Full access');
  expect(frame.indexOf('Can only chat')).toBeLessThan(frame.indexOf('Full access'));
  expect(frame).toContain('Everyone who uses the same key');
}, 90_000);

test('the key list says each key\'s right in a word', async () => {
  const { s } = await open('idle');
  const frame = words(await s.settle());
  expect(s.failures).toEqual([]);
  expect(frame).toContain('Only chat');
  expect(frame).toContain('Full access');
  expect(frame).not.toContain('nobody has chosen that yet');
}, 90_000);

test('full keys nobody has decided about: the notice, and Limit all asks before it does anything', async () => {
  const { s, press } = await open('oldKeys');
  // The two buttons stand at the end of the notice's first line, so its two sentences are looked for on their own.
  const notice = words(await s.settle());
  expect(notice).toContain('2 keys have full access, and nobody has chosen that yet.');
  expect(notice).toContain('they start can run commands and change files on your computer');
  const frame = words(await press('Limit all'));
  expect(s.failures).toEqual([]);
  expect(frame).toContain('Limit 2 keys to chat?');
  expect(frame).toContain('Limit to chat');
}, 90_000);
