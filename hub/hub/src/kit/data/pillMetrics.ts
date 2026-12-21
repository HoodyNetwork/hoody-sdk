// The measuring descriptors of a StatusPill and a Tag. Display.module.css .pill, .dot and .tag draw them;
// this measures them from their words, never the DOM (the Logs list sizes its Result track with it). Change the two
// together: pillMetrics.test.ts reads the CSS and fails when they differ.
import type { TextMetrics } from './DataTableLayout';

/** The face of a StatusPill and a Tag (Display.module.css). A plain value, so building TAG reads nothing at load. */
const PILL_FAMILY = '"Geist", "Twemoji Country Flags", system-ui, -apple-system, "Segoe UI", roboto, sans-serif';

// Keep the default label and its optional dot in sync with Display.module.css.
export const STATUS_PILL = {
  family: PILL_FAMILY,
  size: 12,
  weight: 500,
  trackingEm: 0,
  caps: false,
  padX: 0,
  border: 0,
  dot: 6,
  gap: 6,
} as const;

/** What a StatusPill's words take, its box included (textWidth reads it). */
export function statusPillMetrics(dot = true): TextMetrics {
  const p = STATUS_PILL;
  return {
    font: `${p.weight} ${p.size}px ${p.family}`,
    glyph: 0.6 * p.size,
    tracking: p.trackingEm * p.size,
    caps: p.caps,
    pad: 2 * p.padX + 2 * p.border + (dot ? p.dot + p.gap : 0),
  };
}

// Keep a plain Tag (no remove button) in sync with Display.module.css `.tag`.
export const TAG = {
  family: PILL_FAMILY,
  size: 12,
  weight: 500,
  padX: 4,
  border: 1,
} as const;

/** What a plain Tag's words take, its padding and border included (a DataTable 'fit' column's `fitTag`). */
export function tagMetrics(): TextMetrics {
  const g = TAG;
  return { font: `${g.weight} ${g.size}px ${g.family}`, glyph: 0.6 * g.size, pad: 2 * g.padX + 2 * g.border };
}
