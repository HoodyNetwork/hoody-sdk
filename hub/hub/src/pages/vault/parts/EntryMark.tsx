// Public identity mark for a vault entry, derived exclusively from its public name.
import { IconMark, Monogram, PixelSign } from '@kit';
import { hostEnv } from '@core';
import { isHoodyKey } from '../logic';

/** Render a vault entry's identity mark without reading or exposing its value. */
export function EntryMark({ name }: { name: string }) {
  // The same sign as in the head of the opened entry, which also says who uses it.
  if (hostEnv().browserPage === true) return <PixelSign name="lock" size={24} />;
  if (isHoodyKey(name)) return <IconMark icon="logo" tone="verdict" />;
  // The kit's one mark palette (never the accent's yellow).
  return <Monogram name={name} size="md" tintKey={name} />;
}
