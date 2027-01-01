// Vitest: a note made just now takes the keyboard into its frame when Notes has drawn it, but never from a person who
// did anything (a press, a key) since the frame appeared. Any other note's frame never takes focus.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { NoteFrame } from './parts/NoteFrame';

const SRC = 'https://notes.fixture.invalid/notebook/a1b2c3d4e5f6a7b8c9d0e1f2/0f0e0d0c0b0a090807060504?sidebar=hidden';
const frame = () => document.querySelector('iframe') as HTMLIFrameElement;
const show = (focus: boolean) =>
  render(
    <>
      <button type="button">Elsewhere</button>
      <NoteFrame src={SRC} title="Q4 plan" tabUrl={SRC} focus={focus} />
    </>,
  );

describe('NoteFrame focus', () => {
  it('a new note: the frame takes focus on load when the person did nothing since it appeared', () => {
    show(true);
    // Focus given back to what opened the dialog is not the person's move.
    screen.getByRole('button', { name: 'Elsewhere' }).focus();
    fireEvent.load(frame());
    expect(document.activeElement).toBe(frame());
  });

  it.each(['pointerDown', 'keyDown'] as const)('a new note: after a %s anywhere, at once or later, the frame never takes focus', (how) => {
    show(true);
    const other = screen.getByRole('button', { name: 'Elsewhere' });
    // Right after the frame appeared (well inside any settle time), the person goes elsewhere.
    fireEvent[how](other, how === 'keyDown' ? { key: 'Tab' } : {});
    other.focus();
    fireEvent.load(frame());
    expect(document.activeElement).toBe(other);
    // Once decided, a later load does not take it either.
    other.blur();
    fireEvent.load(frame());
    expect(document.activeElement).not.toBe(frame());
  });

  it('Notes takes the focus by itself: only when the title heard no blur is it given to the frame anew, once', () => {
    show(false);
    const title = document.body.appendChild(document.createElement('h2'));
    title.tabIndex = -1;
    const calls: string[] = [];
    const at = frame(), focus = at.focus.bind(at), blur = at.blur.bind(at);
    at.focus = () => { calls.push('focus'); focus(); };
    at.blur = () => { calls.push('blur'); blur(); };
    title.focus();
    fireEvent.focus(document);
    expect(calls, 'the title has the focus').toEqual([]);
    focus();
    fireEvent.focus(document);
    expect(calls, 'the frame took the focus whole: its cursor stays').toEqual([]);
    // Half in: the title was focused and hears no blur, and the frame is the active element.
    fireEvent.focus(title);
    fireEvent.focus(document);
    fireEvent.focus(document);
    expect(calls).toEqual(['blur', 'focus']);
    expect(document.activeElement).toBe(at);
    title.remove();
  });

  it('the mouse over the frame: a title lets go of the focus, a button, a menu entry, a field and the frame itself keep it', () => {
    show(false);
    const add = (tag: string, role?: string) => {
      const el = document.body.appendChild(document.createElement(tag));
      el.tabIndex = -1;
      if (role) el.setAttribute('role', role);
      return el;
    };
    const title = add('h2'), kept = [screen.getByRole('button', { name: 'Elsewhere' }), add('div', 'menuitem'), add('input'), frame()];
    title.focus();
    expect(document.activeElement).toBe(title);
    fireEvent.pointerEnter(frame());
    expect(document.activeElement).toBe(document.body);
    for (const el of kept) {
      el.focus();
      fireEvent.pointerEnter(frame());
      expect(document.activeElement).toBe(el);
    }
    for (const el of [title, kept[1]!, kept[2]!]) el.remove();
  });

  describe('a note made while another one stands in the frame', () => {
    const OLD = '0f0e0d0c0b0a090807060504', NEW = '1f1e1d1c1b1a191817161514';
    const moved = vi.fn();
    const at = (id: string, focus: boolean) => (
      <>
        <button type="button">Elsewhere</button>
        <NoteFrame src={SRC.replace(OLD, id)} title="Q4 plan" tabUrl={SRC} nodeId={id} focus={focus} onMoved={moved} />
      </>
    );
    const says = (nodeId: string, kind: string | null = 'page') => act(() => {
      window.dispatchEvent(new MessageEvent('message', { source: frame().contentWindow, origin: new URL(SRC).origin, data: { type: 'hoody.notes.head', v: 1, can: ['show'], nodeId, kind, doors: [], comments: 0 } }));
    });
    afterEach(() => { vi.restoreAllMocks(); });
    // The notes that Notes was told to put its cursor into: without that, the keys reach the frame and no text.
    let cursorIn: unknown[];
    let shown: unknown[];
    const stands = () => {
      cursorIn = [];
      shown = [];
      moved.mockClear();
      // happy-dom gives a frame that loads nothing no window; a browser's frame always has one.
      const postMessage = (m: Record<string, unknown>) => { if (m.type === 'hoody.notes.show') (m.focus === true ? cursorIn : shown).push(m.nodeId); };
      vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockReturnValue({ postMessage } as never);
      const page = render(at(OLD, false));
      fireEvent.load(frame());
      says(OLD);
      expect(document.activeElement).not.toBe(frame());
      return page;
    };

    it('the frame takes focus when Notes shows the new note, not before, and not again when the person comes back to it', () => {
      const page = stands(), first = frame();
      page.rerender(at(NEW, true));
      expect(document.activeElement).not.toBe(first);
      expect(cursorIn).toEqual([]);
      says(NEW);
      expect(frame(), 'the same frame').toBe(first);
      expect(document.activeElement).toBe(first);
      says(NEW); // Notes answers the cursor with its head once more
      expect(cursorIn).toEqual([NEW]);
      first.blur();
      page.rerender(at(OLD, false));
      says(OLD);
      page.rerender(at(NEW, true));
      says(NEW);
      expect(document.activeElement).not.toBe(first);
      expect(cursorIn).toEqual([NEW]);
    });

    it.each(['pointerDown', 'keyDown'] as const)('after a %s anywhere it does not', (how) => {
      const page = stands();
      page.rerender(at(NEW, true));
      fireEvent[how](screen.getByRole('button', { name: 'Elsewhere' }), how === 'keyDown' ? { key: 'Tab' } : {});
      says(NEW);
      expect(document.activeElement).not.toBe(frame());
    });

    it('another note picked from the list: the frame never takes focus', () => {
      const page = stands();
      page.rerender(at(NEW, false));
      says(NEW);
      expect(document.activeElement).not.toBe(frame());
    });

    it('back to the note the frame was opened with: Notes is told to show it, also before it has answered for the one between', () => {
      const page = stands(), first = frame();
      page.rerender(at(NEW, false));
      says(NEW);
      page.rerender(at(OLD, false));
      expect(shown).toEqual([NEW, OLD]);
      says(OLD);
      page.rerender(at(NEW, false));
      page.rerender(at(OLD, false));
      expect(shown).toEqual([NEW, OLD, NEW, OLD]);
      expect(frame(), 'the same frame').toBe(first);
    });

    it('pressed faster than Notes answers: no late answer counts as a link, and a real one still does', () => {
      const page = stands();
      for (const id of [NEW, OLD, NEW]) page.rerender(at(id, false));
      for (const id of [NEW, OLD, NEW]) { says(id, null); says(id); }
      expect(shown).toEqual([NEW, OLD, NEW]);
      expect(moved).not.toHaveBeenCalled();
      says(OLD);
      expect(moved.mock.calls).toEqual([[OLD]]);
    });

    it('a show that got no answer is over with the next one that did: links count again', () => {
      const page = stands(), LAST = '2f2e2d2c2b2a292827262524';
      page.rerender(at(NEW, false));
      page.rerender(at(LAST, false));
      says(LAST, null);
      says(LAST);
      says(OLD);
      expect(moved.mock.calls).toEqual([[OLD]]);
    });

    it('back to it from a note reached by a link, in a Notes that shows nothing by word: the note is loaded anew', () => {
      const page = stands(), first = frame();
      const moved = (can: string[]) => act(() => {
        window.dispatchEvent(new MessageEvent('message', { source: frame().contentWindow, origin: new URL(SRC).origin, data: { type: 'hoody.notes.head', v: 1, can, nodeId: NEW, kind: 'page', doors: [], comments: 0 } }));
      });
      moved([]);
      page.rerender(at(NEW, false));
      expect(frame(), 'it shows that note already').toBe(first);
      page.rerender(at(OLD, false));
      expect(shown).toEqual([]);
      expect(frame()).not.toBe(first);
      expect(frame().src).toContain(OLD);
    });

    it('a Notes that cannot show another note loads anew, and takes focus then', () => {
      const page = render(at(OLD, false));
      fireEvent.load(frame());
      page.rerender(at(NEW, true));
      fireEvent.load(frame());
      expect(document.activeElement).toBe(frame());
    });

    it('such a Notes, back to the first note: that one is loaded', () => {
      const page = render(at(OLD, false));
      page.rerender(at(NEW, false));
      expect(frame().src).toContain(NEW);
      page.rerender(at(OLD, false));
      expect(frame().src).toContain(OLD);
    });
  });

  it('any other note: the frame never takes focus', () => {
    show(false);
    fireEvent.load(frame());
    expect(document.activeElement).not.toBe(frame());
  });
});
