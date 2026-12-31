// The New schedule window: what should happen, when, and who does it, in that order; at its foot the first run. Once it is saved the
// window says what was saved and when it runs next, never the form again. The terminal has its own drawing (New.term.tsx).
import { Disclosure, Drawer, Form, PixelSign, Row, RowNote, TextButton } from '@kit';
import { ThingTiles } from '@kit/look';
import { useState } from 'react';
import { CHOICES } from '../newTime';
import { Choice } from './Choice';
import { AiField } from './NewAi';
import { KINDS, KIND_WORD, Lasts, MARK, type Made, More, type NewProps, type RoadStep, What, WhenDetails, roadAfter, roadOf, useNewWindow } from './NewParts';
import { EXAMPLES, type NewForm, choiceWords, whenWords } from './newForm';
import s from './Window.module.css';

/** The first run as the one thing to take away; the way there and how to stop it are one press further. */
function Outcome({ f, steps }: { f: NewForm; steps: RoadStep[] }) {
  const run = steps.find((x) => x.lit);
  const rest = steps.filter((x) => !x.lit);
  return (
    <div className={s.outcome}>
      {run && (
        <div className={s.first} aria-live="polite">
          <PixelSign name="clock" size={24} />
          <strong>{run.title}</strong>
          <p>{run.big && <b>{run.big}</b>}{run.text}</p>
        </div>
      )}
      {rest.length > 0 && (
        <Disclosure title={f.t('nw.say')}>
          <ul className={s.steps}>{rest.map((x) => <li key={x.id}><strong>{x.title}</strong>{x.text && <span>{x.text}</span>}</li>)}</ul>
        </Disclosure>
      )}
    </div>
  );
}

function Saved({ f, made }: { f: NewForm; made: Made }) {
  return (
    <div className={s.blocks}>
      <div className={s.field} role="status">{/* what was saved, in its own words: no outcome, so no OutcomeBanner */}
        <p className={s.what}>{made.what}</p>
        <p className={s.when}>{made.when}</p>
        {made.left && <RowNote>{made.left}</RowNote>}
      </div>
      <Outcome f={f} steps={roadAfter(f, made)} />
    </div>
  );
}

/** When it runs: the choice, and beside or below it what belongs to that choice. */
function When({ f, locked, onOpenChat }: { f: NewForm; locked: boolean; onOpenChat?: (() => void) | undefined }) {
  const { t } = f;
  /** Chosen or confirmed by hand since the window opened: the keyboard goes into its field. */
  const [touched, setTouched] = useState(false);
  const c = f.fields.c;
  const wide = c === 'weekly' || c === 'monthly' || c === 'custom' || c === 'once';
  return (
    <>
      {/* While changed words are read again, the list says that and not the time of the words before. */}
      <Choice label={t('e.when')} placeholder={f.whenLine} isDisabled={locked} value={f.chosen && !f.reading ? c : undefined}
        options={CHOICES[f.kind].map((x) => ({ value: x, label: choiceWords(t, x) }))}
        onChange={(x) => { f.setFields({ c: x }); setTouched(true); }} />
      {/* What is on its way is not changed any more: these lock with the rest. */}
      {f.chosen && <div className={wide ? s.wide : undefined} inert={locked} data-locked={locked ? '' : undefined}><WhenDetails f={f} focus={touched} /></div>}
      {f.kind === 'ai' && f.when?.k === 'every' && <div className={s.wide} inert={locked} data-locked={locked ? '' : undefined}><Lasts f={f} />{f.chat && onOpenChat && <p className={s.soft}><TextButton onPress={onOpenChat}>{t('nw.lasts.open')}</TextButton></p>}</div>}
      {f.note && <div className={s.wide} role="status"><Row gap={2} align="center" wrap><RowNote>{f.note}</RowNote>{f.confirm && <TextButton onPress={() => { f.confirm?.(); setTouched(true); }} isDisabled={locked}>{t('nw.when.right')}</TextButton>}</Row></div> /* a one-line hint: where the time comes from */}
    </>
  );
}

export function New(p: NewProps) {
  const w = useNewWindow(p);
  const { f, locked, made } = w;
  const { t } = f;
  return (
    <Drawer sign="schedule" overlayId="schedules-new" resizeKey="schedules-new" className={s.window}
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
      {made ? <Saved f={f} made={made} /> : (
        <Form onSubmit={() => undefined} busy={locked} lockFields={false}>
          <div className={s.blocks}>
            {w.bands}
            <What f={f} rows={3} locked={locked} />
            {f.kind === 'ai' && f.what === '' && !locked && (
              <div className={s.examples}>
                <span className={s.soft}>{t('nw.ex')}</span>
                <ThingTiles label={t('nw.ex')} items={EXAMPLES.map((e) => ({ id: e.id, sign: 'ai' as const, name: t(`nw.ex.${e.id}`), words: whenWords(t, e.when, f.zone.mine), onPress: () => f.pick(e.id) }))} />
              </div>
            )}
            {f.kind !== 'script' && <div className={s.pair} data-open={f.chosen ? undefined : ''}><When key={f.kind} f={f} locked={locked} onOpenChat={p.onOpenChat} /></div>}
            <div className={s.pair}>
              <Choice label={t('nw.kind')} isDisabled={locked} value={f.kind} onChange={(k) => f.setKind(k)}
                options={KINDS.map((k) => ({ value: k, label: t(KIND_WORD[k]), icon: MARK[k] }))} />
              {f.kind === 'ai' && <AiField f={f} locked={locked} />}
            </div>
            <More f={f} locked={locked} />
            <Outcome f={f} steps={roadOf(f)} />
          </div>
        </Form>
      )}
      {w.confirm}
    </Drawer>
  );
}
