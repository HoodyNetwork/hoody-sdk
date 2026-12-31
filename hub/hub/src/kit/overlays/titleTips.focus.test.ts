// The Hub's own hover, reached with a key: a control shows its own or its part's text. A window that takes the focus when it opens
// shows nothing: the first bar in it with a text is not what the person went to.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { installTitleTips } from './titleTips';

const says = () => document.querySelector('[data-title-tip]')?.textContent ?? null;
const reach = (id: string) => { document.getElementById(id)!.focus(); };

beforeAll(() => { installTitleTips(); });
beforeEach(() => {
  // Every focus here is one by key.
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, q: string) { return q === ':focus-visible' || matches.call(this, q); });
  document.body.innerHTML = `
    <div role="dialog" id="window" tabindex="-1"><span role="meter" title="CPU 37%"></span></div>
    <section id="part" tabindex="0"><span title="Memory 61%"></span></section>
    <span id="bar" role="meter" tabindex="0" title="Disk 20%"></span>
    <button id="button"><span title="atlas-notes.org"></span></button>
    <table><tbody><tr id="row" tabindex="0"><td><span role="img" title="Billing question"></span></td></tr></tbody></table>`;
});
afterEach(() => { (document.activeElement as HTMLElement | null)?.blur(); vi.restoreAllMocks(); });

it.each(['window', 'part'])('a %s that takes the focus opens no hover of what stands in it', (id) => {
  reach(id);
  expect(document.activeElement?.id).toBe(id);
  expect(says()).toBeNull();
});

/** A row: a box to tick, what opens it, a list of its own with a name that is cut, a line that may be cut, and a second button. */
const rowOf = (cut: boolean) => {
  document.body.innerHTML = '<ul><li><input id="tick" type="checkbox"><a id="opens" href="#x"><bdi title="Nightly backup">Nightly backup</bdi></a><ul><li><bdi class="cut" title="Find out why">Find out why</bdi></li></ul><bdi id="line" title="It kept every good answer" style="overflow: hidden">It kept every good answer</bdi><button id="other">Stop</button></li></ul>';
  for (const x of document.querySelectorAll<HTMLElement>('bdi')) Object.defineProperty(x, 'innerText', { value: x.textContent });
  const inner = document.querySelector<HTMLElement>('.cut')!, line = document.getElementById('line')!;
  inner.style.overflow = 'hidden';
  for (const x of [inner, line]) Object.defineProperty(x, 'clientWidth', { value: 100 });
  Object.defineProperty(inner, 'scrollWidth', { value: 200 });
  Object.defineProperty(line, 'scrollWidth', { value: cut ? 200 : 100 });
};
it('what opens a row shows the words that are cut beside it, its other buttons do not', () => {
  rowOf(true);
  reach('opens');
  expect(says()).toBe('It kept every good answer');
  reach('other');
  expect(says()).toBeNull();
  reach('tick');
  expect(says()).toBeNull();
});
it('a row with nothing cut shows nothing, whatever is cut in a list inside it', () => {
  rowOf(false);
  reach('opens');
  expect(says()).toBeNull();
});

it.each([['bar', 'Disk 20%'],['button', 'atlas-notes.org'], ['row', 'Billing question']])('a %s reached with a key shows its text', (id, text) => {
  reach(id);
  expect(says()).toBe(text);
});
