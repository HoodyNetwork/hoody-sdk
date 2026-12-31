// "What you can do with Hoody": four equal cards under the servers one can pay for, for who has no server yet. They explain; the ways
// that work without a server stand in WithoutServer. A part of its own, so that it can move without touching the page.
import { useStrings } from '@kit';
import { Area } from '@kit/look';
import { useId, type ReactNode } from 'react';
import { useFreeServer, usePaysForServer } from '../data';
import ai from './art/do-ai.svg';
import bot from './art/do-bot.svg';
import computers from './art/do-computers.svg';
import web from './art/do-web.svg';
import strings from './do.strings.en.json';
import s from './do.module.css';

/** Each with its picture, and that one's width and height: light and dark are in the same file (by `color-scheme`). */
const THINGS = [['bots', bot, 136, 112], ['computers', computers, 140, 111], ['web', web, 140, 108], ['ai', ai, 140, 107]] as const;

export function WhatYouCanDo(): ReactNode {
  const t = useStrings(strings);
  const id = useId();
  // The page shows its new face while it still reads what the account has: nothing here before it is certain that there is no server.
  const pays = usePaysForServer();
  const free = useFreeServer().data;
  if (pays !== false || free !== null) return null;
  return (
    <section className={s.do} aria-labelledby={id}>
      <h2 id={id}>{t('title')}</h2>
      <div className={s.cards}>
        {THINGS.map(([thing, picture, width, height]) => (
          <Area key={thing} title={t(thing)}>
            <div className={s.thing}>
              <span className={s.picture}><img src={picture} width={width} height={height} alt="" loading="lazy" decoding="async" draggable={false} /></span>
              <p>{t(`${thing}.text`)}</p>
            </div>
          </Area>
        ))}
      </div>
    </section>
  );
}
