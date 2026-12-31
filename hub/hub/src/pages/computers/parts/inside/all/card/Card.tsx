// The card of a computer. With many computers on the page each has the small one: its name, its state and its counts.
import { useContext } from 'react';
import { SizeContext } from '../Group';
import type { CardProps } from './bits';
import { Counts } from './Counts';
import { Groups } from './Groups';

export function Card(p: CardProps) {
  return useContext(SizeContext) === 'line' ? <Counts {...p} /> : <Groups {...p} />;
}
