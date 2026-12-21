import type { ComponentType } from 'react';
import type { TopUpMethod } from '../types';
import { Amex, Bitcoin, Ethereum, Litecoin, Mastercard, Tether, Usdc, Visa } from './PayMarks';
import names from './Funds.strings.en.json';

interface Example {
  id: string;
  label: string;
  /** A drawn mark; none = a text chip with the label. */
  mark?: ComponentType;
}

// What the buyer will see on the provider's page, shown as information only: the person picks on the card or crypto
// payment page (no pre-selection). The availability response names providers and limits, never brands.
//
// Card (hosted card checkout, in USD):
// - Cards: Visa, Mastercard, American Express.
// - Alipay.
// - Apple Pay and Google Pay: the checkout session names no method types, so the checkout shows the methods turned on
//   for the account, these two wallets included. Each one appears only on a device and browser that supports it (Apple
//   Pay on Apple devices with a card in Wallet, Google Pay in a browser with a saved card); the card group says so in
//   its own note. Shown as text chips, like Alipay.
// - Not shown: methods the checkout does not offer in a USD session (Korean cards, Kakao Pay, Samsung Pay, Bancontact,
//   EPS, BLIK, WeChat Pay); add one here when the checkout offers it.
// Crypto (hosted crypto invoice, coin picked on its page): common coins as examples, "and more" said beside them.
export const payMethods = {
  card: [
    { id: 'visa', label: names.visa, mark: Visa },
    { id: 'mastercard', label: names.mastercard, mark: Mastercard },
    { id: 'amex', label: names.amex, mark: Amex },
    { id: 'alipay', label: names.alipay },
    { id: 'apple', label: names.apple },
    { id: 'google', label: names.google },
  ],
  crypto: [
    { id: 'btc', label: names.btc, mark: Bitcoin },
    { id: 'eth', label: names.eth, mark: Ethereum },
    { id: 'usdt', label: names.usdt, mark: Tether },
    { id: 'usdc', label: names.usdc, mark: Usdc },
    { id: 'ltc', label: names.ltc, mark: Litecoin },
  ],
} as const satisfies Record<TopUpMethod['key'], readonly Example[]>;
