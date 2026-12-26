// Add funds names every way the card checkout takes, Apple Pay and Google Pay included, and says that the two wallets
// appear only on devices that support them. Crypto keeps its coins and says nothing about wallets.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useStrings } from '@kit';
import type { TopUpMethod } from './types';
import { PayWays } from './parts/PayWays';
import { payMethods } from './parts/payMethods';
import names from './parts/Funds.strings.en.json';
import strings from './strings.en.json';

const card: TopUpMethod = { key: 'card', min: 5, max: 1000 };
const crypto: TopUpMethod = { key: 'crypto', min: 10, max: 900 };

function Ways({ methods, value }: { methods: readonly TopUpMethod[]; value: TopUpMethod['key'] }) {
  const t = useStrings(strings);
  return <PayWays t={t} methods={methods} value={value} onChange={() => undefined} locked={false} />;
}

const marksOf = (kind: TopUpMethod['key']) => document.querySelector<HTMLElement>(`[data-kind="${kind}"][role="img"]`);

afterEach(cleanup);

describe('the card group lists every method of the card checkout', () => {
  it('exactly the six methods, in order', () => {
    expect(payMethods.card.map((m) => m.id)).toEqual(['visa', 'mastercard', 'amex', 'alipay', 'apple', 'google']);
    expect(payMethods.card.map((m) => m.label)).toEqual([names.visa, names.mastercard, names.amex, names.alipay, names.apple, names.google]);
  });

  it('the two wallets are text chips, with no drawn mark', () => {
    const wallets = payMethods.card.filter((m) => m.id === 'apple' || m.id === 'google');
    expect(wallets).toHaveLength(2);
    for (const m of wallets) expect('mark' in m).toBe(false);
  });

  it('the crypto group is unchanged', () => {
    expect(payMethods.crypto.map((m) => m.id)).toEqual(['btc', 'eth', 'usdt', 'usdc', 'ltc']);
  });
});

describe('Add funds shows the wallets and when they appear', () => {
  it('both providers, card chosen: the marks name all six, the wallets show as words, the device note is shown', () => {
    render(<Ways methods={[card, crypto]} value="card" />);
    const marks = marksOf('card');
    expect(marks).not.toBeNull();
    expect(marks).toHaveAccessibleName(names.accepts.replace('{{route}}', names.cards).replace('{{list}}', [names.visa, names.mastercard, names.amex, names.alipay, names.apple, names.google].join(', ')));
    expect(marks).toHaveTextContent(names.apple);
    expect(marks).toHaveTextContent(names.google);
    // Where the card is chosen is the sheet's subtitle: here only the note about the device, and no second list of names.
    expect(screen.queryByText(names.cardOptions)).toBeNull();
    expect(screen.queryByText(names.cardHint)).toBeNull();
    expect(screen.getByText(names.coinHint)).toBeInTheDocument();
    expect(screen.getByText(names.walletNote)).toBeInTheDocument();
  });

  it('only the card provider: the single card shows the six marks and the device note', () => {
    render(<Ways methods={[card]} value="card" />);
    const chips = marksOf('card')?.querySelectorAll(':scope > span');
    expect(chips).toHaveLength(6);
    expect(screen.getByText(names.walletNote)).toBeInTheDocument();
  });

  it('crypto chosen: no device note', () => {
    render(<Ways methods={[card, crypto]} value="crypto" />);
    expect(marksOf('crypto')).not.toBeNull();
    expect(screen.getByText(names.coinOptions)).toBeInTheDocument();
    expect(screen.queryByText(names.walletNote)).toBeNull();
  });

  it('only the crypto provider: no device note', () => {
    render(<Ways methods={[crypto]} value="crypto" />);
    expect(screen.queryByText(names.walletNote)).toBeNull();
  });
});

describe('the device note keeps its own direction', () => {
  // Until it is translated the sentence reads in English on a right-to-left page: isolated, its full stop stays at its end.
  it.each([
    ['both providers', [card, crypto]],
    ['only the card provider', [card]],
  ] as const)('%s: the note is its own isolated run inside the muted note', (_n, methods) => {
    render(<Ways methods={methods} value="card" />);
    const note = screen.getByText(names.walletNote);
    expect(note.tagName).toBe('BDI');
    expect(note).toHaveTextContent(names.walletNote, { normalizeWhitespace: false });
    expect(note.hasAttribute('dir')).toBe(false);
    expect(note.parentElement?.tagName).toBe('SPAN');
    expect(note.parentElement?.childNodes).toHaveLength(1);
  });
});
