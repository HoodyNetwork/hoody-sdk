// The last card of Plans: every question somebody has before buying, answered in place (owner, 2026-12-30). A press opens an answer
// under its question; several may stay open. A wide card has the groups in two columns, a narrower one each name beside its questions.
import { Button, Disclosure, Link, LinkButton, askOn, useAskDock, useLiveLocation, useStrings } from '@kit';
import { Area } from '@kit/look';
import { links as support } from '../../support/links';
import { links } from '../links';
import type { T } from '../parts/Bits';
import { answerGroups } from './answers';
import strings from './strings.en.json';
import s from './answers.module.css';

export function Answers({ t }: { t: T }) {
  const w = useStrings(strings);
  const dock = useAskDock();
  const { pathname, searchStr } = useLiveLocation()();
  const groups = answerGroups(t, w, links.funds(pathname + searchStr));
  return (
    <Area id="answers" className={s.card!} title={w('title')}
      foot={<span className={s.else}>{w('else')} <LinkButton size="sm" href={support.newTicket}>{w('else.support')}</LinkButton>{askOn() && <Button size="sm" onPress={() => { dock.open(); }}>{w('else.ai')}</Button>}</span>}>
      <div className={s.groups}>
        {[groups.slice(0, 2), groups.slice(2)].map((side, i) => (
          <div key={i} className={s.side}>
            {side.map((g) => (
              <section key={g.id} className={s.group} aria-label={g.title}>
                <h3>{g.title}</h3>
                <div className={s.asks}>
                  {g.items.map((item) => (
                    <Disclosure key={item.id} title={item.q} level={4} className={s.one!}>
                      <div className={s.answer}>
                        <p>{item.a}</p>
                        {item.action && <Link href={item.action.href} variant="nav">{item.action.label}</Link>}
                      </div>
                    </Disclosure>
                  ))}
                </div>
              </section>
            ))}
          </div>
        ))}
      </div>
    </Area>
  );
}
