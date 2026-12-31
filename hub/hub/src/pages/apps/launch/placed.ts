// Where an opened app stands, as a place a Board tile can show, and whether the Board can show it on that computer.
import type { Target } from '@core';
import { LIVE } from '../data';
import type { OpenApp } from '../logic';
import { tileFits } from '../parts/board';
import { isOpening } from '../parts/live';
import type { StoredRow } from '../parts/recent';
import { placementOf, type Placement, type Placements } from './placement';
import type { Apps } from './useApps';

/** Samples only: an opened app's place, which live comes with the launch. */
const SAMPLE_WEB = { port: 18888, path: '/' };
/** A number of the band apps open in (8001 to 9999), the same for the same app. */
const sampleNumber = (key: string): number => 8001 + [...key].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 1900, 7);
const sampleRun = (r: OpenApp): StoredRow | undefined =>
  ({ terminal_id: sampleNumber(r.key), display: sampleNumber(r.key), web: SAMPLE_WEB }) as StoredRow;

/** The places of an opened app. */
export const placesOf = (a: Pick<Apps, 'snap'>, r: OpenApp): Placements =>
  placementOf(r, LIVE ? a.snap.runs.get(r.key) : sampleRun(r), isOpening(r.key));

/** The place of an opened app that a tile can show now, or undefined. */
export function tilePlace(a: Pick<Apps, 'snap'>, target: Target, r: OpenApp): Placement | undefined {
  const { now } = placesOf(a, r);
  return now && tileFits(target, now) ? now : undefined;
}
