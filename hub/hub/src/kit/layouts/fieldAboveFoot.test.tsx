// drawn: which box scrolls and which footer belongs to the field is read from the drawn page, with its focus, sizes and listeners
import { createMemoryHistory,createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FormSection } from '../forms/FormSection';
import { Drawer } from '../overlays/Drawer';
import { Dialog } from '../overlays/Dialog';
import { DetailPage, SettingsPage, WizardPage } from './Layouts';
import { ListDetailPage } from './ListDetailPage';
import { fieldShift, useFieldAboveFoot } from './fieldAboveFoot';

afterEach(() => vi.unstubAllGlobals());

function Form() {
  const ref = useFieldAboveFoot();
  return <section><textarea /><footer ref={ref} style={{ position: 'sticky' }}><input /></footer></section>;
}

function places(box: HTMLElement, field: HTMLElement, foot: HTMLElement) {
  let y = 250;
  let end = 260;
  let height = 320;
  box.style.setProperty('--sp-2', '8px');
  foot.style.position = 'sticky';
  box.getBoundingClientRect = () => new DOMRect(0, 0, 320, height);
  field.getBoundingClientRect = vi.fn(() => new DOMRect(0, y - box.scrollTop, 200, 40));
  foot.getBoundingClientRect = () => new DOMRect(0, end, 320, 60);
  const move = vi.fn(({ top }: ScrollToOptions) => { box.scrollTop = top!; });
  Object.assign(box, { scrollTo: move });
  return { move, rows: () => { y += 90; }, grow: () => { end -= 60; }, lower: () => { height = 200; } };
}

function setup() {
  const callbacks = new Map<Element, () => void>();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: () => void) {}
    observe(el: Element) { callbacks.set(el, this.notify); }
    disconnect() { callbacks.clear(); }
  });
  const { container } = render(<div style={{ overflowY: 'auto' }}><main><Form /></main></div>);
  const box = container.firstElementChild as HTMLElement;
  const field = box.querySelector('textarea')!;
  const foot = box.querySelector('footer')!;
  return { box, foot, field, resize: (el: Element) => callbacks.get(el)?.(), ...places(box, field, foot) };
}

it('opening follows rows that grow after focus', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.rows();
  f.resize(f.foot.parentElement!);
  expect(f.box.scrollTop).toBe(128);
});

it('Tab reveals the whole field before paint and leaves it there', () => {
  const f = setup();
  fireEvent.keyDown(document, { key: 'Tab' });
  f.field.focus();
  f.resize(f.field);
  expect(f.move).toHaveBeenCalledWith({ top: 38, behavior: 'instant' });
  f.resize(f.box);
  expect(f.move).toHaveBeenCalledTimes(1);
});

it('a press can drag until release and moves once', () => {
  const f = setup();
  fireEvent.pointerDown(f.field);
  f.field.focus();
  f.resize(f.field);
  f.resize(f.box);
  expect(f.move).not.toHaveBeenCalled();
  fireEvent.pointerUp(document);
  expect(f.move).toHaveBeenCalledTimes(1);
});

it('typing reads once and only moves when covered', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.rows();
  vi.mocked(f.field.getBoundingClientRect).mockClear();
  fireEvent.input(f.field);
  expect(f.field.getBoundingClientRect).toHaveBeenCalledTimes(1);
  expect(f.box.scrollTop).toBe(128);
  fireEvent.input(f.field);
  expect(f.move).toHaveBeenCalledTimes(2);
});

it('a taller footer leaves the field clear', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.grow();
  f.resize(f.foot);
  expect(f.box.scrollTop).toBe(98);
});

it('a shorter box clips the available room', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.lower();
  f.resize(f.box);
  expect(f.box.scrollTop).toBe(98);
});

it('scrolling away suspends resize until typing', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.wheel(f.field);
  f.box.scrollTop = 0;
  fireEvent.scroll(f.box);
  f.grow();
  f.resize(f.foot);
  expect(f.box.scrollTop).toBe(0);
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(98);
});

it('a field taller than the room reveals the caret or its first lines', () => {
  const tall = { top: -100, bottom: 400 };
  expect(fieldShift(tall, 40, 250, { top: 240, bottom: 260 })).toBe(10);
  expect(fieldShift(tall, 40, 250)).toBe(-140);
  expect(fieldShift(tall, 40, 250, { top: 50, bottom: 70 })).toBe(0);
});

it('the footer’s own input never pulls the form', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  const own = f.foot.querySelector('input')!;
  own.getBoundingClientRect = () => new DOMRect(0, 280, 80, 30);
  own.focus();
  fireEvent.input(own);
  f.resize(f.foot);
  expect(f.move).toHaveBeenCalledTimes(1);
});

it('scroll padding keeps the field below a sticky header and tabs', () => {
  const f = setup();
  f.box.style.scrollPaddingBlockStart = '70px';
  f.box.scrollTop = 210;
  f.field.focus();
  f.resize(f.field);
  expect(f.box.scrollTop).toBe(172);
});

it('composition and open lists hold still', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.rows();
  fireEvent.compositionStart(f.field);
  fireEvent.input(f.field, { isComposing: true });
  f.resize(f.box);
  expect(f.box.scrollTop).toBe(38);
  fireEvent.compositionEnd(f.field);
  f.field.setAttribute('aria-expanded', 'true');
  f.rows();
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(128);
});

const header = { title: 'Edit' };
const field = <input data-testid="field" />;
const save = <span data-testid="save">Save</span>;
const parts = {
  Drawer: <Drawer placement="inline" resizeKey="field-foot-inline" title="Edit" isOpen onOpenChange={() => {}} footer={save}>{field}</Drawer>,
  WizardPage: <WizardPage variant="flow" header={header} steps={[{ id: 'a', label: 'A' }]} current={0} footer={save}>{field}</WizardPage>,
  DetailPage: <DetailPage header={header} footer={save}>{field}</DetailPage>,
  SettingsPage: <SettingsPage header={header} sections={[{ id: 'a', title: 'A', content: field }]} footer={save} />,
  ListDetailPage: <ListDetailPage header={header} list={null} detail={field} detailFooter={save} />,
  FormSection: <div role="dialog">{field}<FormSection kind="summary">{save}</FormSection></div>,
};

for (const [name, part] of Object.entries(parts)) {
  it(`${name} keeps its field clear of its own footer`, async () => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <div style={{ overflowY: 'auto' }} data-testid="box">{part}</div> }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const input = screen.getByTestId('field');
    const parent = screen.getByTestId('save').parentElement!;
    const foot = parent.closest<HTMLElement>('footer, [data-form-section=summary]') ?? parent;
    const box = screen.getByTestId('box');
    places(box, input, foot);
    act(() => { input.blur(); input.focus(); });
    fireEvent.resize(window);
    expect(box.scrollTop).toBe(38);
  });
}

it('mailbox sections without a common Save keep clear of the phone bar', async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => (
      <div style={{ overflowY: 'auto', scrollPaddingBlockEnd: '60px' }} data-testid="box">
        <SettingsPage nav="strip" header={header} sections={[{ id: 'a', title: 'A', content: field }]} />
      </div>
    ) }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  const box = screen.getByTestId('box');
  box.style.setProperty('--sp-2', '8px');
  box.getBoundingClientRect = () => new DOMRect(0, 0, 320, 320);
  const move = vi.fn();
  Object.assign(box, { scrollTo: move });
  const input = screen.getByTestId('field');
  input.getBoundingClientRect = () => new DOMRect(0, 250, 200, 40);
  act(() => input.focus());
  fireEvent.resize(window);
  expect(move).toHaveBeenCalledWith({ top: 38, behavior: 'instant' });
});

it('a press on another control does not reveal the old focus', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.rows();
  fireEvent.pointerDown(f.foot);
  fireEvent.pointerUp(f.foot);
  expect(f.move).toHaveBeenCalledTimes(1);
});

it('typing below the fold in an unwrapped editor follows the caret, including internal scroll', () => {
  const f = setup();
  f.field.wrap = 'off';
  f.field.style.cssText = 'line-height:20px;padding:0;border:0';
  f.field.getBoundingClientRect = () => new DOMRect(0, 100 - f.box.scrollTop, 200, 400);
  f.field.focus();
  f.resize(f.field);
  expect(f.move).not.toHaveBeenCalled();
  f.field.scrollTop = 20;
  fireEvent.input(f.field, { target: { value: 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj' } });
  expect(f.box.scrollTop).toBe(28);
});

it('wheel intent alone pauses following until the next focus', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.wheel(f.field);
  f.grow();
  f.resize(f.foot);
  expect(f.box.scrollTop).toBe(38);
  f.field.blur();
  f.field.focus();
  f.resize(f.field);
  expect(f.box.scrollTop).toBe(98);
});

const beside = {
  Drawer: <Drawer resizeKey="field-foot-beside" title="Edit" isOpen onOpenChange={() => {}} footer={save}>{field}</Drawer>,
  Dialog: <Dialog title="Edit" isOpen onOpenChange={() => {}} footer={save}>{field}</Dialog>,
  ListDetailPage: <ListDetailPage header={header} list={null} detail={<div style={{ overflowY: 'auto' }}>{field}</div>} detailFooter={save} />,
};

for (const [name, part] of Object.entries(beside)) {
  it(`${name} scrolls the body beside a fixed footer, never an inner editor`, async () => {
    const router = createRouter({
      routeTree: createRootRoute({ component: () => part }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const input = screen.getByTestId('field');
    const body = input.closest<HTMLElement>('[data-detail-scroll],[data-drawer-body],[data-dialog-scroll]')!;
    const foot = screen.getByTestId('save').parentElement!;
    body.style.overflowY = 'auto';
    const f = places(body, input, foot);
    foot.style.position = 'static';
    act(() => { input.blur(); input.focus(); });
    fireEvent.resize(window);
    expect(body.scrollTop).toBe(38);
    f.lower();
    fireEvent.resize(window);
    expect(body.scrollTop).toBe(98);
  });
}

function Split({ summary = false }: { summary?: boolean }) {
  const ref = useFieldAboveFoot();
  return (
    <div role="dialog">
      <div style={{ overflowY: 'auto' }} data-testid="outer">
        <div style={{ overflowY: 'auto' }} data-testid="inner"><textarea /></div>
        {summary && <FormSection kind="summary">{save}</FormSection>}
      </div>
      <footer ref={ref} />
    </div>
  );
}

it('uses the outermost box with scroll range even when its wrapper fits', () => {
  const { container } = render(<Split />);
  const outer = screen.getByTestId('outer');
  const inner = screen.getByTestId('inner');
  const input = container.querySelector('textarea')!;
  const foot = container.querySelector('footer')!;
  const outside = places(outer, input, foot);
  const inside = places(inner, input, foot);
  foot.style.position = 'static';
  Object.defineProperty(inner, 'scrollHeight', { value: 500 });
  input.focus();
  fireEvent.resize(window);  expect(inside.move).toHaveBeenCalledTimes(1);
  Object.defineProperty(outer, 'scrollHeight', { value: 600 });
  input.getBoundingClientRect = () => new DOMRect(0, 300, 100, 40);
  fireEvent.resize(window);
  expect(outside.move).toHaveBeenCalledTimes(1);
  expect(inside.move).toHaveBeenCalledTimes(1);
});

function Bare() {
  return <div ref={useFieldAboveFoot<HTMLDivElement>(undefined, { within: ':scope' })}><textarea /></div>;
}

it('without a footer the page moves when the tab panel around the form has no scroll range', () => {
  const { container } = render(
    <div style={{ overflowY: 'auto' }} data-testid="page"><div style={{ overflowY: 'auto' }} data-testid="panel"><Bare /></div></div>,
  );
  const page = screen.getByTestId('page');
  const panel = screen.getByTestId('panel');
  const input = container.querySelector('textarea')!;
  const moved = [page, panel].map((box) => {
    box.style.setProperty('--sp-2', '8px');
    box.getBoundingClientRect = () => new DOMRect(0, 0, 320, 320);
    const move = vi.fn();
    Object.assign(box, { scrollTo: move });
    return move;
  });
  Object.defineProperty(page, 'scrollHeight', { value: 600 });
  input.getBoundingClientRect = () => new DOMRect(0, 300, 200, 40);
  input.focus();
  fireEvent.resize(window);
  expect(moved[0]).toHaveBeenCalledWith({ top: 28, behavior: 'instant' });
  expect(moved[1]).not.toHaveBeenCalled();
});

it('a stuck summary alone measures typing when only the outer footer could fit the whole field', () => {
  const { container } = render(<Split summary />);
  const box = screen.getByTestId('outer');
  const input = container.querySelector('textarea')!;
  const foot = container.querySelector('footer')!;
  const summary = container.querySelector<HTMLElement>('[data-form-section=summary]')!;
  const { move } = places(box, input, foot);
  foot.style.position = 'static';
  summary.style.position = 'sticky';
  summary.getBoundingClientRect = () => new DOMRect(0, 160, 300, 100);
  input.getBoundingClientRect = vi.fn(() => new DOMRect(0, 100 - box.scrollTop, 200, 200));
  input.focus();
  fireEvent.resize(window);  vi.mocked(input.getBoundingClientRect).mockClear();
  fireEvent.input(input);
  expect(input.getBoundingClientRect).toHaveBeenCalledTimes(1);
  expect(move).toHaveBeenCalledTimes(1);
});

it('focus waits for layout before measuring', () => {
  const f = setup();
  f.field.focus();
  expect(f.field.getBoundingClientRect).not.toHaveBeenCalled();
  f.resize(f.field);
  expect(f.box.scrollTop).toBe(38);
});

it('New script settles at the least move from zero after the opening scroll is clamped', () => {
  const f = setup();
  let y = 1366;
  f.field.getBoundingClientRect = () => new DOMRect(0, y - f.box.scrollTop, 200, 40);
  f.field.focus();
  f.resize(f.field);
  expect(f.box.scrollTop).toBe(1154);
  y = 412;
  f.box.scrollTop = 664;
  f.resize(f.foot.parentElement!);
  expect(f.box.scrollTop).toBe(200);
});

it('a scroll without an observed gesture is left alone', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.box.scrollTop = 335;
  fireEvent.scroll(f.box);
  expect(f.box.scrollTop).toBe(335);
});

it('PageDown in a single-line input suspends following on resize', () => {
  const f = setup();
  const input = document.createElement('input');
  input.getBoundingClientRect = f.field.getBoundingClientRect;
  f.field.before(input);
  input.focus();
  f.resize(input);
  fireEvent.keyDown(input, { key: 'PageDown' });
  f.grow();
  f.resize(f.foot);
  expect(f.box.scrollTop).toBe(38);
});

it('a row above the form grows while the form stays the same size', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  f.rows();
  f.resize(f.box.querySelector('main')!);
  expect(f.box.scrollTop).toBe(128);
});

it.each(['PageUp', 'PageDown'])('%s in a textarea pauses following until typing', (key) => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.keyDown(f.field, { key });
  f.box.scrollTop = 335;
  f.lower();
  f.resize(f.box);
  expect(f.box.scrollTop).toBe(335);
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(242);
});

it.each(['leaving', 'returning'])('%s the window keeps the same field scrolled away', (when) => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.wheel(f.field);
  fireEvent.focusOut(f.field);
  if (when === 'returning') fireEvent.focusIn(f.field);
  expect(document.activeElement).toBe(f.field);
  f.lower();
  fireEvent.resize(window);
  expect(f.box.scrollTop).toBe(38);
});

it('does not move the page while browser search has focus', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
  f.lower();
  f.resize(f.box);
  focused.mockRestore();
  expect(f.box.scrollTop).toBe(38);
});

it('keeps the search result in view across the keyboard closing until typing', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
  f.box.scrollTop = 335;
  f.lower();
  f.resize(f.box);
  focused.mockRestore();
  fireEvent.focusIn(f.field);
  f.resize(f.field);
  expect(f.box.scrollTop).toBe(335);
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(242);
});

it('keeps the search result in view when the window gets lower only after the search is closed', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  const focused = vi.spyOn(document, 'hasFocus').mockReturnValue(false);
  f.box.scrollTop = 335;
  focused.mockRestore();
  fireEvent.focusIn(f.field);
  f.lower();
  f.resize(f.box);
  expect(f.box.scrollTop).toBe(335);
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(242);
});

it('text written by composition brings the field back after scrolling away', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.wheel(f.field);
  f.box.scrollTop = 0;
  fireEvent.compositionStart(f.field);
  fireEvent.input(f.field, { isComposing: true });
  expect(f.box.scrollTop).toBe(0);
  fireEvent.compositionEnd(f.field);
  expect(f.box.scrollTop).toBe(38);
});

it('a composition that ends after scrolling away leaves the page alone', () => {
  const f = setup();
  f.field.focus();
  f.resize(f.field);
  fireEvent.compositionStart(f.field);
  fireEvent.input(f.field, { isComposing: true });
  fireEvent.wheel(f.field);
  f.box.scrollTop = 0;
  fireEvent.compositionEnd(f.field);
  expect(f.box.scrollTop).toBe(0);
  fireEvent.input(f.field);
  expect(f.box.scrollTop).toBe(38);
});

function growingForm() {
  const { container } = render(<Split />);
  const field = container.querySelector('textarea')!;
  const foot = container.querySelector('footer')!;
  const box = screen.getByTestId('outer');
  const f = places(box, field, foot);
  foot.style.position = 'static';
  box.style.overflowY = screen.getByTestId('inner').style.overflowY = 'visible';
  field.focus();
  fireEvent.resize(window);
  expect(f.move).not.toHaveBeenCalled();
  // A sibling grows without a resize notification before the person scrolls.
  box.style.overflowY = 'auto';
  return { ...f, box, field };
}

it.each(['PageDown', 'wheel', 'touchmove', 'scrollbar'])('%s before the box is discovered pauses following', (gesture) => {
  const f = growingForm();
  if (gesture === 'PageDown') fireEvent.keyDown(f.field, { key: gesture });
  if (gesture === 'wheel') fireEvent.wheel(f.field);
  if (gesture === 'touchmove') fireEvent.touchMove(f.field);
  if (gesture === 'scrollbar') {
    fireEvent.pointerDown(f.box);
    fireEvent.pointerUp(f.box);
  }
  f.box.scrollTop = 463;
  f.lower();
  fireEvent.resize(window);
  expect(f.box.scrollTop).toBe(463);
});

it('typing is what brings the field back after scrolling before discovery', () => {
  const f = growingForm();
  fireEvent.wheel(f.field);
  f.box.scrollTop = 463;
  fireEvent.resize(window);
  f.move.mockClear();
  fireEvent.input(f.field);
  expect(f.move).toHaveBeenCalledWith({ top: 242, behavior: 'instant' });
});

it('a wheel over the detail footer keeps its place when scrolling switches to the page', () => {
  const { container } = render(<div style={{ overflowY: 'auto' }}><Split /></div>);
  const page = container.firstElementChild as HTMLElement;
  const field = container.querySelector('textarea')!;
  const foot = container.querySelector('footer')!;
  const body = screen.getByTestId('outer');
  places(body, field, foot);
  foot.style.position = 'static';
  field.focus();
  fireEvent.resize(window);
  expect(body.scrollTop).toBe(38);
  fireEvent.wheel(foot);
  body.style.overflowY = 'visible';
  const f = places(page, field, foot);
  page.scrollTop = 463;
  fireEvent.resize(window);
  expect(f.move).not.toHaveBeenCalled();
});

it('one letter clears the footer that sticks as the reply scrolls into view', () => {
  const f = setup();
  f.field.getBoundingClientRect = () => new DOMRect(0, 1124 - f.box.scrollTop, 200, 40);
  f.foot.getBoundingClientRect = () => new DOMRect(0, Math.max(251, 900 - f.box.scrollTop), 320, 69);
  f.box.scrollTop = 921;
  f.field.focus();
  f.resize(f.field);
  fireEvent.wheel(f.field);
  f.box.scrollTop = 0;
  fireEvent.input(f.field, { target: { value: 'a' } });
  expect(f.move.mock.calls.map(([options]) => options.top)).toEqual([852, 921]);
  expect(f.foot.getBoundingClientRect().top - f.field.getBoundingClientRect().bottom).toBe(8);
});

it('stops after one correction even if the footer keeps moving', () => {
  const f = setup();
  f.foot.getBoundingClientRect = () => new DOMRect(0, 260 - f.box.scrollTop, 320, 60);
  f.field.focus();
  f.resize(f.field);
  expect(f.move).toHaveBeenCalledTimes(2);
});
