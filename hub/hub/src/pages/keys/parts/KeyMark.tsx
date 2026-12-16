import { Monogram } from "@kit";

// The kit's one mark palette (the same five tints as the other pages' marks; never yellow, the accent's colour).
// The immutable ID chooses the tint even when an alias is changed or two names match.
export function keyMark(id: string, name: string) {
  return <Monogram name={name} size="lg" tintKey={id} />;
}
