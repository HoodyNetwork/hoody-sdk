// The place Overview of an opened computer, in the browser: its live desktop large with its programs, what goes on on it now, one
// field to run a command or ask, then its server and its history side by side. The page's frame has the name, the state and the computer's menu.
import { ShutOutState, useShutCheck, useStrings, type PrimaryAction } from '@kit';
import { useRef, useState } from 'react';
import { subjectOf, targetOf } from '../../../data';
import { bucket, dateOf, dayText, failureOf, withoutKit } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer, Project, Realm } from '../../../types';
import copyStrings from '../../CopyRules.strings.en.json';
import { busyKey, type OpState } from '../../ops';
import { useLight } from '../../wall/Screen';
import { useKitForm, useKitParts } from '../kit/Kit';
import { History } from './Events';
import { Monitor } from './Monitor';
import { Now, WhileOff } from './Now';
import s from './overview.module.css';
import { RunOrAsk } from './RunOrAsk';
import strings from './strings.en.json';
import { Where } from './Where';

export interface OverviewPlaceProps {
  c: Computer;
  /** The start, stop or restart that is out or held. */
  op: OpState | undefined;
  /** The computer's one decisive action (DetailView `main`): on the dark screen it is Start, Resume or Restart. */
  main: PrimaryAction | undefined;
  rereads?: { current: boolean } | undefined;
  usageOn: boolean;
  onUsageOn: (on: boolean) => void;
  /** Reads the computers again after an uncertain run. */
  onCheck: () => void;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  onRealms: (() => void) | undefined;
}

export function OverviewPlace({ c, op, main, rereads, usageOn, onUsageOn, onCheck, projects, realms, onRealms }: OverviewPlaceProps) {
  const tp = useStrings(pageStrings);
  const light = useLight(c, op);
  // Without the Hoody Kit nothing of it can be seen or run from here: its screen says so, once.
  const bare = light === 'on' && withoutKit(c);
  const on = light === 'on' && !bare;
  const subject = subjectOf(c), shut = useShutCheck(on && subject.server ? targetOf(subject) : null);
  const wakes = bucket(c.status) === 'running' ? undefined : main;
  const reason = useReason(c, bare, !!wakes);
  // The whole list is open: only the list grows. The screen keeps the shape it had at the press.
  const stage = useRef<HTMLDivElement | null>(null);
  const [kept, setKept] = useState<{ id: string; shape: string } | null>(null);
  const onAll = (open: boolean) => {
    const box = open ? stage.current?.querySelector('figure')?.getBoundingClientRect() : undefined;
    setKept(box?.height ? { id: c.id, shape: `${box.width} / ${box.height}` } : null);
  };
  const form = useKitForm();
  const kit = useKitParts(c, form);
  return (
    <div className={s.place}>
      {/* The access rules keep this Hub out: the reason and the way to them, in the place of everything that needs its programs. */}
      {shut ? <ShutOutState computers={[{ computer: c.id, name: c.name }]} /> : <>
      {on ||(light === 'off' && !withoutKit(c)) ? <RunOrAsk key={c.id} c={c} running={on} onCheck={onCheck} /> : null}
      {form === 'tags' && kit ? <div>{kit.row}{kit.all}</div> : null}
      </>}
      {/* Without a screen there is nothing for the two cards to stand beside. */}
      <div className={shut ? undefined : s.wide}>
      {shut ? null : <div ref={stage} className={s.stage} data-off={on ? undefined : ''} data-alone={light === 'wait' ? '' : undefined}>
        <div className={s.left}>
          <Monitor key={c.id} c={c} light={light} bare={bare} doing={op?.kind === 'busy' ? tp(busyKey(op)) : undefined} reason={reason} wakes={wakes} shape={on && kept?.id === c.id ? kept.shape : undefined} {...(form === 'bar' && kit ? { bar: kit.row, programs: kit.all } : {})} />        </div>
        {on ? <Now key={c.id} c={c} onAll={onAll} /> : light === 'wait' ? null : <WhileOff key={c.id} c={c} kind={bare ? 'bare' : light === 'bad' || c.server_expired ? 'failed' : 'off'} />}
      </div>}
      <div className={s.below}>
        <Where c={c} usageOn={usageOn} onUsageOn={onUsageOn} rereads={rereads} projects={projects} realms={realms} onRealms={onRealms} />
        <History key={c.id} c={c} />
      </div>
      </div>
    </div>
  );
}

/** Why nothing shows on the screen: no kit, its server ended, why it failed, or that this sign-in may not start it. */
function useReason(c: Computer, bare: boolean, mayWake: boolean): string | null {
  const t = useStrings(pageStrings);
  const own = useStrings(strings);
  const copy = useStrings(copyStrings);
  if (bare) return t('run.noKit.body');
  if (c.server_expired) {
    const at = dateOf(c.server_expired_at);
    return at ? t('ov.expiredBand', { name: c.name, date: dayText(at) }) : t('ov.expiredBandNoDate', { name: c.name });
  }
  const code = failureOf(c);
  if (code) return `${t(`ov.failed.${code}`)}${code === 'COPY_FAILED' ? ` ${copy('failed.why')}` : ''}`;
  return mayWake || bucket(c.status) === 'running' ? null : own('off.noRight', { name: c.name });
}

