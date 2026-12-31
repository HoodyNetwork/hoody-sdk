// The picture of the Free part: the Bot walks in, hops onto the server, sits down on its corner and lets its legs dangle; once the
// server is ready it jumps down and shows it. It begins when its frames are there, so that nobody misses the entrance.
import { useState } from 'react';
import box from './art/free-case.webp';
import frames from './art/bot-visit.webp';
import light from './art/free-light.webp';
import s from './bot.module.css';

export function FreeBot({ ready }: { ready: boolean }) {
  const [there, setThere] = useState(false);
  return (
    <span className={s.stage} data-ready={ready ? '' : undefined}>
      <span className={s.case}>
        <img src={box} alt="" width={340} height={200} draggable={false} />
        {ready && there && <><img className={s.lit} src={light} alt="" width={340} height={200} draggable={false} /><span className={s.led} /></>}
        {there && <span className={s.seat} />}
      </span>
      {there ? <span className={s.path}><span className={s.bot}><span className={s.pose} /></span></span> : <img hidden src={frames} alt="" onLoad={() => setThere(true)} />}
    </span>
  );
}
