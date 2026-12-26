// Whether a chat's model reads pictures, from the agent's own model list. Only a list that says what the model takes, and no
// picture in it, says no: an empty or missing list is "unknown" on the agent (as kit/pickers/modelPickLogic.ts reads it).
import type { providers } from '@core';

export function seesNoPictures(cat: providers.Catalogue | null | undefined, spec: string | null): boolean {
  const takes = spec === null ? undefined : (cat?.bySpec[spec] as { input_modalities?: unknown } | undefined)?.input_modalities;
  return Array.isArray(takes) && takes.length > 0 && !takes.includes('image');
}
