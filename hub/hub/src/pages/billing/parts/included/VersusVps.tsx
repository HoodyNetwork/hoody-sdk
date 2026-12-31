// The website's "Hoody vs VPS": one server, and the computers one runs on it. Only explains: nothing is bought here.
import { Dialog, Icon, PixelSign, SegmentedControl, useStrings } from '@kit';
import { useState } from 'react';
import { kindOf, type IncludedProps } from './Included';
import strings from './strings.en.json';
import s from './included.module.css';

/** A whole machine has no fixed number: three computers and an open end stand for it. */
const OPEN_END = 3;

export function VersusVps({ plans, draw, onClose }: Pick<IncludedProps, 'plans' | 'draw'> & { onClose: () => void }) {
  const w = useStrings(strings);
  const choices = [...plans.map((p) => ({ id: p.id, name: p.title, kind: kindOf(p), computers: p.computers })), { id: 'bare', name: w('bare'), kind: 'bare' as const, computers: null }];
  const [asked, setAsked] = useState<string | null>(null);
  const one = choices.find((c) => c.id === asked) ?? choices[0]!;
  return (
    <Dialog overlayId="billing-vs-vps" isOpen onOpenChange={(open) => { if (!open) onClose(); }} sign="server" scene="server" title={w('vs.title')} why={w('vs.why')} cancelLabel={w('close')}>
      <div className={s.versus}>
        <SegmentedControl<string> label={w('vs.plan')} fit="content" value={one.id} onChange={setAsked} items={choices.map((c) => ({ id: c.id, label: c.name }))} />
        <div className={s.stage}>
          <figure><span className={s.host}>{draw(one.kind)}</span><figcaption>{w('vs.server', { name: one.name })}</figcaption></figure>
          <Icon name="arrow-right" />
          <figure>
            <span className={s.fleet} aria-hidden="true">
              {Array.from({ length: one.computers ?? OPEN_END }, (_, i) => <PixelSign key={i} name="computer" size={24} />)}
              {one.computers === null && <b>...</b>}
            </span>
            <figcaption>{one.computers === null ? w('vs.any') : w('vs.upTo', { count: one.computers })}</figcaption>
          </figure>
        </div>
        <p>{w('vs.share')}</p>
        <p>{w('vs.agent')}</p>
      </div>
    </Dialog>
  );
}
