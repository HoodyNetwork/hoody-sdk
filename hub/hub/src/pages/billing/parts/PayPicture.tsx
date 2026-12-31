// The two ways to pay, as signs of the Hub: a bank card, and coins.
import { PixelSign } from '@kit';
import type { TopUpMethod } from '../types';
import s from './Funds.module.css';

const SIGN = { card: 'paycard', crypto: 'coin' } as const satisfies Record<TopUpMethod['key'], string>;

export const PayPicture = ({ kind }: { kind: TopUpMethod['key'] }) => <PixelSign name={SIGN[kind]} size={32} className={s.picture} />;
