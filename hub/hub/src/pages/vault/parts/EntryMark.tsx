// Public identity mark for a vault entry, derived exclusively from its public name.
import { IconMark, Monogram } from '@kit';
import { isHoodyKey } from '../logic';

/** Render a vault entry's identity mark without reading or exposing its value. */
export function EntryMark({ name }: { name: string }) {
  if (isHoodyKey(name)) return <IconMark icon="logo" tone="verdict" />;
  // The kit's one mark palette (never the accent's yellow).
  return <Monogram name={name} size="md" tintKey={name} />;
}
