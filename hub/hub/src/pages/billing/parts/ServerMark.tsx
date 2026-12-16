import { Monogram } from '@kit';

const tints = ['green', 'purple', 'teal', 'orange', 'pink', 'yellow'] as const;

/** The same named server reads alike in the schedule, subscriptions and AI allowances. */
export function ServerMark({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' | 'lg' }) {
  let hash = 0;
  for (const letter of name) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return <Monogram name={name} size={size} tint={tints[hash % tints.length]} />;
}
