// A Bot's small mark in the Feed's settings: the same head with the same sign as everywhere (kit/BotMark.tsx).
import { BotMark } from '@kit';

export function Mark({ name }: { name: string }) {
  return <BotMark name={name} />;
}
