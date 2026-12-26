// A press on the box around a text field, beside its text: the text gets the focus. What a real browser does with the caret and a drag
// is measured in activity.box.spec.ts.
import { render } from '@app/testing';
import { fireEvent, screen } from '@testing-library/react';
import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { describe, expect, it, vi } from 'vitest';
import { TextField } from './fields';
import { OWN_WORDS, framePress } from './framePress';

function Box({ off, onAct }: { off?: boolean; onAct?: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  return (
    <div data-testid="box" {...framePress(ref)}>
      <p data-testid="note"><span {...OWN_WORDS}>a note</span></p>
      <textarea ref={ref} aria-label="Message" defaultValue="two words" disabled={off} />
      <div data-testid="row"><button type="button" onClick={onAct}><span>Send</span></button></div>
      {createPortal(<div data-testid="menu">opened from the box</div>, document.body)}
    </div>
  );
}

const field = () => screen.getByRole<HTMLTextAreaElement>('textbox');
/** The press as a mouse gives it; false: the box took it, so the browser does not move the focus. */
const press = (el: Element) => { const own = fireEvent.mouseDown(el, { button: 0, clientY: 5 }); fireEvent.mouseUp(el); fireEvent.click(el); return own; };

describe('a press on the box of a field', () => {
  for (const where of ['box', 'row']) {
    it(`on the ${where}: the text has the focus and the caret stands at its end`, () => {
      render(<Box />);
      expect(press(screen.getByTestId(where))).toBe(false);
      expect(document.activeElement).toBe(field());
      expect([field().selectionStart, field().selectionEnd]).toEqual([9, 9]);
    });
  }

  it('on words of their own (a note) is left to the browser, so they can be selected; beside them it is the field\'s', () => {
    render(<Box />);
    expect(press(screen.getByText('a note'))).toBe(true);
    expect(document.activeElement).not.toBe(field());
    press(screen.getByTestId('note'));
    expect(document.activeElement).toBe(field());
  });

  it('a click that ends a selection dragged out of a note leaves the selection', () => {
    render(<Box />);
    document.getSelection()!.selectAllChildren(screen.getByText('a note'));
    fireEvent.click(screen.getByTestId('box'));
    expect(document.activeElement).not.toBe(field());
    expect(document.getSelection()!.toString()).toBe('a note');
    document.getSelection()!.removeAllRanges();
  });

  it('above the text the caret stays where it was', () => {
    render(<Box />);
    field().setSelectionRange(3, 3);
    vi.spyOn(field(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 40, 200, 40));
    press(screen.getByTestId('note'));
    expect(document.activeElement).toBe(field());
    expect(field().selectionStart).toBe(3);
  });

  it('on a button in the box is the button\'s alone', () => {
    const onAct = vi.fn();
    render(<Box onAct={onAct} />);
    expect(press(screen.getByText('Send'))).toBe(true);
    expect(onAct).toHaveBeenCalledTimes(1);
    expect(document.activeElement).not.toBe(field());
  });

  it('on the text itself is left to the browser: its caret, a drag that selects', () => {
    render(<Box />);
    expect(fireEvent.mouseDown(field(), { button: 0 })).toBe(true);
  });

  it('in a menu opened from the box, which is drawn elsewhere, does nothing', () => {
    render(<Box />);
    expect(press(screen.getByTestId('menu'))).toBe(true);
    expect(document.activeElement).not.toBe(field());
  });

  it('with the other mouse button does nothing, and neither does a field that is off', () => {
    const { rerender } = render(<Box />);
    expect(fireEvent.mouseDown(screen.getByTestId('row'), { button: 2 })).toBe(true);
    rerender(<Box off />);
    expect(press(screen.getByTestId('row'))).toBe(true);
    expect(document.activeElement).not.toBe(field());
  });

  it('a tap that comes as a click alone (Safari on a phone) works, and a click after a selection leaves the selection', () => {
    render(<Box />);
    fireEvent.click(screen.getByTestId('row'));
    expect(document.activeElement).toBe(field());
    field().setSelectionRange(0, 3);
    fireEvent.click(screen.getByTestId('row'));
    expect([field().selectionStart, field().selectionEnd]).toEqual([0, 3]);
  });

  it('a kit field with words at its end takes a press on them', () => {
    render(<TextField label="Address" value="ada" onChange={() => undefined} suffix="@hoody.email" />);
    press(screen.getByText('@hoody.email'));
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
  });
});
