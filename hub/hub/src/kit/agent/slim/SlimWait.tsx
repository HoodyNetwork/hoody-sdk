// SlimWait: a talk that is still opening, over the whole screen: its narrow head, and lines where its messages come. Same sheet, same 56 px
// and same places as SlimHead, so nothing moves when the talk itself is drawn. What is known already stands there (face, name, state,
// computer); a name nobody knows yet is a quiet bar, never a guess and never "New chat".
import { cx, IconButton } from '../../controls/Button';
import { ComputerLink } from '../../controls/ComputerLink';
import { SR_ONLY } from '../../controls/SrOnly';
import { latinDir } from '../../data/latinDir';
import { Skeleton } from '../../states/States';
import { useStrings } from '../../strings';
import kitStrings from '../../strings.en.json';
import { Face, type FaceProps } from '../../chat/Face';
import { Lamp } from '../../chat/Lamp';
import { clean, scrubSecrets } from '../code';
import strings from './slim.strings.en.json';
import s from './slim.module.css';

export interface SlimWaitProps {
  /** Whose talk it is. Absent: not known yet. */
  face?: { kind: 'bot' } | { kind: 'agent'; provider: Extract<FaceProps, { kind: 'agent' }>['provider'] } | undefined;
  /** Its name; null: not known yet. */
  title: string | null;
  state?: 'running' | 'needs' | undefined;
  /** The running computer it works on. */
  computer?: { id: string; name: string } | undefined;
  /** Back to the list. */
  onChats: () => void;
}

export function SlimWait({ face, title, state, computer, onChats }: SlimWaitProps) {
  const t = useStrings(strings);
  const k = useStrings(kitStrings);
  const name = title?.trim() ? clean(scrubSecrets(title), 140).text : '';
  return (
    <div className={s.layer} data-hub-talk-wait="">
      <header className={s.head} data-slim-wait="" aria-busy="true">
        <span className={s.chats}><IconButton icon="arrow-left" size="sm" label={t('head.chats')} onPress={onChats} /></span>
        <h2 className={s.titleWrap}>
          <span className={cx(s.title, s.waits)}>
            <span className={s.face}>
              {!name || !face ? <span className={s.noFace} aria-hidden="true" />
                : face.kind === 'bot' ? <Face kind="bot" name={title ?? name} size={20} /> : <Face kind="agent" provider={face.provider} size={20} />}
            </span>
            {name
              ? <span className={s.name} dir={latinDir(name)} translate="no">{name}</span>
              : <span className={s.name}><span className={SR_ONLY}>{k('state.loading')}</span><span className={s.noName} aria-hidden="true" /></span>}
            <span className={s.sub}>
              {name && computer?.name ? <>
                {state ? <span className={s.state} data-state={state}><Lamp state={state === 'needs' ? 'needs' : 'working'} />{t(`state.${state}`)}</span> : <span className={s.dot} data-state="running" aria-hidden="true" />}
                <span className={s.where} translate="no"><ComputerLink plain name={computer.name} id={computer.id} /></span>
              </> : <span className={s.noPlace} aria-hidden="true" />}
            </span>
          </span>
        </h2>
      </header>
      <div className={s.coming}><Skeleton variant="detail" rows={6} /></div>
    </div>
  );
}
