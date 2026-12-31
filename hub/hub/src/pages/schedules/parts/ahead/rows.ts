// One row of the page wherever its schedule runs: the computer shown, or another running one of the realm.
import { computerSel } from '@core';
import type { PixelSignName } from '@kit';
import type { OtherRead } from '../../data';
import { type Model, type SchedRow, model } from '../../logic';
import type { Zone } from '../words';

export interface Place {
  id: string;
  name: string;
  /** How a link names it (core computerSel). */
  sel: string;
  color?: string;
  flag?: string;
  /** The clock its schedules are kept on. */
  zone: Zone;
  /** The computer the page shows: only there a row can be changed on the spot. */
  here: boolean;
}
export interface Listed extends SchedRow {
  place: Place;
  /** The row's own key on its computer. */
  own: string;
}
export interface OtherModel { place: Place; model: Model | null; failed: boolean }

/** Another computer's schedules. */
export function otherModels(list: readonly OtherRead[], mine: string): OtherModel[] {
  return list.map((o) => {
    const raw = o.raw && o.raw !== 'failed' ? o.raw : null;
    const place: Place = {
      id: o.id, name: o.name, sel: computerSel(o), here: false, zone: { offset: raw?.utcOffset ?? null, mine },
      ...(o.color ? { color: o.color } : {}), ...(o.flag ? { flag: o.flag } : {}),
    };
    return { place, model: raw ? model(raw, mine) : null, failed: o.raw === 'failed' };
  });
}

/** Its rows in this page's list. Nothing is changed from here: a press moves to that computer, where every action is. */
export const listedOf = (o: OtherModel): Listed[] =>
  (o.model?.rows ?? []).map((r) => ({ ...r, key: `${o.place.id}|${r.key}`, own: r.key, can: { history: r.can.history ?? false }, place: o.place }));

/** When a row is due, on the page's one line of time. */
export const dueAt = (r: SchedRow): number | null => ('at' in r.next ? r.next.at : r.next.k === 'due' ? (r.sched.once ?? null) : null);

/** The face of who does it: the agent, a script, a command or a web request. */
export const signOf = (src: SchedRow['src']): PixelSignName => (src === 'curl' ? 'web' : src === 'exec' ? 'scripts' : src === 'loop' || src === 'timer' ? 'ai' : 'terminal');
