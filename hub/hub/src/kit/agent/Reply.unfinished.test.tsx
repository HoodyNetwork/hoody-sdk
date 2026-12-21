// A reply still being written (its turn has not ended) offers nothing to copy as finished: its fenced code draws with no Copy, so
// a snippet the agent may still change or take back is never copied as done. A finished reply's code keeps its Copy.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Prose } from './Reply';

afterEach(() => { cleanup(); });
const MD = 'Run this:\n\n```sh\nnpm test\n```\n';

describe('code in a reply', () => {
  // (the shell colouring splits the line into tokens: the block's own text is read whole)
  const code = () => screen.getByRole('figure').querySelector('pre')?.textContent;
  it('a finished reply: its code block has Copy', () => {
    render(<Prose text={MD} />);
    expect(code()).toContain('npm test');
    expect(screen.queryByRole('button', { name: 'Copy code' })).toBeTruthy();
  });
  it('an unfinished reply, with or without a caret: its code block draws with no Copy', () => {
    for (const caret of [true, false]) {
      render(<Prose text={MD} caret={caret} unfinished />);
      expect(code()).toContain('npm test');
      expect(screen.queryByRole('button', { name: 'Copy code' })).toBeNull();
      cleanup();
    }
  });
});

describe('addresses and paths in a reply', () => {
  const LOCAL = 'It runs at http://localhost:3000/app now.';
  const PATH = 'The config is in /etc/nginx/nginx.conf now.';
  it('a finished reply: a local address offers Copy, a path is a menu (Copy path)', () => {
    render(<Prose text={LOCAL} marks />);
    expect(screen.queryByRole('button', { name: /Copy the address/ })).toBeTruthy();
    cleanup();
    render(<Prose text={PATH} marks />);
    expect(screen.queryByRole('button', { name: '/etc/nginx/nginx.conf' })).toBeTruthy();
  });
  it('an unfinished reply without a caret (an approval waits): no address Copy and no path menu', () => {
    render(<Prose text={LOCAL} marks unfinished />);
    expect(screen.getByText(/localhost:3000/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Copy the address/ })).toBeNull();
    cleanup();
    render(<Prose text={PATH} marks unfinished />);
    expect(screen.getByText(/nginx\.conf/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: '/etc/nginx/nginx.conf' })).toBeNull();
  });
  it('a streaming reply offers no address Copy either', () => {
    render(<Prose text={LOCAL} marks caret />);
    expect(screen.queryByRole('button', { name: /Copy the address/ })).toBeNull();
  });
});
