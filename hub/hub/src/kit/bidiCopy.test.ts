// Vitest: the isolates an RTL page draws its Latin runs with never reach the clipboard, a draft or the agent, and nothing
// else is ever changed. The kit's clipboard writer (copyText, every copy button and copy toast) and a person's own copy of
// page text take out only the page's own isolates (an RTL page; LRI, one whole run, PDI); a raw value (a secret, a
// stored value) is copied byte-exact, and a copy in a field (a password above all) is left to the browser.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { agentStartText, askPlain } from './ask.pure';
import { installIsolateCopy, stripShown } from './bidiCopy';
import { copyText } from './data/Ids';
import { installLanguage } from './lang';
import { isolateLatin } from './strings';

const LRI = String.fromCharCode(0x2066);
const RLI = String.fromCharCode(0x2067);
const PDI = String.fromCharCode(0x2069);
const iso = (run: string) => `${LRI}${run}${PDI}`;
const MARKS = new RegExp(`[${LRI}-${PDI}]`);
// What an Arabic page shows: each run already in its isolate, as lookup() makes it (marked by hand, so the test does not
// depend on the run rules).
const SHOWN = `ثبّت بالأمر npm install ${iso('-g')} hoody-sdk ثم ${iso('--port')} و${iso('~/app/.env')}`;
const PLAIN = 'ثبّت بالأمر npm install -g hoody-sdk ثم --port و~/app/.env';
// A value a person stored, holding its own directional marks (one of them around a run the page could have made).
const STORED = `${RLI}שלום${PDI} ${iso('--port')} ${LRI}two words${PDI}`;

/** A copy event as a browser sends it, with a clipboard that records what it is given. */
function copyOn(target: EventTarget): { data: Record<string, string>; prevented: boolean } {
  const data: Record<string, string> = {};
  const e = new Event('copy', { bubbles: true, cancelable: true });
  Object.defineProperty(e, 'clipboardData', { value: { setData: (type: string, v: string) => { data[type] = v; } } });
  target.dispatchEvent(e);
  return { data, prevented: e.defaultPrevented };
}
function selectAll(el: Node): void {
  const range = document.createRange();
  range.selectNodeContents(el);
  window.getSelection()!.removeAllRanges();
  window.getSelection()!.addRange(range);
}

let off: (() => void) | null = null;
let writeText: ReturnType<typeof vi.fn>;
beforeEach(() => {
  installLanguage('ar', {}, ['ar']);
  writeText = vi.fn(async () => {});
  vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
});
afterEach(() => {
  off?.();
  off = null;
  document.body.replaceChildren();
  window.getSelection()?.removeAllRanges();
  vi.unstubAllGlobals();
  installLanguage('en', null, []);
});

describe('stripShown', () => {
  it('on an RTL page takes out the isolates the page made, and nothing else', () => {
    expect(stripShown(SHOWN)).toBe(PLAIN);
    expect(stripShown(isolateLatin('افتح https://hub.example.com/x الآن'))).toBe('افتح https://hub.example.com/x الآن');
    // A mark that is the text's own: an RLI, an isolate holding words the page never isolates.
    expect(stripShown(`${RLI}שלום${PDI} ${LRI}two words${PDI}`)).toBe(`${RLI}שלום${PDI} ${LRI}two words${PDI}`);
  });
  it('on a page in a left-to-right language changes nothing (that page makes no isolates)', () => {
    installLanguage('en', null, []);
    expect(stripShown(SHOWN)).toBe(SHOWN);
  });
});

describe('copyText (copy buttons and toasts)', () => {
  it('writes shown text without the page\'s isolates', async () => {
    expect(await copyText(SHOWN)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(PLAIN);
  });
  it('writes a raw value byte for byte (exact), its own marks included', async () => {
    expect(await copyText(STORED, true)).toBe(true);
    expect(writeText).toHaveBeenCalledWith(STORED);
  });
});

describe('text handed to the agent (askPlain: the dock\'s open, a new conversation\'s start, the composer\'s send)', () => {
  it('a prompt a page built with t() reaches the agent without the page\'s isolates; a person\'s own marks stay', () => {
    expect(askPlain(SHOWN)).toBe(PLAIN);
    const start = agentStartText(SHOWN, `السياق: ${iso('~/app/.env')}`, { title: iso('--port') });
    expect(start).not.toBeNull();
    expect(start).not.toMatch(MARKS);
    expect(start).toContain('npm install -g hoody-sdk');
    expect(start).toContain('~/app/.env');
    expect(askPlain(`${RLI}שלום${PDI}`)).toBe(`${RLI}שלום${PDI}`);
  });
});

describe('installIsolateCopy (a person\'s own copy)', () => {
  it('a selection of page text that holds the page\'s isolates is copied without them, as plain text only', () => {
    off = installIsolateCopy(document);
    const p = document.createElement('p');
    p.textContent = SHOWN;
    document.body.appendChild(p);
    selectAll(p);
    const got = copyOn(p);
    expect(got.prevented).toBe(true);
    expect(got.data).toEqual({ 'text/plain': PLAIN });
  });

  it('a copy in a field is left to the browser: a password, and a value or a draft', () => {
    off = installIsolateCopy(document);
    for (const type of ['password', 'text']) {
      const input = document.createElement('input');
      input.type = type;
      input.value = SHOWN;
      document.body.appendChild(input);
      input.setSelectionRange(0, input.value.length);
      expect(copyOn(input)).toEqual({ data: {}, prevented: false });
    }
    const area = document.createElement('textarea');
    area.value = SHOWN;
    document.body.appendChild(area);
    area.setSelectionRange(0, area.value.length);
    expect(copyOn(area)).toEqual({ data: {}, prevented: false });
  });

  it('a selection that starts or ends inside an isolated run carries no half of its pair', () => {
    off = installIsolateCopy(document);
    const p = document.createElement('p');
    p.textContent = SHOWN;
    document.body.appendChild(p);
    const text = p.firstChild!;
    const select = (from: number, to: number) => {
      const range = document.createRange();
      range.setStart(text, from);
      range.setEnd(text, to);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
    };
    // "-g hoody-sdk" from the Files FAQ, picked from just after the isolate's opening mark.
    const g = SHOWN.indexOf('-g');
    select(g, SHOWN.indexOf('hoody-sdk') + 'hoody-sdk'.length);
    expect(copyOn(p)).toEqual({ data: { 'text/plain': '-g hoody-sdk' }, prevented: true });
    // Ending inside "--port": its opening mark stays behind on the page.
    const port = SHOWN.indexOf('--port');
    select(0, port + 2);
    expect(copyOn(p)).toEqual({ data: { 'text/plain': 'ثبّت بالأمر npm install -g hoody-sdk ثم --' }, prevented: true });
  });

  it('a selection that takes in a revealed secret is left to the browser (a raw value), wholly or in part', () => {
    off = installIsolateCopy(document);
    const field = document.createElement('div');
    field.setAttribute('data-secret', 'shown');
    const value = document.createElement('code');
    value.textContent = STORED;
    field.appendChild(value);
    const before = document.createElement('p');
    before.textContent = SHOWN;
    document.body.append(before, field);
    selectAll(value);
    expect(copyOn(value)).toEqual({ data: {}, prevented: false });
    // From the page text above into the secret: the browser copies it all as it is.
    const range = document.createRange();
    range.setStart(before.firstChild!, 0);
    range.setEnd(value.firstChild!, 4);
    window.getSelection()!.removeAllRanges();
    window.getSelection()!.addRange(range);
    expect(copyOn(before)).toEqual({ data: {}, prevented: false });
    // The same secret masked again: nothing of it is on the page, and page text is cleaned as before.
    field.setAttribute('data-secret', 'masked');
    selectAll(before);
    expect(copyOn(before)).toEqual({ data: { 'text/plain': PLAIN }, prevented: true });
  });

  it('a selection in code or a raw block keeps its own marks, a half pair at a cut too (pre, code, kbd, samp, data-raw)', () => {
    off = installIsolateCopy(document);
    const shapes: Array<[string, (el: HTMLElement) => HTMLElement]> = [
      ['pre', (el) => el],
      ['code', (el) => el],
      ['kbd', (el) => el],
      ['samp', (el) => el],
      // A block marked raw (CodeBlock `exact`): its text sits in a plain element inside it.
      ['span', (el) => { const box = document.createElement('div'); box.setAttribute('data-raw', ''); box.appendChild(el); return box; }],
    ];
    for (const [tag, wrap] of shapes) {
      document.body.replaceChildren();
      const el = document.createElement(tag);
      el.textContent = `${LRI}abc${PDI}`;
      document.body.appendChild(wrap(el));
      // "abc" and its closing mark, picked from just after the stored opening mark: the browser copies it as it is.
      const range = document.createRange();
      range.setStart(el.firstChild!, 1);
      range.setEnd(el.firstChild!, el.textContent.length);
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      expect(copyOn(el), tag).toEqual({ data: {}, prevented: false });
      // The whole stored run: its pair stays too.
      selectAll(el);
      expect(copyOn(el), tag).toEqual({ data: {}, prevented: false });
    }
  });

  it('a copy with nothing of the page\'s is left to the browser, and none happens once uninstalled', () => {
    off = installIsolateCopy(document);
    const p = document.createElement('p');
    p.textContent = STORED.replace(iso('--port'), '--port');
    document.body.appendChild(p);
    selectAll(p);
    expect(copyOn(p)).toEqual({ data: {}, prevented: false });
    p.textContent = SHOWN;
    selectAll(p);
    off();
    off = null;
    expect(copyOn(p)).toEqual({ data: {}, prevented: false });
  });

  // A selection that runs from page text into code (an Arabic caption and its command, guide/parts/BuildSections.tsx)
  // is left to the browser whole, so the caption's page isolates come along. Cleaning only the page's part means walking
  // the range node by node, which is worth it only once every copy is exact by default.
  it.todo('a selection of page text and code together cleans the page text and keeps the code byte for byte');
});
