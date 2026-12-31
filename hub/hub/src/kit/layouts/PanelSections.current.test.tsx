// Vitest: beside its panel the list brings the chosen entry into view, on opening and after a change of section. In a low
// window the list scrolls by itself, and an address can open its last section.
import { cleanup, render } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PanelSections } from './PanelSections';

const ITEMS = ['one', 'two', 'three'].map((id) => ({ id, label: id }));
const seen: string[] = [];
const before = Element.prototype.scrollIntoView;

beforeEach(() => {
  seen.length = 0;
  Element.prototype.scrollIntoView = vi.fn(function (this: Element, how?: boolean | ScrollIntoViewOptions) {
    seen.push(`${this.getAttribute('aria-label')} ${typeof how === 'object' ? how.block : how}`);
  });
});
afterEach(() => {
  cleanup();
  Element.prototype.scrollIntoView = before;
});

const list = (key: string) => (
  <PanelSections label="Sections" selectedKey={key} items={ITEMS} onSelect={() => {}}>
    <p>{key}</p>
  </PanelSections>
);

describe('PanelSections: the chosen entry', () => {
  it('is brought into view on opening and after a change, by the shortest way', () => {
    const view = render(list('three'));
    expect(seen).toEqual(['three nearest']);
    view.rerender(list('one'));
    expect(seen).toEqual(['three nearest', 'one nearest']);
  });

  it('stays where it is while the same section is drawn again', () => {
    const view = render(list('two'));
    view.rerender(list('two'));
    expect(seen).toEqual(['two nearest']);
  });
});
