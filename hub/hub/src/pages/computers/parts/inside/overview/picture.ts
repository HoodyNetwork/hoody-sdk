// The last picture of a computer's desktop. Nothing takes one by itself: one is made when the person takes a picture, and one when a
// desktop that was shown live is paused, so its place shows what was there. They stay in this page's memory, one per computer.
import { useCallback, useSyncExternalStore } from 'react';
import { alive, isoTime, onAuthPurge, save, subjectOf, targetOf, useKnownVersion } from '@core';
import { showErrorToast, useStrings } from '@kit';
import { captureDisplay, SHOT_BYTES, shotCtx, ShotError } from '../../../../../kit/agent/displayShot';
import type { Computer } from '../../../types';
import { computerKey, slotEpoch } from '../../desktopSlots';
import strings from './strings.en.json';

export interface LastPicture { url: string; at: number; display: number; /** The computer's run it was taken in (desktopSlots slotEpoch). */ epoch: string }

let kept: ReadonlyMap<string, LastPicture> = new Map();
const listeners = new Set<() => void>();
const publish = (next: ReadonlyMap<string, LastPicture>) => { kept = next; for (const tell of listeners) tell(); };
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
onAuthPurge(() => {
  for (const { url } of kept.values()) URL.revokeObjectURL(url);
  publish(new Map());
});

// How often a computer's picture was dropped: one that was still being taken then is not kept either.
const drops = new Map<string, number>();
/** The computer stops, starts or restarts: what stood on its desktop is gone, so the next run never begins with that picture. */
export function dropPicture(id: string): void {
  drops.set(id, (drops.get(id) ?? 0) + 1);
  const old = kept.get(id);
  if (!old) return;
  const next = new Map(kept);
  next.delete(id);
  publish(next);
  URL.revokeObjectURL(old.url);
}

/** The last picture of this display of the computer. While it runs, never one from before it was last seen off: what was open then is gone. */
export function useLastPicture(c: Computer, display: number, runs: boolean): LastPicture | null {
  const { id } = c;
  const last = useSyncExternalStore(subscribe, useCallback(() => kept.get(id) ?? null, [id]));
  // A restart this page did not see: the computer's own start time, where the Hub has it already. Nothing is asked for it here.
  const started = isoTime(useKnownVersion(id)?.started ?? '');
  if (last?.display !== display) return null;
  return runs && (last.epoch !== slotEpoch(computerKey(c)) || (started ?? 0) > last.at) ? null : last;
}

/** One picture of a display that runs, kept as its last one. Rejects with a ShotError. */
export async function takePicture(c: Computer, display: number): Promise<File> {
  const target = targetOf(subjectOf(c));
  const ctx = shotCtx(target);
  const epoch = slotEpoch(computerKey(c));
  const dropped = drops.get(c.id);
  const file = await captureDisplay(target, display, { ctx });
  const url = URL.createObjectURL(file);
  // Kept once it can be drawn, so its place never shows a broken picture.
  const image = new Image();
  image.src = url;
  try { await image.decode(); } catch (e) { URL.revokeObjectURL(url); throw new ShotError('notImage', e); }
  // Signed out meanwhile: nothing of that account is kept.
  if (!alive(ctx)) { URL.revokeObjectURL(url); throw new ShotError('stale'); }
  // Of a run that ended meanwhile: the person still gets the file, the place does not show it.
  if (drops.get(c.id) !== dropped) { URL.revokeObjectURL(url); return file; }
  const old = kept.get(c.id);
  publish(new Map(kept).set(c.id, { url, at: Date.now(), display, epoch }));
  if (old) URL.revokeObjectURL(old.url);
  return file;
}

/** "Take a picture": one picture, kept as the last one and saved on this device. */
export function useSavePicture(c: Computer, display: number): () => Promise<void> {
  const t = useStrings(strings);
  return async () => {
    try {
      const file = await takePicture(c, display);
      const saved = save(file.name, [file], { maxBytes: SHOT_BYTES, type: 'image/png' });
      if ('refused' in saved) throw { code: saved.refused };
    } catch (e) { if (!(e instanceof ShotError && e.why === 'stale')) showErrorToast(t('desk.shotFailed'), e); }
  };
}
