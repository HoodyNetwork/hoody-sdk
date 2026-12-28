// The New schedule window: one box that says what should happen, with who does it, when and with which AI at its foot; beside it, on
// the Hoody grid, the way of this schedule as steps, its first run the biggest thing. Once it is saved the window says what was
// saved and when it runs next, never the form again. The terminal has its own drawing (New.term.tsx) of the same parts.
import { Drawer, Form, Heading, RowNote } from '@kit';
import { HGrid } from '@app/HGrid';
import { useState } from 'react';
import { AiChip, Examples, KindChip, type Made, More, type NewProps, type RoadStep, What, WhenChip, roadAfter, roadOf, useNewWindow } from './NewParts';
import type { NewForm } from './newForm';
import s from './New.module.css';

/** The Hoody H, cut in pixels: it marks the first run. */
const Mark = () => <svg viewBox="0 0 24 24" shapeRendering="crispEdges"><path d="M0 0h4v14H0zM0 18h4v6H0zM20 0h4v14h-4zM20 18h4v6h-4zM4 14h16v4H4z" /></svg>;

function Step({ step }: { step: RoadStep }) {
  return (
    <li data-lit={step.lit ? '' : undefined}>
      <span className={s.dot} aria-hidden="true">{step.lit && <Mark />}</span>
      <strong>{step.title}</strong>
      {step.big && <b className={s.big} data-long={step.big.length > 5 ? '' : undefined}>{step.big}</b>}
      {step.text && <span>{step.text}</span>}
    </li>
  );
}

/** The side of its own, on the grid. The grid's marks keep clear of the words, so it is given them once they exist. */
function Side({ title, steps }: { title: string; steps: RoadStep[] }) {
  const [words, setWords] = useState<HTMLDivElement | null>(null);
  return (
    <div className={s.side} role="group" aria-label={title}>
      <div className={s.ground}><HGrid avoid={words} /></div>
      <div ref={setWords}>
        <Heading>{title}</Heading>
        <ul className={s.road} aria-live="polite">{steps.map((x) => <Step key={x.id} step={x} />)}</ul>
      </div>
    </div>
  );
}

function Saved({ f, made }: { f: NewForm; made: Made }) {
  const { t } = f;
  return (
    <div className={s.two}>
      <div className={s.form} role="status">{/* what was saved, in its own words: no outcome, so no OutcomeBanner */}
        <p className={s.what}>{made.what}</p>
        <p className={s.when}>{made.when}</p>
        {made.left && <RowNote>{made.left}</RowNote>}
      </div>
      <Side title={t(made.kind === 'ai' ? 'nw.say' : 'nw.saved.say')} steps={roadAfter(f, made)} />
    </div>
  );
}

export function New(p: NewProps) {
  const w = useNewWindow(p);
  const { f, locked, made } = w;
  const { t } = f;
  return (
    <Drawer overlayId="schedules-new" resizeKey="schedules-new"
      isOpen
      onOpenChange={(o) => !o && p.onClose()}
      title={w.title}
      subtitle={w.subtitle}
      size="lg"
      height="fit"
      dirty={w.dirty}
      {...(p.busy || p.checking || made ? {} : { guardParams: ['edit'] })}
      busy={p.busy}
      footer={w.footer}
    >
      <div className={s.frame}>
        {made ? <Saved f={f} made={made} /> : (
          <div className={s.two}>
            <div className={s.form}>
              {w.bands}
              <Form onSubmit={() => undefined} busy={locked} lockFields={false}>
                <div className={s.box}>
                  <div className={s.lead}><What f={f} rows={4} locked={locked} /></div>
                  <div className={s.foot}>
                    <KindChip f={f} locked={locked} />
                    {f.kind !== 'script' && <WhenChip f={f} locked={locked} />}
                    {f.kind === 'ai' && <AiChip f={f} locked={locked} />}
                  </div>
                </div>
              </Form>
              {f.note && <div role="status"><RowNote>{f.note}</RowNote></div> /* a one-line hint: where the time comes from */}
              <Examples f={f} locked={locked} />
              <More f={f} locked={locked} />
            </div>
            <Side title={t('nw.say')} steps={roadOf(f)} />
          </div>
        )}
      </div>
      {w.confirm}
    </Drawer>
  );
}
