// HoverCard: the one rule of every card. It opens after a rest, stays while the pointer or the focus is in it, goes at the first
// scroll, Escape or press, and takes nothing from the page: no Tab stop, no press, no key that belongs to something else.
// drawn: every case needs a made-up clock, pointer and place on the page, which would change the cases of another file
import { act, fireEvent, render, screen } from '@testing-library/react';
import { Activity } from 'react';
import { Dialog, Modal, ModalOverlay } from 'react-aria-components';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setProxyDomain, proxyDomain } from '@core/hosts';
import { Link, TextButton } from '../controls/Link';
import { HoverCard, HoverCardBody } from './HoverCard';

const REST = 400;
const LEAVE = 250;
const tick = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
const card = () => document.querySelector<HTMLElement>('[data-hover-card]');

// The test page has no layout and no pointer: the words get a place on the page, and `:hover` follows the pointer events below.
let under: Element | null = null;
let shift = 0;
const matches = Element.prototype.matches;
const enter = (el: Element, x = 10) => {
  under = el;
  fireEvent.pointerEnter(el, { pointerType: 'mouse', clientX: x, clientY: 10 });
  fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: x, clientY: 10 });
};
const leave = (el: Element) => {
  under = null;
  fireEvent.pointerLeave(el, { pointerType: 'mouse' });
};
const wordsOf = (el: Element) => el.closest('span')!;
/** The keyboard brings the focus here. */
const focus = (el: HTMLElement) => act(() => {
  fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Tab' });
  el.focus();
});

const before = proxyDomain();
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame'] });
  under = null;
  shift = 0;
  vi.spyOn(Element.prototype, 'matches').mockImplementation(function on(this: Element, q: string) {
    return q === ':hover' ? under !== null && this.contains(under) : matches.call(this, q);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100 + shift, 60, 20));
});
afterEach(() => {
  act(() => { vi.runOnlyPendingTimers(); });
  vi.useRealTimers();
  vi.restoreAllMocks();
  setProxyDomain(before);
});

const Name = ({ name = 'stork', drawn }: { name?: string; drawn?: () => void }) => (
  <HoverCard card={() => { drawn?.(); return <HoverCardBody title={name} facts={[{ label: 'Computer', value: 'atlas' }]} />; }}><b>{name}</b></HoverCard>
);
const Address = ({ name = 'files', onPress }: { name?: string; onPress?: () => void }) => (
  <>
    <HoverCard describedBy={`${name}-says`} card={() => <HoverCardBody title={name} facts={[{ label: 'Server', value: 'sg-2' }]} />}>
      <TextButton onPress={onPress}>{name}</TextButton>
    </HoverCard>
    <span id={`${name}-says`} hidden>Server sg-2</span>
  </>
);
const word = (name = 'stork') => wordsOf(screen.getByText(name, { selector: 'b' }));
const button = (name = 'files') => screen.getByRole('button', { name });

describe('it opens after a short rest', () => {
  it('and draws nothing of the card before', () => {
    const drawn = vi.fn();
    render(<Name drawn={drawn} />);
    enter(word());
    tick(REST - 1);
    expect(card()).toBeNull();
    expect(drawn).not.toHaveBeenCalled();
    tick(1);
    expect(card()).toHaveTextContent('atlas');
  });

  it('a pointer on its way across never opens it; a tremble of the hand is no move', () => {
    render(<Name />);
    enter(word(), 10);
    tick(REST - 100);
    fireEvent.pointerMove(word(), { pointerType: 'mouse', clientX: 30, clientY: 10 });
    tick(REST - 100);
    expect(card()).toBeNull();
    fireEvent.pointerMove(word(), { pointerType: 'mouse', clientX: 31, clientY: 10 });
    tick(100);
    expect(card()).not.toBeNull();
  });

  it('gone again before the rest is over: no card', () => {
    render(<Name />);
    enter(word());
    tick(REST - 1);
    leave(word());
    tick(REST * 2);
    expect(card()).toBeNull();
  });

  it('for the keyboard too, on the link or button in the words', () => {
    render(<Address />);
    focus(button());
    expect(card()).toBeNull();
    tick(REST);
    expect(card()).toHaveTextContent('sg-2');
    expect(document.activeElement).toBe(button());
  });
});

describe('it stays while the pointer or the focus is in it', () => {
  it('the pointer can cross the gap into the card, and it goes a moment after the pointer left both', () => {
    render(<Name />);
    enter(word());
    tick(REST);
    leave(word());
    tick(LEAVE - 1);
    under = card();
    fireEvent.pointerEnter(card()!, { pointerType: 'mouse' });
    tick(LEAVE * 10);
    expect(card()).not.toBeNull();
    leave(card()!);
    tick(LEAVE);
    expect(card()).toBeNull();
  });

  it('back on the words in time, without a further move, the card stays', () => {
    render(<Name />);
    enter(word());
    tick(REST);
    leave(word());
    tick(LEAVE - 1);
    under = word();
    fireEvent.pointerEnter(word(), { pointerType: 'mouse' });
    tick(LEAVE * 10);
    expect(card()).not.toBeNull();
  });

  it('a pointer that passes over other words leaves the card of the focused button where it is', () => {
    render(<><Address /><Name name="heron" /></>);
    focus(button());
    tick(REST);
    enter(word('heron'));
    tick(REST * 2);
    expect(card()).toHaveTextContent('sg-2');
    leave(word('heron'));
    tick(LEAVE * 2);
    expect(card()).toHaveTextContent('sg-2');
  });

  it('a pointer that comes to the focused button and leaves it again does not close its card', () => {
    render(<Address />);
    focus(button());
    tick(REST);
    enter(wordsOf(button()));
    leave(wordsOf(button()));
    tick(LEAVE * 2);
    expect(card()).not.toBeNull();
  });

  it('the focus takes the place of a card under the pointer, so only one stands', () => {
    render(<><Name name="heron" /><Address /></>);
    enter(word('heron'));
    tick(REST);
    focus(button());
    tick(REST);
    expect(document.querySelectorAll('[data-hover-card]')).toHaveLength(1);
    expect(card()).toHaveTextContent('sg-2');
  });

  it('goes as the focus goes on', () => {
    render(<><Address /><button type="button">next</button></>);
    focus(button());
    tick(REST);
    focus(button('next'));
    expect(card()).toBeNull();
  });

  it('goes when its words move away under it, and when they are gone', () => {
    const { rerender } = render(<Name />);
    enter(word());
    tick(REST);
    tick(40);
    expect(card()).not.toBeNull();
    shift = 30;
    tick(40);
    expect(card()).toBeNull();
    leave(word());
    enter(word());
    tick(REST);
    expect(card()).not.toBeNull();
    rerender(<p>other words</p>);
    expect(card()).toBeNull();
  });
});

describe('it goes at the first scroll, Escape or press, and does not come back in the same visit', () => {
  const gone = (el: Element) => {
    expect(card()).toBeNull();
    fireEvent.pointerMove(el, { pointerType: 'mouse', clientX: 60, clientY: 10 });
    tick(REST * 2);
    expect(card()).toBeNull();
  };

  it('a scroll closes it, and one while it still waits leaves it shut', () => {
    render(<Name />);
    enter(word());
    tick(REST);
    fireEvent.scroll(document.body);
    gone(word());
    leave(word());
    enter(word());
    tick(REST - 1);
    fireEvent.scroll(document.body);
    tick(REST * 2);
    gone(word());
  });

  it('the scroll that brings a focused button into view does not cost its card: the rest is counted from its end', () => {
    render(<Address />);
    focus(button());
    for (let i = 0; i < 5; i++) { tick(REST - 100); fireEvent.scroll(document.body); }
    tick(REST - 1);
    expect(card()).toBeNull();
    tick(1);
    expect(card()).toHaveTextContent('sg-2');
  });

  it('a scroll closes the card of a focused button too', () => {
    render(<Address />);
    focus(button());
    tick(REST);
    fireEvent.scroll(document.body);
    tick(REST * 2);
    expect(card()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('Escape closes the card alone, and one while it still waits leaves it shut and goes on to what it was meant for', () => {
    const behind = vi.fn();
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stands for the pane that closes on Escape
    render(<div onKeyDown={behind}><input aria-label="words" /><Name /></div>);
    const field = screen.getByLabelText('words');
    focus(field);
    enter(word());
    tick(REST);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(behind).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(field);
    gone(word());
    leave(word());
    enter(word());
    tick(REST - 1);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(behind).toHaveBeenCalledTimes(1);
    gone(word());
  });

  it('after Escape on a focused button a pointer that comes anew opens it again', () => {
    render(<Address />);
    focus(button());
    tick(REST);
    fireEvent.keyDown(button(), { key: 'Escape' });
    tick(REST * 2);
    expect(card()).toBeNull();
    enter(wordsOf(button()));
    tick(REST);
    expect(card()).not.toBeNull();
  });

  it.each(['dialog', 'menu', 'listbox'])('with the keyboard in an open %s the first Escape closes the card alone, the second is the layer\'s', (role) => {
    const layer = vi.fn();
    render(<><div role={role} onKeyDown={layer} tabIndex={-1}><button type="button">in it</button></div><Name /></>);
    focus(button('in it'));
    enter(word());
    tick(REST);
    fireEvent.keyDown(button('in it'), { key: 'Escape' });
    expect(card()).toBeNull();
    expect(layer).not.toHaveBeenCalled();
    fireEvent.keyDown(button('in it'), { key: 'Escape' });
    expect(layer).toHaveBeenCalledTimes(1);
  });

  it('in a real dialog of the kit\'s kind too', () => {
    const change = vi.fn();
    render(<ModalOverlay isOpen onOpenChange={change}><Modal><Dialog aria-label="Archive"><button type="button">in it</button><Name /></Dialog></Modal></ModalOverlay>);
    const inIt = screen.getByRole('button', { name: 'in it' });
    act(() => { inIt.focus(); });
    enter(document.querySelector('[role="dialog"] b')!.parentElement!);
    tick(REST);
    expect(card()).not.toBeNull();
    fireEvent.keyDown(inIt, { key: 'Escape' });
    expect(card()).toBeNull();
    expect(change).not.toHaveBeenCalled();
    fireEvent.keyDown(inIt, { key: 'Escape' });
    expect(change).toHaveBeenCalledWith(false);
  });

  it('while a word is being composed no key is the card\'s', () => {
    const behind = vi.fn();
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- stands for what hears the field's keys
    render(<div onKeyDown={behind}><input aria-label="words" /><Name /></div>);
    const field = screen.getByLabelText('words');
    focus(field);
    enter(word());
    tick(REST);
    fireEvent.keyDown(field, { key: 'Escape', isComposing: true });
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field, { key: 'Escape', keyCode: 229 });
    expect(behind).toHaveBeenCalledTimes(3);
    expect(card()).not.toBeNull();
  });

  it('a press on the kit\'s own button does what the button does, and the card is gone', () => {
    const onPress = vi.fn();
    render(<Address onPress={onPress} />);
    enter(button());
    tick(REST);
    expect(card()).not.toBeNull();
    fireEvent.pointerDown(button(), { pointerType: 'mouse', button: 0 });
    expect(card()).toBeNull();
    fireEvent.pointerUp(button(), { pointerType: 'mouse', button: 0 });
    fireEvent.click(button(), { detail: 1 });
    expect(onPress).toHaveBeenCalledTimes(1);
    gone(button());
  });

  it.each(['Enter', ' '])('the key "%s" on it does the same', (key) => {
    const onPress = vi.fn();
    render(<Address onPress={onPress} />);
    focus(button());
    tick(REST);
    fireEvent.keyDown(button(), { key });
    expect(card()).toBeNull();
    fireEvent.keyUp(button(), { key });
    expect(onPress).toHaveBeenCalledTimes(1);
    tick(REST * 2);
    expect(card()).toBeNull();
  });

  it('a press on a link whose address is hidden closes its card too', () => {
    const domain = 'computers.cloud.test';
    setProxyDomain(domain);
    vi.spyOn(window, 'open').mockReturnValue(null);
    const href = `https://${'a'.repeat(24)}-${'b'.repeat(24)}-files-1.sg-2.${domain}/`;
    render(<HoverCard describedBy="says" card={() => <HoverCardBody title="Files" />}><Link href={href}>the shop files</Link></HoverCard>);
    const link = screen.getByText(/the shop files/).closest<HTMLElement>('a, button')!;
    expect(link.outerHTML).not.toMatch(/[ab]{24}/);
    expect(link.getAttribute('aria-describedby')).toContain('says');
    enter(link);
    tick(REST);
    expect(card()).not.toBeNull();
    fireEvent.pointerDown(link, { pointerType: 'mouse', button: 0 });
    gone(link);
  });
});

describe('it stands where it covers nothing a person may want to press', () => {
  /** Every element keeps the words' place but the ones named here. */
  const at = (places: Record<string, DOMRect>) => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function box(this: Element) {
      return places[this.getAttribute('data-at') ?? ''] ?? new DOMRect(100, 100, 60, 20);
    });
  };

  it('beside the words where that is clear, else under them, else not at all', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80);
    const { rerender } = render(<Name />);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '171px', top: '100px', visibility: 'visible' });
    leave(word());
    tick(LEAVE);
    at({ beside: new DOMRect(180, 100, 40, 20) });
    rerender(<><Name /><button type="button" data-at="beside">Copy</button></>);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '100px', top: '131px' });
    leave(word());
    tick(LEAVE);
    at({ beside: new DOMRect(0, 0, 1024, 768) });
    enter(word());
    tick(REST);
    expect(card()).toBeNull();
  });

  it('over a short table it has the window, and it stands past the three dots of its name', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(220);
    at({ rows: new DOMRect(90, 90, 600, 60), dots: new DOMRect(164, 100, 24, 20) });
    const table = (over: boolean) => (
      <div data-at="rows" style={{ overflowY: 'auto' }}>
        <HoverCard over={over} card={() => <HoverCardBody title="stork" />}><b>stork</b></HoverCard>
        <button type="button" data-thing-dots="" data-at="dots">Actions</button>
      </div>
    );
    const { rerender } = render(table(false));
    enter(word());
    tick(REST);
    expect(card(), 'no room in the rows').toBeNull();
    leave(word());
    tick(LEAVE);
    rerender(table(true));
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '199px', top: '100px', visibility: 'visible' });
  });

  it('a card that grows is placed anew, off the controls near it, and goes where no place is left', () => {
    let grew = () => {};
    vi.stubGlobal('ResizeObserver', class {
      constructor(cb: () => void) { grew = () => act(cb); }
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    let height = 80;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => height);
    // Copy stands right of the card's place, further down.
    at({ copy: new DOMRect(200, 190, 24, 20) });
    render(<><Name /><button type="button" data-at="copy">Copy</button></>);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '171px', top: '100px' });
    height = 110;
    grew();
    expect(card()).toHaveStyle({ left: '171px', top: '80px' });
    height = 900;
    grew();
    expect(card()).toBeNull();
    vi.unstubAllGlobals();
  });

  it('a control nobody can see now is no control near it', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80);
    at({ beside: new DOMRect(180, 100, 40, 20) });
    render(<><Name /><div ref={(row) => { if (row) row.checkVisibility = () => false; }}><button type="button" data-at="beside">Archive</button></div></>);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '171px', top: '100px' });
  });

  it('the link beside it that has a card of its own is a control near it', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80);
    at({ beside: new DOMRect(180, 100, 40, 20) });
    // As a browser answers for a holder without a box: never visible.
    const boxless = (el: HTMLElement | null) => { if (el) el.checkVisibility = () => false; };
    render(<div><Name /><span ref={boxless} style={{ display: 'contents' }}><a href="#second" data-at="beside">Second</a></span></div>);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '100px', top: '131px' });
  });

  it('a text for a screen reader alone does not count as part of the words', () => {
    // Its text runs far to the right, clipped to nothing: measured by its letters the words would be that wide.
    vi.spyOn(Range.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(100, 100, 5000, 20));
    render(<Name />);
    enter(word());
    tick(REST);
    expect(card()).toHaveStyle({ left: '171px' });
  });
});

describe('in a drawer or a dialog', () => {
  it('a press in the card is no press outside: the dialog stays open, and so does the card', () => {
    const change = vi.fn();
    render(<ModalOverlay isOpen isDismissable onOpenChange={change}><Modal><Dialog aria-label="Archive"><Name /></Dialog></Modal></ModalOverlay>);
    const words = document.querySelector('[role="dialog"] b')!.parentElement!;
    enter(words);
    tick(REST);
    expect(card()).not.toBeNull();
    expect(card()!.hasAttribute('inert')).toBe(false);
    fireEvent.pointerDown(card()!, { pointerType: 'mouse', button: 0 });
    fireEvent.pointerUp(card()!, { pointerType: 'mouse', button: 0 });
    fireEvent.click(card()!, { detail: 1 });
    expect(change).not.toHaveBeenCalled();
    expect(card()).not.toBeNull();
  });
});

describe('it takes nothing from the page', () => {
  it('a finger opens none, whether it lifts or is cancelled, and the press stays the button\'s', () => {
    const onPress = vi.fn();
    render(<Address onPress={onPress} />);
    for (const end of ['pointerUp', 'pointerCancel'] as const) {
      fireEvent.pointerEnter(button(), { pointerType: 'touch' });
      fireEvent.pointerMove(button(), { pointerType: 'touch', clientX: 10, clientY: 10 });
      fireEvent.pointerDown(button(), { pointerType: 'touch', button: 0 });
      fireEvent[end](button(), { pointerType: 'touch', button: 0 });
      fireEvent.pointerLeave(button(), { pointerType: 'touch' });
      tick(REST * 2);
      expect(card()).toBeNull();
    }
    // The press gave the button the focus: that is no keyboard's focus, however the browser draws it.
    act(() => { button().blur(); });
    fireEvent.pointerDown(document.body, { pointerType: 'touch' });
    act(() => { button().focus(); });
    tick(REST * 2);
    expect(card()).toBeNull();
    // After a cancelled touch a mouse opens the card as ever.
    enter(button());
    tick(REST);
    expect(card()).not.toBeNull();
  });

  it('words take no Tab stop and no role for it', () => {
    const { container } = render(<Name />);
    expect(container.querySelector('[tabindex], [role], button, a')).toBeNull();
  });

  it('the card is hidden from a screen reader; the button is described from the start, beside what already describes it', () => {
    const { rerender } = render(<Address />);
    expect(button()).toHaveAccessibleDescription('Server sg-2');
    rerender(<Address onPress={() => undefined} />);
    expect(button().getAttribute('aria-describedby')?.split(' ').filter((id) => id === 'files-says')).toHaveLength(1);
    focus(button());
    tick(REST);
    expect(card()).toHaveAttribute('aria-hidden', 'true');
    expect(card()!.querySelector('button, a, input, [tabindex]')).toBeNull();
    expect(button()).toHaveAccessibleDescription('Server sg-2');
  });
});

describe('words that are a part of a control', () => {
  const Row = ({ onPress, front = false }: { onPress?: () => void; front?: boolean }) => {
    const words = <HoverCard within describedBy="box-says" card={() => <HoverCardBody title="ada@hoody.email" />}><b>ada</b></HoverCard>;
    return <>
      {front ? <div><button type="button" data-front="" aria-label="Letter" onClick={onPress} /><p>{words}</p></div> : <button type="button" onClick={onPress}>Letter {words}</button>}
      <span id="box-says" hidden>ada@hoody.email</span>
    </>;
  };
  const row = () => screen.getByRole('button', { name: /Letter/ });

  it.each([['the row around them', false], ['the control laid over their tile', true]])('open their card with the focus of %s, which is described by it', (_, front) => {
    render(<Row front={front} />);
    expect(row()).toHaveAccessibleDescription('ada@hoody.email');
    focus(row());
    tick(REST);
    expect(card()).toHaveTextContent('ada@hoody.email');
    act(() => row().blur());
    expect(card()).toBeNull();
  });

  it('the pointer opens it at the words alone, and a press in the card is no press on the row', () => {
    const pressed = vi.fn();
    render(<Row onPress={pressed} />);
    enter(row());
    tick(REST);
    expect(card()).toBeNull();
    enter(word('ada'));
    tick(REST);
    fireEvent.click(card()!);
    expect(pressed).not.toHaveBeenCalled();
    fireEvent.click(row());
    expect(pressed).toHaveBeenCalledTimes(1);
  });

  it('a row that loses the words is no longer described by their text, and keeps what else describes it', () => {
    const Mail = ({ box }: { box: boolean }) => <><button type="button" aria-describedby="own">Letter {box && <HoverCard within describedBy="box-says" card={() => null}><b>ada</b></HoverCard>}</button><span id="own">Unread</span></>;
    const { rerender } = render(<Mail box />);
    expect(row()).toHaveAttribute('aria-describedby', 'own box-says');
    rerender(<Mail box={false} />);
    expect(row()).toHaveAttribute('aria-describedby', 'own');
  });

  it('in a table whose rows take the focus, the row opens it', () => {
    render(<table><tbody><tr tabIndex={0} data-testid="line"><td><HoverCard within card={() => <HoverCardBody title="atlas" />}><b>atlas</b></HoverCard></td></tr></tbody></table>);
    focus(screen.getByTestId('line'));
    tick(REST);
    expect(card()).toHaveTextContent('atlas');
  });
});

it('a page that was left with a card open comes back without it', () => {
  const at = (mode: 'visible' | 'hidden') => <Activity mode={mode}><HoverCard card={() => <HoverCardBody title="atlas" />}><b>atlas</b></HoverCard></Activity>;
  const { rerender } = render(at('visible'));
  enter(wordsOf(screen.getByText('atlas')));
  tick(REST);
  expect(card()).toHaveTextContent('atlas');
  rerender(at('hidden'));
  rerender(at('visible'));
  expect(card()).toBeNull();
});

describe('HoverCardBody', () => {
  it('says the name, the state, what it is for, what it does and the facts, and leaves out what is not known', () => {
    const { container } = render(<HoverCardBody title="chief" status={<i>Working</i>} about="Looks after the shop" now="Working on: the menu" facts={[null, { label: 'Computer', value: 'atlas', note: 'Singapore' }]} />);
    expect([...container.querySelectorAll('p, dt, dd')].map((x) => x.textContent)).toEqual(['chief', 'Looks after the shop', 'Working on: the menu', 'Computer', 'atlasSingapore']);
    expect(container).toHaveTextContent('chiefWorking');
  });

  it('with a name alone it is one line', () => {
    const { container } = render(<HoverCardBody title="Saturday" />);
    expect(container.querySelector('dl')).toBeNull();
    expect(container.textContent).toBe('Saturday');
  });
});
