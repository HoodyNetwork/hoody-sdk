// The official Bot, with the b on its glass and a thing in front of its right hand: for a ready-made job, for a page's
// questions. The body is the one of every Bot (botBody.tsx); the thing is a picture of its own
// (botThings.ts), loaded only where it stands. `air` leaves a little room under its feet; else it stands on the ground line.
import { hostEnv } from '@core';
import { B, BotBody } from './botBody';
import { THINGS, type BotThing } from './botThings';
import s from './BotWith.module.css';

export function BotWith({ thing, size, air = false, job, questions = false }: { thing?: BotThing | undefined; size: 32 | 64 | 96; air?: boolean; /** The slug of a ready-made Bot. */ job?: string; /** In the head of a page's questions, which has rules of its own (layouts/Faq.module.css, overlays/windowSky.css). */ questions?: boolean }) {
  if (!hostEnv().browserPage) return null;
  return (
    <span className={s.figure} data-questions-bot={questions ? '' : undefined} data-size={size} data-air={air || undefined} data-thing={thing ? '' : undefined} aria-hidden="true" data-bot-figure={job}>
      <BotBody sign={B} form="full" className={s.body} />
      {thing && <img className={s.thing} src={THINGS[thing]} alt="" />}
    </span>
  );
}
