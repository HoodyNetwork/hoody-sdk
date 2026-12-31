// The shell over a phone's keyboard: only while a message box is written in, and gone with the keyboard.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { followKeyboard } from './writeRoom';

const view = Object.assign(new EventTarget(), { height: 780, offsetTop: 0, scale: 1 });
let stop = () => {};
let shell: HTMLElement;
const keys = (height: number, offsetTop = 0) => { Object.assign(view, { height, offsetTop }); view.dispatchEvent(new Event('resize')); };
const focus = (id: string) => document.getElementById(id)!.focus();
const room = () => (shell.hasAttribute('data-hub-writing') ? [shell.style.getPropertyValue('--write-h'), shell.style.getPropertyValue('--write-top')] : null);

beforeEach(() => {
  vi.stubGlobal('visualViewport', view);
  vi.stubGlobal('innerHeight', 780);
  Element.prototype.scrollIntoView = vi.fn();
  Object.assign(view, { height: 780, offsetTop: 0, scale: 1 });
  document.body.innerHTML = '<div id="shell"><div data-message-box><textarea id="say"></textarea><button id="send">Send</button></div><input id="form"></div><div data-message-box><textarea id="window"></textarea></div>';
  shell = document.getElementById('shell')!;
  stop = followKeyboard(shell);
});
afterEach(() => { stop(); vi.unstubAllGlobals(); });

describe('the room over the keyboard', () => {
  it('is the visible part while a message box is written in, and ends with the keyboard', () => {
    focus('say');
    expect(room()).toBeNull();
    keys(460, 300);
    expect(room()).toEqual(['460px', '300px']);
    keys(780);
    expect(room()).toBeNull();
    expect(shell.style.length).toBe(0);
  });

  it('stays on the box\'s own button, and ends on another field', () => {
    focus('say');
    keys(460);
    focus('send');
    expect(room()).not.toBeNull();
    focus('form');
    expect(room()).toBeNull();
  });

  it('leaves a form, a window outside the shell, a browser bar and a zoomed page alone', () => {
    focus('form');
    keys(460);
    expect(room()).toBeNull();
    focus('window');
    keys(450);
    expect(room()).toBeNull();
    focus('say');
    keys(700);
    expect(room()).toBeNull();
    view.scale = 2;
    keys(390);
    expect(room()).toBeNull();
  });

  // Android: the window itself gets lower, so the two heights are always the same.
  const lower = (height: number, width = 360) => { vi.stubGlobal('innerHeight', height); vi.stubGlobal('innerWidth', width); keys(height); };
  const pointer = (coarse: boolean) => { stop(); vi.stubGlobal('innerWidth', 360); vi.stubGlobal('matchMedia', () => ({ matches: coarse })); stop = followKeyboard(shell); };

  it('follows a window the keyboard makes lower, and ends when it is tall again', () => {
    pointer(true);
    focus('say');
    lower(460);
    expect(room()).toEqual(['460px', '0px']);
    lower(780);
    expect(room()).toBeNull();
  });

  it('takes a turned phone and a window made lower with a mouse for no keyboard', () => {
    pointer(true);
    focus('say');
    lower(360, 780);
    expect(room()).toBeNull();
    lower(780);
    pointer(false);
    lower(460);
    expect(room()).toBeNull();
  });
});
