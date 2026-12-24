import { ComputerLetter } from '@kit';

/** This page's rows and heads carry the item itself: the kit's computer letter for it. */
export function MachineMark({ item, large }: { item: { name: string; color?: string }; large?: boolean }) {
  return <ComputerLetter name={item.name} color={item.color} size={large ? 'lg' : 'md'} />;
}
