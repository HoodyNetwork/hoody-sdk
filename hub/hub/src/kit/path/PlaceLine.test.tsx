// Where something is made or saved: the computer, the drive, the whole path, and the path as it is typed.
// drawn: what a screen reader hears of a path drawn in pieces, and the group's name, only show on the drawn part
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PathResult, PathText, PlaceLine } from './PlaceLine';
import { cutPath } from './placeLine.pure';
import words from './placeLine.strings.en.json';

/** What is heard: without the drawn pieces of a path, which are the same path once more. */
function heard(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((x) => x.remove());
  return copy.textContent ?? '';
}

describe('cutPath', () => {
  it('keeps the last piece with its slash apart from the folders before it', () => {
    expect(cutPath('/home/user')).toEqual({ head: '/home', tail: '/user', end: '' });
    expect(cutPath('/srv')).toEqual({ head: '', tail: '/srv', end: '' });
    expect(cutPath('/')).toEqual({ head: '', tail: '/', end: '' });
    expect(cutPath('/home/user/')).toEqual({ head: '/home', tail: '/user/', end: '' });
  });
  it('gives a long last piece an end of its own, and loses no letter', () => {
    for (const path of ['/a/ada-example-com-on-mega-9a9ec6c91b241b55', '/home/user/фото-лето-2026-Сингапур-😀😀😀', '/x', 'no-slash', '']) {
      const p = cutPath(path);
      expect(p.head + p.tail + p.end).toBe(path);
    }
    expect(cutPath('/a/ada-example-com-on-mega-9a9ec6c91b241b55').end).toBe('1b241b55');
    expect(Array.from(cutPath(`/a/${'x'.repeat(30)}😀`).end)).toHaveLength(8);
  });
  it('never cuts an Arabic or Hebrew name in two: its halves would stand the wrong way round', () => {
    for (const name of ['صور-العطلة-الصيفية-في-سنغافورة-2026', 'תמונות-מהחופשה-בסינגפור-קיץ-2026']) {
      expect(cutPath(`/home/user/${name}`)).toEqual({ head: '/home/user', tail: `/${name}`, end: '' });
    }
  });
});

describe('PlaceLine', () => {
  it('names the computer, the drive and the whole path, as one group called Where', () => {
    render(<PlaceLine computer={{ name: 'atlas', color: '#3b82f6' }} path="/home/user" place={{ name: 'MEGA' }} />);
    expect(heard(screen.getByRole('group', { name: words.where }))).toBe(`${words.where} atlas MEGA /home/user`);
  });
  it('says no path where none is known, and takes a label of its own', () => {
    const { unmount } = render(<PlaceLine computer={{ name: 'atlas' }} />);
    expect(heard(screen.getByRole('group', { name: words.computer }))).toBe(`${words.computer} atlas`);
    unmount();
    render(<PlaceLine computer={{ name: 'atlas' }} label="To" />);
    expect(heard(screen.getByRole('group', { name: 'To' }))).toBe('To atlas');
  });
});

describe('PathResult', () => {
  it('never shows a control character raw', () => {
    render(<PathText path={'/home/user/a\u0007b'} />);
    expect(screen.getByTitle('/home/user/a\\x07b')).toBeInTheDocument();
  });
  it('follows what is typed, at the root too, and ends in "…" before a name', () => {
    const { container, rerender } = render(<PathResult folder="/home/user" name="my-folder" />);
    expect(heard(container)).toBe(`${words.full} /home/user/my-folder`);
    rerender(<PathResult folder="/" name="srv" />);
    expect(heard(container)).toBe(`${words.full} /srv`);
    rerender(<PathResult folder="/home/user" name="" hint="If the name is taken" />);
    expect(heard(container)).toBe(`${words.full} /home/user/… If the name is taken`);
  });
  it('has the whole path under the pointer, and draws all of its letters', () => {
    const { container } = render(<PathText path="/home/user/ada-example-com-on-mega-9a9ec6c91b241b55" />);
    expect(screen.getByTitle('/home/user/ada-example-com-on-mega-9a9ec6c91b241b55')).toBeInTheDocument();
    expect([...container.querySelectorAll('bdi > [aria-hidden]')].map((x) => x.textContent).join('')).toBe('/home/user/ada-example-com-on-mega-9a9ec6c91b241b55');
  });
});
