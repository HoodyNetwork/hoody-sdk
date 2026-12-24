// What the "What it opens" fields hold while a person fills them in, and the target they make.
import type { Listener } from '@core';
import { isPort, pathOk, portReserved, type AddressTarget } from './logic';

/** `pick`: a listening app's port as text, 'port' (typed), 'script', or null: not chosen yet (the first running app then). */
export interface OpensDraft {
  readonly pick: string | null;
  readonly port: string;
  readonly path: string;
  readonly https: boolean;
}
export const EMPTY_DRAFT: OpensDraft = { pick: null, port: '', path: '', https: false };

/** The draft a target reads back as: a port nothing listens on is a typed one. */
export const draftOf = (x: AddressTarget): OpensDraft =>
  x.protocol === 'exec' ? { ...EMPTY_DRAFT, pick: 'script', path: x.path } : { ...EMPTY_DRAFT, pick: String(x.port), port: String(x.port), https: x.protocol === 'https' };

/** The apps an address can open: the person's own web apps, never one of Hoody's own programs. */
export const appsOf = (yours: readonly Listener[] | undefined): readonly Listener[] => (yours ?? []).filter((l) => l.kind === 'web' && !l.kit);

/** What is chosen now: the picked app while it still listens, else its port as a typed one; nothing chosen: the first app an
 *  address can open. */
export function pickedOf(d: OpensDraft, apps: readonly Listener[]): string {
  if (d.pick === 'port' || d.pick === 'script') return d.pick;
  if (d.pick === null) return String(apps.find((l) => !portReserved(l.port))?.port ?? 'port');
  return apps.some((l) => String(l.port) === d.pick) ? d.pick : 'port';
}
/** The draft with another choice. A picked app's port is kept as the typed one too: on a computer where nothing listens on
 *  it, the address still opens the port that was picked. */
export const pickIn = (d: OpensDraft, pick: string): OpensDraft => ({ ...d, pick, port: pick === 'port' || pick === 'script' ? d.port : pick });
/** The computer's apps are still read, so what is picked may be one of them. */
export const opensReading = (d: OpensDraft, reading: boolean): boolean => reading && d.pick !== 'port' && d.pick !== 'script';
const portOf = (v: string): number | null => {
  const n = /^[0-9]{1,5}$/.test(v) ? Number(v) : 0;
  return isPort(n) ? n : null;
};
/** The target the draft makes, or null while it is not complete. */
export function targetOfDraft(d: OpensDraft, apps: readonly Listener[]): AddressTarget | null {
  const picked = pickedOf(d, apps);
  if (picked === 'script') return pathOk(d.path) ? { protocol: 'exec', path: d.path } : null;
  const port = portOf(picked === 'port' ? d.port : picked);
  return port === null ? null : { protocol: d.https ? 'https' : 'http', port };
}
