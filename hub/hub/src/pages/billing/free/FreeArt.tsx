// The picture of the Free part, alone in this file so that another one can take its place: the Bot that sits on the server and waits
// (FreeBot.tsx). Who wants no motion sees its last moment, standing still. It only repeats the words beside it.
import silver from './art/free-silver.webp';
import { FreeBot } from './FreeBot';
import s from './art.module.css';

/** The large picture beside the words. */
export function FreeArt({ ready }: { ready: boolean }) {
  return <span className={s.art} aria-hidden="true"><FreeBot key={String(ready)} ready={ready} /></span>;
}

/** The silver server alone, as wide as its place: small beside the line of who has one. */
export function FreeMachine() {
  return <img className={s.machine} src={silver} alt="" width={480} height={283} draggable={false} />;
}
