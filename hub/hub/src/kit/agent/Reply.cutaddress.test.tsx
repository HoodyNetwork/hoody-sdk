// A computer's address in a reply that gets no mark (named before, or no list to name it by) can be read: its ids cut, never "https://••••"
// alone. The whole address, a key in its query and a password in it are never in the page.
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { cutLabel } from '../controls/Link.pure';
import { Prose } from './Reply';

const P = 'a'.repeat(24), C = 'b'.repeat(24);
const HOST = `${P}-${C}-http-3000.sg1.cloud.example`, CUT = 'aaaa…aaaa-bbbb…bbbb-http-3000.sg1.cloud.example';

describe('the address of a computer in a reply', () => {
  it('bare: readable, and a press opens the whole address', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<Prose text={`It is at https://${HOST}/pricing now`} />);
    const link = screen.getByRole('button', { name: new RegExp(`^https://${CUT.replaceAll('.', '\\.')}/pricing`) });
    expect(document.body.innerHTML).not.toContain(P);
    link.click();
    expect(String(open.mock.calls[0]![0])).toBe(`https://${HOST}/pricing`);
    open.mockRestore();
  });

  it("with the agent's words: the words", () => {
    render(<Prose text={`See [the pricing page](https://${HOST}/plans)`} />);
    expect(screen.getByRole('button', { name: /^the pricing page/ })).toBeTruthy();
  });

  // The kit's rule for secret addresses (leaksAddress) also meets honest words: "example/pricing" and "the pricing" share eight letters.
  it('words that repeat eight letters of the address are not shown: the readable address stands there', () => {
    render(<Prose text={`See [the pricing page](https://${HOST}/pricing)`} />);
    expect(screen.getByRole('button', { name: new RegExp(`^https://${CUT.replaceAll('.', '\\.')}/pricing`) })).toBeTruthy();
    expect(document.body.innerHTML).not.toContain(P);
  });

  it.each([
    [`https://${HOST}/?token=topsecret`, `https://${CUT}/?••••`],
    [`https://${HOST}/#topsecret`, `https://${CUT}/?••••`],
    [`https://me:topsecret@${HOST}/`, 'https://••••'],
    [`https://${HOST}/files/${P}`, `https://${CUT}/files/aaaa…aaaa`],
    [`http://${P}.example.com/`, 'http://aaaa…aaaa.example.com/'],
  ])('%s shows %s', (web, shown) => {
    expect(cutLabel(web)).toBe(shown);
  });
});
