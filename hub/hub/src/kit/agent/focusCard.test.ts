// Vitest: where the keyboard goes on a gate's card (it arrives, Show, a closed sheet): the answer field, else the card itself.
// Never a button: a person who types "yes, but ..." must not decide with the first letter.
import { describe, expect, it } from 'vitest';
import { focusCard } from './focusCard';

function card(html: string): HTMLElement {
  const wrap = document.createElement('div');
  wrap.innerHTML = `<section data-ask-gate>${html}</section>`;
  document.body.appendChild(wrap);
  return wrap;
}
const onCard = () => document.activeElement?.hasAttribute('data-ask-gate');

describe('focusCard', () => {
  it('an approval: the card itself, not Allow, not the code Copy button', () => {
    const w = card('<figure><button id="copy">Copy code</button></figure><button id="allow">Allow once</button><button id="deny">Deny</button>');
    focusCard(w);
    expect(onCard()).toBe(true);
  });
  it('a question that is answered in a field: that field, past a link and a disabled Send', () => {
    const w = card('<a href="https://example.invalid/">The plan</a><input id="q"><button id="send" disabled>Send answer</button>');
    focusCard(w);
    expect(document.activeElement?.id).toBe('q');
  });
  it('a question that starts with choices: the card itself, not the field further down', () => {
    const w = card('<input type="radio" id="a"><input id="q">');
    focusCard(w);
    expect(onCard()).toBe(true);
  });
  it('only a link (a helper gate), or nothing enabled: the card itself', () => {
    for (const html of ['<a id="agent" href="https://example.invalid/">Agent</a>', '<button disabled>Allow once</button>']) {
      const w = card(html);
      focusCard(w);
      expect(w.contains(document.activeElement)).toBe(true);
      expect(onCard()).toBe(true);
    }
  });
  it('the words of an answer that was not used: that card itself, never their box; a card that waits comes first', () => {
    const kept = '<section data-not-used><textarea id="kept" readonly></textarea><button>Close</button></section>';
    const w = document.createElement('div');
    w.innerHTML = kept;
    document.body.appendChild(w);
    focusCard(w);
    expect(document.activeElement?.hasAttribute('data-not-used')).toBe(true);
    const both = card('<input id="q">');
    both.insertAdjacentHTML('afterbegin', kept);
    focusCard(both);
    expect(document.activeElement?.id).toBe('q');
  });
  it('card: the card itself even when it has a field', () => {
    const w = card('<input id="q">');
    focusCard(w, 'card');
    expect(onCard()).toBe(true);
  });
});
