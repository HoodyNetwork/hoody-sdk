// A link in an email's text that is masked for an id in its path still shows where it goes: its host before the
// bullets, on screen and in its accessible name.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MailFrame } from './MailFrame';

const ID = '0123456789abcdef01234567';
afterEach(() => cleanup());

describe('MailFrame text links', () => {
  it('a masked link shows its host, never the id', () => {
    render(<MailFrame mint={() => Promise.resolve('')} title="Order" plain text={`Track it at https://shop.example.test/t/${ID} today.`} />);
    const b = screen.getByRole('button', { name: /shop\.example\.test/ });
    expect(b.textContent).toContain('https://shop.example.test/••••');
    expect(document.body.innerHTML).not.toContain(ID);
  });
});
