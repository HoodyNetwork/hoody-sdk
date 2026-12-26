// Vitest: what the person sees is what is added, on every way out while a box still stands on the picture and is not confirmed. The
// test keeps what the page last drew (the picture, and over it a dark box or everything around a crop) and compares every pixel of it
// with the pixels the file is made from.
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Composer } from '../agent/Composer';
import agentStrings from '../agent/Conversation.strings.en.json';
import type * as ScreenMod from './screen';
import type { Box, Pixels } from './pixels';
import strings from './Show.strings.en.json';

const W = 60, H = 50;
const played = vi.hoisted(() => ({ file: null as Pixels | null, bytes: 10, refuse: false, touch: false, bases: new WeakMap<object, Pixels>() }));
vi.mock('./screen', async (orig) => {
  const real = await orig<typeof ScreenMod>();
  return {
    ...real,
    browserFacts: () => ({ share: true, touch: played.touch, platform: 'Linux x86_64' }),
    canvasWith: (p: Pixels) => { const c = Object.assign(document.createElement('canvas'), { width: p.width, height: p.height }); played.bases.set(c, p); return c; },
    browserScreen: {
      // Every pixel says where it was: red is its column, green its row.
      takePicture: async () => {
        if (played.refuse) throw real.screenError('closed');
        const data = new Uint8ClampedArray(W * H * 4);
        for (let i = 0; i < W * H; i++) data.set([i % W, Math.floor(i / W), 200, 255], i * 4);
        return { px: { width: W, height: H, data }, whole: false };
      },
      paint: { encode: async (p: Pixels) => { played.file = p; return { size: played.bytes, type: 'image/png' }; }, scale: (p: Pixels) => p },
    },
  };
});

/** What the page drew last: the picture, and the boxes over it (one: a black box; two: the whole picture and the part a crop keeps). */
let drawn: { base: Pixels; rects: Box[] } | null = null;
const context = {
  drawImage: (c: object) => { drawn = { base: played.bases.get(c) as Pixels, rects: [] }; },
  rect: (x: number, y: number, w: number, h: number) => { drawn?.rects.push({ x, y, w, h }); },
  beginPath: () => undefined, fill: () => undefined, strokeRect: () => undefined,
};
/** The picture as the person sees it: dark is black, and what a crop dims is gone. */
function seen(): Pixels {
  const { base, rects } = drawn as NonNullable<typeof drawn>;
  const box = rects.at(-1), cut = rects.length === 2;
  const touched = (x: number, y: number) => box !== undefined && x + 1 > box.x && x < box.x + box.w && y + 1 > box.y && y < box.y + box.h;
  const kept: number[] = [];
  const columns = new Set<number>(), rows = new Set<number>();
  for (let y = 0; y < base.height; y++) {
    for (let x = 0; x < base.width; x++) {
      if (cut && !touched(x, y)) continue;
      columns.add(x);
      rows.add(y);
      const i = (y * base.width + x) * 4;
      kept.push(...(!cut && touched(x, y) ? [0, 0, 0, 255] : base.data.subarray(i, i + 4)));
    }
  }
  return { width: columns.size, height: rows.size, data: new Uint8ClampedArray(kept) };
}

const added = vi.fn();
function Host() {
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  return <Composer draft="" setDraft={() => {}} inputRef={inputRef} placeholder="Ask" max={4000} canSend onSend={() => {}} notes={[]} attachments={[]} onAddFiles={added} onRemoveAttachment={() => {}} flash={false} onTyping={() => {}} show={{ chat: 'one', room: 4 }} />;
}
const button = (name: string) => screen.getByRole('button', { name });
const picture = () => screen.getByRole('application', { name: strings['picture.alt'] });
const key = (k: string, shiftKey = false) => fireEvent.keyDown(picture(), { key: k, shiftKey });
const tool = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));
async function ask() {
  fireEvent.click(button(agentStrings['agent.add']));
  fireEvent.click(within(screen.getByRole('menu')).getAllByRole('menuitem')[1] as HTMLElement);
  await screen.findByRole('application', { name: strings['picture.alt'] });
}
async function start() {
  const { unmount } = render(<Host />);
  await ask();
  return unmount;
}
/** Adds the picture and answers what the person saw at that moment; the file must be the same, pixel by pixel. */
async function addAsSeen(press: () => void | Promise<void> = () => { fireEvent.click(button(strings['picture.use'])); }): Promise<Pixels> {
  const before = seen();
  await press();
  await waitFor(() => expect(added).toHaveBeenCalledTimes(1));
  const file = played.file as Pixels;
  expect([file.width, file.height]).toEqual([before.width, before.height]);
  expect(file.data.findIndex((v, i) => v !== before.data[i])).toBe(-1);
  return before;
}
const blacks = (p: Pixels) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 2] === 0) n++; return n; };
/** The first box covers 30 of 100 across and 20 of 100 down. */
const FIRST = W * 0.3 * (H * 0.2);

beforeEach(() => {
  Object.assign(played, { file: null, bytes: 10, refuse: false, touch: false });
  drawn = null;
  added.mockReset();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => context) as unknown as HTMLCanvasElement['getContext']);
  vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: W, height: H } as DOMRect);
  Object.defineProperty(HTMLCanvasElement.prototype, 'setPointerCapture', { configurable: true, value: () => undefined });
});
afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(HTMLCanvasElement.prototype, 'setPointerCapture'); });

describe('a box that still stands when the picture is added', () => {
  it.each(['keys', 'mouse'])('black: it is black in the file (%s to the button)', async (how) => {
    const user = userEvent.setup();
    await start();
    picture().focus();
    await user.keyboard('{ArrowRight}');
    const add = button(strings['picture.use']);
    expect(blacks(await addAsSeen(async () => {
      if (how === 'mouse') { await user.click(add); return; }
      for (let n = 0; n < 8 && document.activeElement !== add; n++) await user.tab();
      await user.keyboard('{Enter}');
    }))).toBe(FIRST);
  });
  it('black, moved and made smaller, beside one that was confirmed before: both are black', async () => {
    await start();
    key('ArrowRight');
    key('Enter');
    key('ArrowRight');
    for (let i = 0; i < 9; i++) key('ArrowDown');
    key('ArrowLeft', true);
    expect(blacks(await addAsSeen())).toBeGreaterThan(FIRST);
  });
  it('crop: only the part that was bright goes, also a very small one', async () => {
    await start();
    tool(strings['picture.cut']);
    key('ArrowRight');
    for (let i = 0; i < 12; i++) { key('ArrowLeft', true); key('ArrowUp', true); }
    const part = await addAsSeen();
    expect(part.width).toBeLessThan(6);
    expect(part.height).toBeLessThan(6);
  });
  it('drawn with one finger while another presses the button: it is in the file, and nothing drawn after the press is shown', async () => {
    played.bytes = 9e6;
    await start();
    fireEvent.pointerDown(picture(), { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(picture(), { clientX: 30, clientY: 25 });
    expect(blacks(seen())).toBe(20 * 15);
    fireEvent.click(button(strings['picture.use']));
    fireEvent.pointerMove(picture(), { clientX: 50, clientY: 45 });
    expect(blacks(seen())).toBe(20 * 15);
    await screen.findByRole('alert');
    expect(blacks(played.file as Pixels)).toBe(20 * 15);
  });
  it('take again, and the person says no to the browser: the old picture still has its box, and it is in the file', async () => {
    await start();
    key('ArrowRight');
    played.refuse = true;
    await act(async () => { fireEvent.click(button(strings['picture.again'])); });
    expect(blacks(await addAsSeen())).toBe(FIRST);
  });
  it('too large to add: the box is a change now, still black, and Undo takes it back', async () => {
    played.bytes = 9e6;
    await start();
    key('ArrowRight');
    fireEvent.click(button(strings['picture.use']));
    expect(await screen.findByRole('alert')).toHaveTextContent(strings['said.large']);
    expect([added.mock.calls.length, blacks(seen())]).toEqual([0, FIRST]);
    fireEvent.click(button(strings['picture.undo']));
    expect([blacks(seen()), (button(strings['picture.undo']) as HTMLButtonElement).disabled]).toEqual([0, true]);
  });
});

describe('a box that was confirmed', () => {
  it('with Enter: black in the file', async () => {
    await start();
    key('ArrowRight');
    key('Enter');
    expect(blacks(await addAsSeen())).toBe(FIRST);
  });
  it('by letting go of the mouse, also past the edge: black in the file; as a crop only that part goes', async () => {
    await start();
    const drag = (x: number, y: number, toX: number, toY: number) => {
      fireEvent.pointerDown(picture(), { button: 0, clientX: x, clientY: y });
      fireEvent.pointerMove(picture(), { clientX: toX, clientY: toY });
      fireEvent.pointerUp(picture(), { clientX: toX, clientY: toY });
    };
    drag(50, 40, 90, 90);
    expect(blacks(seen())).toBe(10 * 10);
    tool(strings['picture.cut']);
    drag(30, 20, 90, 90);
    const part = await addAsSeen();
    expect([part.width, part.height, blacks(part)]).toEqual([30, 30, 10 * 10]);
  });
});

describe('a box that is let go is not seen any more, and not in the file', () => {
  it('Escape on the picture', async () => {
    await start();
    key('ArrowRight');
    key('Escape');
    expect(blacks(await addAsSeen())).toBe(0);
  });
  it('the other tool', async () => {
    await start();
    key('ArrowRight');
    tool(strings['picture.cut']);
    expect(await addAsSeen()).toMatchObject({ width: W, height: H });
  });
  it('closed and opened again: the new picture has no box, neither one that stood nor one that was confirmed', async () => {
    await start();
    key('ArrowRight');
    key('Enter');
    key('ArrowRight');
    expect(blacks(seen())).toBe(FIRST);
    fireEvent.click(button('Cancel'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await ask();
    expect(blacks(await addAsSeen())).toBe(0);
  });
  it('a second picture', async () => {
    await start();
    key('ArrowRight');
    await act(async () => { fireEvent.click(button(strings['picture.again'])); });
    expect(blacks(await addAsSeen())).toBe(0);
  });
  it('a crop drawn too small to be meant', async () => {
    await start();
    tool(strings['picture.cut']);
    fireEvent.pointerDown(picture(), { button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(picture(), { clientX: 18, clientY: 40 });
    fireEvent.pointerUp(picture(), { clientX: 18, clientY: 40 });
    expect(button(strings['picture.undo'])).toBeDisabled();
    expect(await addAsSeen()).toMatchObject({ width: W, height: H });
  });
  it('Escape beside the picture and Cancel close it, and nothing is added', async () => {
    for (const leave of [() => fireEvent.keyDown(button(strings['picture.use']), { key: 'Escape' }), () => fireEvent.click(button('Cancel'))]) {
      const unmount = await start();
      key('ArrowRight');
      leave();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      unmount();
    }
    expect([added.mock.calls.length, played.file]).toEqual([0, null]);
  });
});

it('while a box stands, the line above the picture says how to use it and how to remove it', async () => {
  await start();
  expect(screen.queryByText(strings['picture.standing'])).toBeNull();
  key('ArrowRight');
  expect(screen.getByText(strings['picture.standing'])).toBeInTheDocument();
  key('Escape');
  expect(screen.queryByText(strings['picture.standing'])).toBeNull();
  expect(screen.getByText(strings['picture.black.hint'])).toBeInTheDocument();
});

it('a phone has no picture to draw on: its photo is chosen in the phone itself, so no box can stand there', () => {
  played.touch = true;
  render(<Host />);
  fireEvent.click(button(agentStrings['agent.add']));
  fireEvent.click(screen.getByRole('menuitem', { name: strings['way.photo'] }));
  expect([screen.queryByRole('application'), screen.queryByRole('dialog')]).toEqual([null, null]);
});
