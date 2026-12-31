// A server in short, the same three facts wherever one of a person's servers is named: which it is, how many computers it
// holds, what it costs and what happens next. Plain props, nothing is read here: facts.ts makes them of a Machine.
import { CountryFlag, PixelSign } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import type { ReactNode } from 'react';
import { MachineArt, type ArtKind } from './MachineArt';
import { Said } from './Said';
import s from './facts.module.css';

export interface ServerFact {
  name: string;
  /** Plus, Pro, Free, Bare metal; empty: not known. */
  plan: string;
  city: string;
  country: string | null;
  /** null: its kind is not known. */
  art: ArtKind | null;
  /** Not running yet, or being stopped: its picture is pale. */
  pale: boolean;
  /** "2 of 12 computers", "Being set up"; empty: not known. */
  use: string;
  /** What stands under it where there is no bar: "No fixed limit", "Hoody AI used up". */
  useNote: string;
  noteTip?: string | undefined;
  /** How full, 0 to 1; null: no fixed number, or not known. */
  full: number | null;
  /** It changes by itself in a moment. */
  soon: boolean;
  /** More about the computers, on hover: which they are. */
  useTip: string;
  price: string;
  /** "Renews Jan 19", or why it needs the person. */
  next: string;
  nextTip: string;
  /** `next` is something only the person can solve. */
  needs: boolean;
}

/** Picture, name, plan and place. `children`: the name as a link. */
export function ServerWho({ f, children }: { f: ServerFact; children?: ReactNode }) {
  return (
    <div className={s.who}>
      <span className={s.art} data-kind={f.art ?? 'none'} data-pale={f.pale ? '' : undefined}>{f.art ? <MachineArt kind={f.art} /> : <PixelSign name="server" size={32} />}</span>
      <div>
        <h3 data-tip={f.name}>{children ?? f.name}</h3>
        <p>{f.plan}{f.plan && f.city ? ' · ' : ''}{f.city && (f.country ? <CountryFlag code={f.country}>{f.city}</CountryFlag> : f.city)}</p>
      </div>
    </div>
  );
}

export function ServerUse({ f }: { f: ServerFact }) {
  return (
    <div className={s.use}>
      {f.use && <Said tip={f.useTip} className={s.count}>{f.soon && <i className={s.soon} aria-hidden="true" />}{f.use}</Said>}
      {f.full !== null ? <span className={s.bar} aria-hidden="true"><i style={{ inlineSize: `${Math.min(1, f.full) * 100}%` }} /></span> : f.useNote && <Said tip={f.noteTip} className={s.next}>{f.useNote}</Said>}
    </div>
  );
}

export function ServerMoney({ f }: { f: ServerFact }) {
  return (
    <div className={s.money}>
      {f.price && <span>{f.price}</span>}
      {f.next && <Said tip={f.nextTip} className={f.needs ? s.why : s.next}>{f.needs && <Lamp state="needs" size={12} />}<span>{f.next}</span></Said>}
    </div>
  );
}
