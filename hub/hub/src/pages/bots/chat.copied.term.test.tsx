// A chat app on a copied computer, in a terminal: the drawer says why it is paused and to turn it off on the original
// computer first. The whole sentence is drawn, wrapped and never cut, with its button on the same screen, at both sizes.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const button = (name: string): SemNode | undefined => queryAllByRole(semanticsOf(s!.renderer as never), 'button', { name })[0];
/** The band's words as one line: what stands left of them, borders, wrapping and the button beside their first line dropped,
 *  so the sentence reads whole. */
const words = (frame: string, x: number): string => frame.split('\n').map((l) => [...l].slice(x).join('')).join(' ').replace(`[${strings['setup.elsewhere.go']}]`, ' ').replace(/[│┃┌┐└┘─█▀▄▌▐]/g, ' ').replace(/\s+/g, ' ');

for (const [cols, rows] of [[80, 24], [120, 40]] as const)
  test(`${cols}x${rows}: a copied computer's chat app says what to do first, with Turn on here in view`, async () => {
    s = await renderPage({ page: 'bots', fx: 'channelCopied', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=apps&app=ch-tg', cols, rows, settleMs: 3000 });
    // Until both are there: the first draw of a process can hold the button a moment before the frame shows its words.
    const end = performance.now() + 60_000;
    while (!(button(strings['setup.elsewhere.go']) && s.frame.includes('This computer is a copy')) && performance.now() < end) { await new Promise((r) => setTimeout(r, 100)); await s.settle(); }
    const go = button(strings['setup.elsewhere.go']);
    expect(go, s.frame).toBeDefined();
    const frame = s.frame;
    const left = Math.min(...frame.split('\n').flatMap((l) => (l.includes('This computer is a copy') ? [[...l.slice(0, l.indexOf('This computer is a copy'))].length] : [])));
    expect(words(frame, left), frame).toContain(strings['setup.elsewhere']);
    expect(frame).not.toContain('other_computer');
    // In view without scrolling: a person at 80x24 reads the words and sees the button together.
    expect(go!.box[1] + go!.box[3], frame).toBeLessThanOrEqual(rows);
    act(go!, 'press');
    await s.settle();
    expect(s.failures).toEqual([]);
  }, 180_000);
