// Terminal: the isolate marks of an RTL text (kit/strings.ts isolateLatin) never reach the terminal's clipboard. Every
// terminal copy (kit copy buttons through useBoundCopyText, Handoff and ErrorDetails through useCopyText, captureCopy)
// goes through prim's one seam, whose safeCopyText drops format characters, the isolates among them. A guard: the
// terminal stays English today, so no marked text reaches it on live either.
import { expect, test } from 'bun:test';
import { createElement, type ReactElement } from 'react';
import { ClipboardHost, captureCopy } from '../term/prim/clipboard';
import { copiesOf, drawTest } from '../term/prim/testing';
import { el } from '../term/prim/otui';
import { useBoundCopyText } from './data/termCopyText';
import { useCopyText } from './states/termCopy';
import { isolateLatin } from './strings';

const COMMAND = 'npm install -g hoody-sdk --origin=https://hub.example.com';
const SHOWN = `ثبّت بالأمر ${isolateLatin(COMMAND)}`;
const PLAIN = `ثبّت بالأمر ${COMMAND}`;

type Out = { bound?: (t: string) => Promise<boolean>; timed?: (t: string) => boolean };
function Grab({ out }: { out: Out }): ReactElement {
  out.bound = useBoundCopyText();
  out.timed = useCopyText()[0];
  return el('box', null);
}

test('every terminal copy door drops the isolate marks', async () => {
  expect(SHOWN).toMatch(/[⁦-⁩]/);
  const out: Out = {};
  const t = await drawTest(el('box', null, createElement(Grab, { out }), createElement(ClipboardHost)), { width: 20, height: 3 });
  const sent = copiesOf(t.renderer);
  // What the terminal was asked to put on its clipboard (the test renderer's own answer is not the point here).
  await out.bound!(SHOWN);
  out.timed!(SHOWN);
  captureCopy()!.copy(SHOWN);
  expect(sent).toEqual([PLAIN, PLAIN, PLAIN]);
  t.renderer.destroy();
});
