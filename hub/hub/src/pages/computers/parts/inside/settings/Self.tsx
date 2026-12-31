// The computer itself: its screen in its own colour, its name to type over, its colour to press, its project and realms.
import { Button, IconButton, Outcome, TextField, Tooltip, normalizeHexColor, PRESET_COLORS, useStrings, type MenuEntry } from '@kit';
import { computerColor, computersList } from '@core';
import { Area } from '@kit/look';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import colourWords from '../../../../../kit/forms/ColorPicker.strings.en.json';
import { useComputers, useLastPrograms, useRename, useSetColour, useShownRealm } from '../../../data';
import { cleanRename } from '../../../logic';
import page from '../../../strings.en.json';
import type { Computer, Project, Realm } from '../../../types';
import { Held } from '../../Held';
import { ProjectFact } from '../../Overview';
import { RealmsLine } from '../../RealmsLine';
import { useRunner } from '../../runner';
import { Screen, useLight } from '../../wall/Screen';
import s from './settings.module.css';
import strings from './strings.en.json';

type Act = Exclude<MenuEntry, '-'>;

/** Both computers lists are read again after an answer, so the page shows what the change left. */
function useReread(): () => void {
  const list = useComputers();
  const read = useRef(list.refetch);
  read.current = list.refetch;
  return useCallback(() => {
    void computersList.invalidate();
    void read.current();
  }, []);
}

function Name({ c, rename }: { c: Computer; rename: Act | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const reread = useReread();
  const run = useRunner(useRename(), { lock: 'computer.rename', pick: (i) => i.computer === c.id, vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }) });
  const [name, setName] = useState(c.name);
  // The name the server just took: nothing is left to save while the list is still read again.
  const [taken, setTaken] = useState<string | null>(null);
  useEffect(() => { setName(c.name); setTaken(null); }, [c.name]);
  const off = !rename || rename.isDisabled === true;
  const clean = cleanRename(name);
  const changed = name !== (taken ?? c.name);
  const can = !off && !run.held && !run.busy && changed && clean !== null && clean !== '' && clean !== (taken ?? c.name);
  const save = () => {
    if (!can || !clean) return;
    void run.run({ id: c.id, name: clean }).then((r) => {
      if (r.outcome !== 'done') return;
      setTaken(clean);
      setName(clean);
      reread();
    });
  };
  const cancel = () => { setName(taken ?? c.name); run.reset(); };
  return (
    <div>
      <span className={s.word}>{tp('field.name')}</span>
      <div className={s.nameField} title={off ? rename?.disabledReason : undefined}>
        <TextField aria-label={tp('rename.label')} value={name} onChange={setName} onEnter={save} isDisabled={off || run.busy || !!run.held}
          onKeyDown={(e) => { if (e.key === 'Escape' && changed) cancel(); else e.continuePropagation(); }}
          errorMessage={changed && name.trim() && !clean ? tp('field.nameRule') : undefined} />
        {changed && !run.held ? (
          <>
            <Button size="sm" onPress={save} busy={run.busy} isDisabled={!can}>{t('name.save')}</Button>
            <Button size="sm" variant="ghost" onPress={cancel} isDisabled={run.busy}>{t('name.cancel')}</Button>
          </>
        ) : null}
      </div>
      {run.held ? (
        <div className={s.below}>
          <Held kind="rename" name={String(run.held.name ?? '')} elsewhere={run.elsewhere} onCheck={async () => { await run.check(); reread(); }} onDismiss={run.dismiss} />
        </div>
      ) : run.outcome && run.outcome.kind !== 'done' ? <div className={s.below}><Outcome outcome={run.outcome} /></div> : null}
    </div>
  );
}

function Colour({ c, onOther }: { c: Computer; onOther: (() => void) | undefined }) {
  const t = useStrings(strings);
  const tp = useStrings(page);
  const tc = useStrings(colourWords) as (key: string) => string;
  const reread = useReread();
  const run = useRunner(useSetColour(), { lock: 'computer.colour', pick: (i) => i.computer === c.id, vars: (i) => ({ id: String(i.computer ?? ''), color: String(i.color ?? '') }) });
  const now = computerColor(c);
  // The colour the server just took counts at once; the list's own next value replaces it.
  const [taken, setTaken] = useState<string | null>(null);
  useEffect(() => setTaken(null), [now]);
  const own = taken ?? (now ? normalizeHexColor(now) ?? now : null);
  const ready = PRESET_COLORS.map((p) => normalizeHexColor(p) ?? p);
  // A colour of the person's own stands first, before the ready ones, and stays there when another is pressed: the way
  // back is in the row, and no square moves under the pointer.
  const [kept, setKept] = useState<string | null>(null);
  if (own && own !== kept && !ready.some((p) => p === own)) setKept(own);
  const all = kept ? [kept, ...ready] : ready;
  const word = (hex: string) => (`cp.c.${hex.slice(1)}` in colourWords ? tc(`cp.c.${hex.slice(1)}`) : hex);
  const pick = (hex: string) => {
    if (hex !== own) void run.run({ id: c.id, color: hex }).then((r) => {
      if (r.outcome !== 'done') return;
      setTaken(hex);
      reread();
    });
  };
  const dye = (hex: string) => ({ '--dye': hex }) as CSSProperties;
  return (
    <div className={s.dyes}>
      <span className={s.word}>{tp('detail.colour')}</span>
      <div className={s.swatches} role="group" aria-label={tp('colour.title', { name: c.name })}>
        {onOther ? all.map((hex) => (
          <button key={hex} type="button" className={s.swatch} style={dye(hex)} title={word(hex)} aria-label={t('colour.pick', { name: c.name, colour: word(hex) })} aria-pressed={hex === own} disabled={run.busy || !!run.held} onClick={() => pick(hex)}><span /></button>
        )) : own ? <span className={s.swatch} style={dye(own)} role="img" aria-label={word(own)}><span /></span> : null}
        {onOther ? (
          <Tooltip content={t('colour.other')}>
            <IconButton icon="plus" size="sm" variant="ghost" label={t('colour.other')} onPress={onOther} />
          </Tooltip>
        ) : null}
      </div>
      {run.held ? (
        <div className={s.below}>
          <Held kind="colour" name={c.name} elsewhere={run.elsewhere} onCheck={async () => { await run.check(); reread(); }} onDismiss={run.dismiss} />
        </div>
      ) : run.outcome && run.outcome.kind !== 'done' ? <div className={s.below}><Outcome outcome={run.outcome} /></div> : null}
    </div>
  );
}

export function Self({ c, projects, realms, rename, onColour, onRealms }: {
  c: Computer;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  rename: Act | undefined;
  onColour: (() => void) | undefined;
  onRealms: (() => void) | undefined;
}) {
  const tp = useStrings(page);
  const light = useLight(c, undefined);
  const programs = useLastPrograms(c);
  const shown = useShownRealm();
  return (
    <Area id="about" title={tp('set.about')} className={s.head ?? ''}>
      <div className={s.self}>
        <div className={s.picture}><Screen c={c} light={light} programs={programs} large /></div>
        <div className={s.about}>
          <Name c={c} rename={rename} />
          <Colour c={c} onOther={onColour} />
          <div className={s.pair}>
            <div><span className={s.word}>{tp('fact.project')}</span><ProjectFact id={c.project_id} projects={projects} /></div>
            <div><span className={s.word}>{tp('fact.realms')}</span><RealmsLine ids={c.realm_ids ?? []} realms={realms} shown={shown} name={c.name} {...(onRealms ? { onManage: onRealms } : {})} /></div>
          </div>
        </div>
      </div>
    </Area>
  );
}
