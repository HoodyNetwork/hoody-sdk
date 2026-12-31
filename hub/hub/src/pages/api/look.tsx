// Stand-ins for the shared look parts until src/kit/look is in this copy.
import { PixelSign, type PixelSignName } from '@kit';
import type { ReactNode } from 'react';
import s from './desk.module.css';

export function PageLead({ title, sentence, children }: { title: string; sentence: string; children: ReactNode }) {
  return (
    <header className={s.lead}>
      <h1>{title}</h1>
      <p>{sentence}</p>
      <div className={s.leadActs}>{children}</div>
    </header>
  );
}

export function Area({ id, sign, title, count, action, children }: { id: string; sign: PixelSignName; title: string; count?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className={s.area} aria-labelledby={`${id}-title`}>
      <div className={s.areaIn}>
        <div className={s.areaHead}>
          <PixelSign name={sign} size={20} />
          <h2 id={`${id}-title`}>{title}</h2>
          {count !== undefined && <span className={s.count}>{count}</span>}
          <span className={s.room} />
          {action}
        </div>
        {children}
      </div>
    </section>
  );
}
