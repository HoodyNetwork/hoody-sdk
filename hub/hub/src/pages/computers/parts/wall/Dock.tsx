// The ways into one computer. On the wall a dock of signs, on the opened computer a tile each with its address actions.
import { Button, Icon, Link, PixelSign, ReasonButton, TextButton, Tooltip, useStrings, type PixelSignName } from '@kit';
import { links } from '../../links';
import { allowedOps, allows, bucket, selOf, type Caps, type UseId } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer } from '../../types';
import type { ComputerAction } from '../menu';
import type { OpState } from '../ops';
import { useOpenUses, type OpenOnProps, type OpenUse } from '../openUses';
import { ProgramActions } from '../ProgramActions';
import s from './wall.module.css';

const SIGN: Record<UseId, PixelSignName> = { terminal: 'terminal', screen: 'screen', files: 'folder', browser: 'browser', agent: 'ai', site: 'web', ssh: 'key' };
/** Straight into the machine; its website and SSH are set up inside. */
const ON_WALL: ReadonlySet<UseId> = new Set<UseId>(['terminal', 'screen', 'files', 'browser', 'agent']);

/** A press that would start the computer first is the screen's own button, never hidden behind a door. */
const shut = (u: OpenUse) => u.isDisabled || u.mark === null || (u.isProgram && !u.at);

export function Dock({ c, caps, op, current, onAction }: { c: Computer; caps: Caps; op: OpState | undefined; current: boolean; onAction: (c: Computer, a: ComputerAction) => void }) {
  const t = useStrings(strings);
  const held = op?.kind === 'busy' || op?.kind === 'pending';
  const start = held ? undefined : allowedOps(c, caps).find((o) => o === 'start' || o === 'resume');
  const uses = useOpenUses({ c, current, canStart: !!start, onStart: () => { if (start) onAction(c, start); } });
  const b = bucket(c.status);
  // Nothing opens on a computer that is down: its way back stands here instead of five signs nobody can press.
  const back = start ?? (b === 'failed' && !held && allowedOps(c, caps).includes('restart') ? 'restart' : undefined);
  const down = b !== 'running' && !held;
  return (
    <div className={s.dock} data-row-actions="" role="group" aria-label={t('uses.title', { name: c.name })}>
      {down ? (
        <span className={s.dockDown}>
          {back ? <Button size="sm" variant="secondary" chip={false} icon={back === 'restart' ? 'reload' : 'play'} onPress={() => onAction(c, back)}>{t(`menu.${back}`)}</Button>
            : b === 'failed' && c.server_expired !== true && !allows(caps, 'restart') ? <ReasonButton size="sm" reason={t('row.restart.noRight')}>{t('menu.restart')}</ReasonButton>
            : <span className={s.quiet}>{t('menu.notRunning')}</span>}
        </span>
      ) : uses.filter((u) => ON_WALL.has(u.id)).map((u) => {
        const off = held || shut(u);
        return (
          <Tooltip key={u.id} content={u.why && !held ? u.why : off ? t('menu.notRunning') : u.id === 'agent' && !current ? t('goto.makesCurrent', { name: c.name, pages: u.name }) : u.body}>
            <TextButton literal className={s.door} isDisabled={off} aria-label={t('wall.open', { what: u.name, name: c.name })} onPress={u.onPress}>
              <PixelSign name={SIGN[u.id]} size={20} />
              <span>{u.name}</span>
            </TextButton>
          </Tooltip>
        );
      })}
      <span className={s.dockEnd} data-down={down || undefined}>
        <Link variant="plain" className={s.door} href={links.item(selOf(c))} aria-label={t('wall.open', { what: t('row.settings'), name: c.name })}>
          <Icon name="settings" />
          <span>{t('row.settings')}</span>
        </Link>
      </span>
    </div>
  );
}

export function Doors(props: OpenOnProps) {
  const t = useStrings(strings);
  const uses = useOpenUses(props);
  return (
    <ul className={s.doors} aria-label={t('uses.title', { name: props.c.name })}>
      {uses.map((u) => (
        <li key={u.id} className={s.tile} data-program={u.isProgram || undefined} data-off={u.isDisabled || undefined}>
          <Tooltip content={u.why ?? u.body}>
            <TextButton literal className={s.tilePress} isDisabled={u.isDisabled} onPress={u.onPress}>
              <PixelSign name={SIGN[u.id]} size={24} />
              <span className={s.tileText}>
                <strong>{u.name}</strong>
                <span className={s.tileWord}>{u.word}{u.mark ? <Icon name={u.mark} size="sm" /> : null}</span>
              </span>
            </TextButton>
          </Tooltip>
          {u.at ? <span className={s.tileEnd}><ProgramActions c={props.c} url={u.at.url} what={u.name} reach={u.at.reach} board={{ program: u.at.program, session: u.at.session }} /></span> : null}
        </li>
      ))}
    </ul>
  );
}
