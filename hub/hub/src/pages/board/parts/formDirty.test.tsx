// Vitest: what holds the picker open knows of the first letter before the next key press is handled, not a moment later: an Escape right
// behind a paste asks. React's own scheduling is under test, so nothing here goes through act().
import { useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { useReportDirty, type OnDirty } from './formDirty';

const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let was: boolean | undefined;
let box: HTMLElement;
let root: Root;
beforeEach(() => {
  was = env.IS_REACT_ACT_ENVIRONMENT;
  env.IS_REACT_ACT_ENVIRONMENT = false;
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(async () => {
  root.unmount();
  await new Promise((r) => setTimeout(r, 0));
  box.remove();
  env.IS_REACT_ACT_ENVIRONMENT = was;
});

function Form({ onDirty }: { onDirty: OnDirty }) {
  const [text, setText] = useState('');
  useReportDirty(text !== '', onDirty);
  return <input value={text} onChange={(e) => setText(e.currentTarget.value)} />;
}
const asked: boolean[] = [];
function Holder() {
  const [filled, setFilled] = useState(false);
  return <div role="presentation" onKeyDown={() => asked.push(filled)}><Form onDirty={setFilled} /></div>;
}

/** Text set as a paste does it: the value at once, then one input event. */
function paste(el: HTMLInputElement, text: string) {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, text);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

it('an Escape right behind a paste finds the form filled in, and empty again once the text is gone', async () => {
  root.render(<Holder />);
  await expect.poll(() => box.querySelector('input')).not.toBeNull();
  const el = box.querySelector('input')!;
  const escape = async () => {
    await Promise.resolve(); // what a browser does between two events: microtasks, and no timer or message of its own before the key
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  };
  paste(el, 'build.example.org');
  await escape();
  paste(el, '');
  await escape();
  expect(asked).toEqual([true, false]);
});
