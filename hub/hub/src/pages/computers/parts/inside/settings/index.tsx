// The place Settings of an opened computer: the computer itself, what it has, its variables, and what can be done with it;
// beside them one column of facts. Every value, switch and arrow ends at the same edge of its card.
import { CopyButton, Icon, InfoTip, SignText, When, formatDateTime, formatMemory, useStrings, type MenuEntry } from '@kit';
import { listingRules, routingNode, serverFragment } from '@core';
import { Area, Areas, FactGroups, FactLines, type FactLine } from '@kit/look';
import { ServerHover } from '@kit/thing';
import type { ReactElement } from 'react';
import { coresText, createdOf, dateOf, dayText, serverKindOf } from '../../../logic';
import strings from '../../../strings.en.json';
import type { Computer, Project, Realm } from '../../../types';
import { ServerLabel } from '../../Bits';
import { Environment } from '../../Env';
import { Features } from '../../Features';
import { ImageFact } from '../../Overview';
import { serverAmongFacts, serverShown, sizeAmongFacts } from '../../serverShown';
import { useServerOf } from '../../useServerOf';
import { useZoneFact } from '../../Zone';
import wall from '../../wall/wall.module.css';
import { VersionSince, type VersionNow } from '../overview/Version';
import { Ask } from './Line';
import { Self } from './Self';
import s from './settings.module.css';

type Act = Exclude<MenuEntry, '-'>;

/** What the computer's own menu offers right now, as rows with what each one does. */
const DOES = { start: 'set.start', resume: 'set.resume', restart: 'set.restart', stop: 'set.stop', makeDefault: 'set.makeDefault', copy: 'set.copy', delete: 'set.delete' } as const;
type Does = keyof typeof DOES;
const ORDER = Object.keys(DOES) as Does[];
/** Something can be lost: said in the row itself, not behind the "?". */
const LOSES: readonly Does[] = ['restart', 'stop', 'delete'];

function Deed({ act, id }: { act: Act; id: Does }) {
  const t = useStrings(strings);
  const name = act.label.replace(/…$/, '');
  const off = act.isDisabled === true;
  const says = off && act.disabledReason ? act.disabledReason : LOSES.includes(id) ? t(DOES[id]) : null;
  return (
    <div className={`${s.line} ${s.act}`} data-off={off || undefined} data-danger={id === 'delete' && !off ? '' : undefined}>
      <button type="button" className={s.press} aria-label={name} title={off ? act.disabledReason : undefined} aria-disabled={off || undefined} onClick={() => { if (!off) act.onAction(); }} />
      <span className={s.name}>{name}{says ? null : <span className={s.tip}><Ask about={name} text={t(DOES[id])} /></span>}</span>
      {says ? <span className={s.does}>{says}</span> : null}
      <span className={s.value}>{off ? <Icon name="lock" size="sm" /> : <Icon name="chevron-right" size="sm" />}</span>
    </div>
  );
}

export function SettingsPlace({ c, version, projects, realms, items, onColour, onRealms }: {
  c: Computer;
  /** What is known about its version: after a restart seen here, since when it is up to date. */
  version?: VersionNow;
  projects: Project[] | undefined;
  realms: Realm[] | undefined;
  /** The head's menu: the same actions, rights and reasons. */
  items: readonly MenuEntry[];
  onColour?: (() => void) | undefined;
  onRealms?: (() => void) | undefined;
}) {
  const t = useStrings(strings);
  const own = useServerOf(c);
  const among = serverAmongFacts(c, own);
  const city = serverFragment(listingRules.cityHere(c.server?.city, c.server?.country)) || (among.named ? '' : serverFragment(own?.place));
  const shown = { ...serverShown(c, own), name: among.name || city };
  // A server without a name of its own was said with its size; now that has a line of its own.
  const { cores, ramGb, kind: coresKind } = sizeAmongFacts(c, own);
  const size = among.named ? '' : [cores ? coresText(cores, coresKind, t) : '', ramGb ? formatMemory(ramGb) : ''].filter(Boolean).join(' · ');
  const acts = items.filter((e): e is Act => e !== '-');
  const deeds = ORDER.flatMap((id) => {
    const act = acts.find((e) => e.id === id);
    return act ? [{ id, act }] : [];
  });
  const node = routingNode(c);
  const kind = serverKindOf(c);
  // The city is left out only where it stands in for the name.
  const place = [city, serverFragment(listingRules.landHere(c.server?.country_name, c.server?.country))].filter((x, i, a) => x !== '' && a.indexOf(x) === i && (among.name !== '' || x !== city)).join(', ');
  const ends = kind === 'free' ? null : dateOf(c.server?.expires_at);
  const over = ends !== null && ends.getTime() < Date.now();
  const hall = typeof c.server?.datacenter === 'string' ? c.server.datacenter : '';
  const serverId = c.server_id ?? c.server?.id;
  const created = createdOf(c);
  const comment = typeof c.comment === 'string' ? c.comment.trim() : '';
  const zone = useZoneFact(c);
  // Three short groups: the computer, the server it is on, and what only support and scripts ask for.
  const about: FactLine[] = [
    ...(comment ? [{ label: t('ov.note'), value: comment }] : []),
    { label: t('fact.image'), value: <ImageFact image={c.computer_image} /> },
    ...(created ? [{ label: t('fact.created'), value: <span className={s.moment}><When at={created} text={formatDateTime(created)} /></span> }] : []),
    ...(zone ? [zone] : []),
  ];
  const server: FactLine[] = [
    { label: t('fact.server'), ...(shown.href ? { href: shown.href, hover: (line: ReactElement) => <ServerHover computer={c.id} info>{line}</ServerHover> } : {}),
      value: shown.name ? <ServerLabel computer={c} place={false} name={shown.name} whole card="around" /> : t('fact.server') },
    ...(kind ? [{ label: t('ov.kind'), value: t(`ov.kind.${kind}`) }] : []),
    // The datacenter stands behind the place; without a place it has a line of its own, so it is never lost.
    ...(place ? [{ label: t('ov.location'), value: hall ? <InfoTip subject={t('ov.location')} text={[{ label: t('ov.datacenter'), value: hall }]}>{place}</InfoTip> : place }] : hall ? [{ label: t('ov.datacenter'), value: hall }] : []),
    ...(size ? [{ label: t('fact.size'), value: size }] : []),
    ...(ends ? [{ label: t(over ? 'ov.paidUntil.passed' : 'ov.paidUntil'), value: <SignText sign={over ? { icon: 'warn' } : undefined}>{dayText(ends)}</SignText> }] : []),
  ];
  const ids: FactLine[] = [
    { label: t('head.computerId'), id: c.id },
    { label: t('fact.projectIdLine'), id: c.project_id },
    ...(serverId ? [{ label: t('fact.serverIdLine'), id: serverId }] : []),
    // Its technical name, which addresses and support use; not where it is the name already shown.
    ...(node && node !== shown.name ? [{ label: t('head.serverName'), hasCopy: true, value: <span className={s.node}><bdi dir="ltr">{node}</bdi><CopyButton text={node} size="sm" label={t('copy.what', { what: t('head.serverName') })} /></span> }] : []),
  ];
  return (
    <div className={s.column}>
      <VersionSince c={c} version={version} />
      <Self c={c} projects={projects} realms={realms} rename={acts.find((e) => e.id === 'rename')} onColour={onColour} onRealms={onRealms} />
      <Areas>
        <div className={s.column}>
          <Features key={`${c.id}-features`} c={c} projects={projects} />
          <Environment key={`${c.id}-env`} c={c} />
          {deeds.length > 0 ? (
            <Area id="actions" title={t('set.actions')}>
              <div className={s.lines}>{deeds.filter((d) => d.id !== 'delete').map((d) => <Deed key={d.id} {...d} />)}</div>
              {deeds.filter((d) => d.id === 'delete').map((d) => <div key={d.id} className={`${s.lines} ${s.apart}`}><Deed {...d} /></div>)}
            </Area>
          ) : null}
        </div>
        <div className={s.column}>
          <Area id="facts" title={t('facts.title')} className={wall.part ?? ''}>
            {/* Three groups: the room between them says it, no title. */}
            <FactGroups>
              <FactLines items={about} label={t('fact.computer')} />
              <FactLines items={server} label={t('fact.server')} />
              <FactLines items={ids} label={t('facts.title')} />
            </FactGroups>
          </Area>
        </div>
      </Areas>
    </div>
  );
}
