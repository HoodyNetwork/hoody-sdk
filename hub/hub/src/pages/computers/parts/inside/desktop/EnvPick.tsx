// A desktop's environment (Xfce, MATE): the field beside the desktop's name, which always stands there, and the choice before a
// desktop is opened for the first time. Desktop.tsx says which one runs and what a press does.
import { Button, hubLocale, Row, useStrings } from '@kit';
import { Pick } from '@kit/pick';
import type { DesktopEnv } from '../../../desktop';
import { DESKTOP_ENV_PROGRAMS } from '../../../desktop';
import page from '../../../strings.en.json';
import d from './desktop.module.css';
import signs from './envSigns.json';
import strings from './strings.en.json';

/** The sign of an environment, in the colour of the words beside it: Xfce's own (Simple Icons, CC0), and MATE's ring and arrow drawn
 *  for this size. Another one has none. */
function EnvSign({ id }: { id: string }) {
  if (id === 'xfce') return <svg className={d.envSign} viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d={signs.xfce} /></svg>;
  if (id !== 'mate') return null;
  return (
    <svg className={d.envSign} viewBox="0 0 16 16" aria-hidden="true">
      <path fill="currentColor" d="M1 4.2 7.6 8 1 11.8z" />
      <path fill="none" stroke="currentColor" strokeWidth="1.2" d="M3 3.6a6.6 6.6 0 1 1 0 8.8M5.4 5.2a3.82 3.82 0 1 1 0 5.6" />
    </svg>
  );
}

/** "Xfce or MATE": what the field says as long as nobody knows which one runs. */
export const eitherOf = (envs: readonly DesktopEnv[]): string => new Intl.ListFormat(hubLocale(), { type: 'disjunction' }).format(envs.map((e) => e.label));

/** Why an environment cannot be chosen, and how to get it. */
export function useMissingLine(): (e: DesktopEnv) => string | undefined {
  const t = useStrings(strings);
  const tp = useStrings(page);
  return (e) => {
    if (e.installed !== false) return undefined;
    const pack = DESKTOP_ENV_PROGRAMS[e.id]?.pack;
    return pack ? t('get', { command: `sudo apt install ${pack}` }) : tp('desktop.env.notInstalled');
  };
}

export interface EnvPickProps {
  envs: readonly DesktopEnv[];
  /** The one that runs, or that the next start opens; undefined: not known. */
  value: string | undefined;
  isDisabled: boolean;
  onChange: (id: string) => void;
}

export function EnvPick({ envs, value, isDisabled, onChange }: EnvPickProps) {
  const t = useStrings(page);
  const missing = useMissingLine();
  return (
    <Pick
      plain
      size="toolbar"
      label={t('desktop.env')}
      value={value}
      placeholder={eitherOf(envs)}
      isDisabled={isDisabled}
      onChange={onChange}
      rows={envs.map((e) => {
        const line = missing(e);
        return { id: e.id, name: e.label, mark: <EnvSign id={e.id} />, ...(line ? { line, off: true } : {}) };
      })}
    />
  );
}

/** Before a desktop is opened for the first time: one press chooses its environment and opens it. */
export function FirstDesktop({ n, envs, onOpen }: { n: number; envs: readonly DesktopEnv[]; onOpen: (id: string) => void }) {
  const t = useStrings(strings);
  const missing = useMissingLine();
  const first = envs.find((e) => e.installed !== false);
  return (
    <>
      <strong className={d.firstTitle}>{t('first', { n })}</strong>
      <Row wrap>
        {envs.map((e) => (
          <Button key={e.id} variant={e === first ? 'primary' : 'secondary'} chip={false} isDisabled={e.installed === false} disabledReason={missing(e) ?? ''} onPress={() => onOpen(e.id)}>
            <EnvSign id={e.id} /> {e.label}
          </Button>
        ))}
      </Row>
    </>
  );
}
