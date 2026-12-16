// MailFrame in the terminal (MailFrame.term.tsx): the email's text part, then a line hand-off to the web Hub, where the
// formatted view is drawn. No link is made: `mint` is never called.
import { afterEach, expect, mock, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { routed } from '../layouts/termHarness';
import { beginTermSession } from '../../term/env/session';
import { MailFrame } from './MailFrame';

let t: TestTerm | null = null;
let host: { end(): void } | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; host?.end(); host = null; });

const draw = async (text: string | undefined, mint: () => Promise<string>): Promise<string> => {
  host = beginTermSession({ webOrigin: 'https://hub.example.com' });
  t = await drawTest(routed(() => <MailFrame mint={mint} title="Your order" {...(text !== undefined ? { text } : {})} />).element, { width: 80, height: 12 });
  return t.settle();
};

test('the text part, wrapped, then the hand-off; nothing is minted', async () => {
  const mint = mock(() => Promise.resolve('https://api.example.test/mail/render/1'));
  const frame = await draw('Hello Ada, your order has shipped. It will reach you on Monday, and the tracking page has every step.', mint);
  expect(frame).toContain('Hello Ada, your order has shipped.');
  expect(frame).toContain('The formatted view of an email needs a browser.');
  expect(frame).toContain('Copy link');
  expect(mint).not.toHaveBeenCalled();
});

test('no text part: says so, and still hands off', async () => {
  const frame = await draw(undefined, () => Promise.resolve('https://api.example.test/mail/render/1'));
  expect(frame).toContain('This email has no plain text version.');
  expect(frame).toContain('needs a browser');
});
