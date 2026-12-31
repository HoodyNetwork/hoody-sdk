// Small display pieces of the computers page: server label with flag, realm chips and the no-realm note, the state pill,
// the access padlock with its explanation, a native select, and a code block.
import { DOCS_PERMISSIONS } from './Bits.pure';
export { DOCS_PERMISSIONS } from './Bits.pure';
import { Flag } from './Flag';
import { RealmDot } from './RealmDot';
export { Flag } from './Flag';
export { RealmDot } from './RealmDot';
import { Button, ComputerMark, ComputerStatePill, IconButton, Link, Tag, TextButton, Tooltip, Popover, StatusToggle, usePageLink, useStrings, openOutside, type IconName, type Tone } from '@kit';
import { placeLine } from '@kit/pure';
import { RealmHover, ServerHover, useOnServer } from '@kit/thing';
import type { ReactNode } from 'react';
import { computerShownState, hostEnv, useCan } from '@core';
import { access, serverLabel, sizeText } from '../logic';
import { FactSep } from './FactSep';
import strings from '../strings.en.json';
import accessStrings from './AccessDrawer.strings.en.json';
import type { Computer, Realm } from '../types';
import s from './parts.module.css';
import { useServerName } from './useServerName';

/** The computer's colour before the title of a question about it. In a browser the window's sign stands there, and a dot beside it
 *  says nothing. */
export const colourInTitle = (c: Computer | null): { titleMark?: ReactNode } =>
  hostEnv().browserPage === true ? {} : { titleMark: <ComputerMark color={c?.color} /> };

/** The resolved display label and flag. Keep a city out of the secondary text if the fallback already includes it.
 *  `whole`: a fact's value, which wraps; without it the label is one line (a list row) and ends in an ellipsis.
 *  Without the place in words the flag says it; `cityUnder`: the city stands on a line below, so the flag says the rest.
 *  `card`: the server's card (kit ServerHover) opens at the 'name', or stands 'around' the link that holds this label: then the
 *  card says the place, and the flag does not say it too.
 *  `href`: the name is a link to the server's panel and has the card. */
export function ServerLabel({ computer, place = true, cityOnly = false, cityUnder = false, name, whole = false, card, href }: { computer: Computer; place?: boolean; cityOnly?: boolean; cityUnder?: boolean; name?: string; whole?: boolean; card?: 'name' | 'around'; href?: string | null }) {
  // Only where there is a card: without one the flag goes on saying the place.
  const carded = !!useOnServer({ computer: computer.id });
  const sv = { ...serverLabel(computer), ...(name !== undefined ? { name } : {}) };
  const city = sv.place ? sv.place.split(',')[0]?.trim() : '';
  if (cityOnly && city && !sv.name) {
    const label = (
      <span className={s.serverLabel}>
        <Flag cc={sv.cc}>
          <span>{city}</span>
        </Flag>
      </span>
    );
    return label;
  }
  // No name known (a paid plan's server before its own name is read): its place alone, when shown and known.
  if (!sv.name && !(place && sv.place)) return null;
  return (
    <span className={whole ? `${s.serverLabel} ${s.serverWhole}` : s.serverLabel}>
      <Flag cc={sv.cc} place={(card === 'around' || href) && carded ? '' : placeLine(computer.server ?? {}, place || cityUnder ? `${sv.name} · ${sv.place}` : sv.name)}>
        <span>
          {href ? <ServerHover computer={computer.id}><Link variant="plain" href={href}><bdi>{sv.name}</bdi></Link></ServerHover> : card === 'name' && hostEnv().browserPage === true ? <ServerHover computer={computer.id}><bdi>{sv.name}</bdi></ServerHover> : <bdi>{sv.name}</bdi>}
          {place && sv.place && !sv.name.split(' · ').includes(sv.place) ? <span className={s.faint}>{sv.name ? ` · ${sv.place}` : sv.place}</span> : null}
        </span>
      </Flag>
    </span>
  );
}

/** ServerLabel for one computer shown alone (the widget): it resolves the server's own name itself (useServerName), and the name
 *  is a link to the server. A list resolves the names once for all its rows and passes `name`. */
export function OwnServerLabel({ computer, place = true, cityOnly = false, withSize = false }: { computer: Computer; place?: boolean; cityOnly?: boolean; withSize?: boolean }) {
  const t = useStrings(strings);
  const { name, size, href } = useServerName(computer);
  const page = usePageLink('computers');
  const specs = withSize && sizeText(size, t);
  return <>
    <ServerLabel computer={computer} place={place} cityOnly={cityOnly} name={name} href={page && href} />
    {specs && <><FactSep /><span className={s.faint}>{specs}</span></>}
  </>;
}

/** A realm's dot and name as one press (RealmChips with `open`, RealmsLine with Manage): it opens the computer's Realms
 *  drawer. The name is shown as written (`literal`); the kit button keeps its own touch size. `mono`: the name is a short id. */
export function RealmButton({ color, label, mono, aria, onPress }: { color: string | undefined; label: string; mono?: boolean; aria: string; onPress: () => void }) {
  return (
    <TextButton literal shrink aria-label={aria} onPress={onPress}>
      <span className={s.realmItem}>
        <RealmDot color={color} />
        <span className={mono ? s.realmItemId : s.realmItemName}>{label}</span>
      </span>
    </TextButton>
  );
}

/** `open` (a computer's head, when the session may change its realms): each realm is a button that opens that
 *  computer's Realms drawer, the one its menu's Realms item opens. Without it the realms are plain labels. */
/** `plain` (a rail row's quiet line 2): each realm as its dot and name, no box, as RealmButton draws it. */
export function RealmChips({ ids, realms, max = 2, open, plain }: { ids: readonly string[]; realms: readonly Realm[] | undefined; max?: number; open?: { name: string; onPress: () => void }; plain?: boolean }) {
  const t = useStrings(strings);
  // The word is short and fixed, so a rail row's line 2 shows it whole and the longer fields after it give way.
  if (!ids.length) return <span className={s.faint} data-meta-whole={plain ? '' : undefined}>{t('realm.none')}</span>;
  const shown = ids.slice(0, max);
  return (
    <span className={s.realmChips}>
      {shown.map((id) => {
        const r = realms?.find((x) => x.id === id);
        const label = r?.name ?? t('realm.unnamed');
        const chip = open ? <RealmButton color={r?.color} label={label} aria={t('realm.open', { realm: label, name: open.name })} onPress={open.onPress} />
          : plain ? (
            <span className={s.realmItem}>
              <RealmDot color={r?.color} />
              <span className={s.realmItemName}>{label}</span>
            </span>
          ) : (
            <Tag className={s.realmTag}>
              <RealmDot color={r?.color} />
              <span className={s.realmName}>{label}</span>
            </Tag>
          );
        return <RealmHover key={id} realm={id}>{chip}</RealmHover>;
      })}
      {ids.length > shown.length ? <MoreRealms names={ids.slice(max).map((id) => realms?.find((x) => x.id === id)?.name ?? t('realm.unnamed'))} all={ids.map((id) => ({ id, realm: realms?.find((x) => x.id === id) }))} /> : null}
    </span>
  );
}

/** The "+N" after the first realms (a row's chips, a card's first realm) names the other realms ("2 more realms: Acme
 *  client, Lab"): in the kit tooltip on hover or keyboard focus, and in a popover on a press (tap, click, Enter), as
 *  kit/data/IpInfo does, which lists every realm of the computer with its colour. Its accessible name starts with the
 *  shown "+2" and says the same words ("+2 more realms: Acme client, Lab"). One control for the list and the card. */
export function MoreRealms({ names, all, className }: { names: readonly string[]; all: readonly { id: string; realm: Realm | undefined }[]; className?: string }) {
  const t = useStrings(strings);
  const vars = { count: names.length, names: names.join(', ') };
  const words = t('realm.moreTip', vars);
  return (
    <Tooltip content={words}>
      <Popover label={words} placement="bottom start" width="sm" trigger={<TextButton className={className} aria-label={t('realm.moreName', vars)}>{t('realm.moreShort', { count: names.length })}</TextButton>}>
        {/* React passes the popover's clicks up to the row it was opened from; data-row-actions is the kit row's own
            "not a row click" mark, so pressing the text never opens the computer. */}
        <div className={s.popBody} data-row-actions="">
          <p className={s.popTitle}>{words}</p>
          <ul className={s.popRealms}>
            {all.map(({ id, realm }) => (
              <li key={id}>
                <RealmDot color={realm?.color} />
                {realm?.name ?? t('realm.unnamed')}
              </li>
            ))}
          </ul>
        </div>
      </Popover>
    </Tooltip>
  );
}

/** What being in no realm means for a computer (verified against the API: a realm host lists and reads only that
 *  realm's computers, and a realm-limited key must use a realm
 *  host). A warning button opens the note, so it is reachable by keyboard and touch, and read as a dialog. */
export function NoRealmNote({ name }: { name: string }) {
  const t = useStrings(strings);
  return (
    <Popover label={t('realm.noneWhy')} placement="bottom start" trigger={<IconButton icon="warn" size="sm" variant="ghost" label={t('realm.noneWhy')} />}>
      <div className={s.popBody}>
        <p>{t('realm.noneBody', { name })}</p>
      </div>
    </Popover>
  );
}

/** The computer's own colour, the kit's square mark beside its name (round is its state); nothing when it has no valid
 * colour (the mark normalises it). */
export function ComputerDot({ computer }: { computer: Pick<Computer, 'color'> }) {
  return <ComputerMark color={computer.color} />;
}

/** The computer's state as every computer row says it (kit ComputerStatePill); running pulses here, where it is watched. */
export function StatePill({ computer, columnLabels, fullWidth }: { computer: Pick<Computer, 'id' | 'status' | 'server_expired'>; columnLabels?: readonly string[]; fullWidth?: boolean }) {
  return <ComputerStatePill state={computerShownState(computer)} id={computer.id} live columnLabels={columnLabels} fullWidth={fullWidth} />;
}

/** How the worded access reads as a state (the Computers card footer): a kit StatusPill, as the card's Running beside it.
 *  No rules at all is the one state in the warning tone; rules set say only that they exist (neutral, a lock), never
 *  that the computer is safe; a state the Hub could not read is neutral. */
const ACCESS_PILL: Readonly<Record<ReturnType<typeof access>['state'], { tone: Tone; icon?: IconName }>> = {
  set: { tone: 'neutral', icon: 'lock' },
  open: { tone: 'warn', icon: 'warn' },
  unchecked: { tone: 'neutral' },
  unknown: { tone: 'neutral' },
};

/** The padlock: closed when permissions are set. It describes the setting, never safety: a scope of 'set' only says
 *  rules exist, never who they let in, so it reads "Has access rules", never Private or Locked.
 *  `onView` opens the access drawer (absent when this session may not see it). `worded` draws the trigger as the state
 *  itself (the Computers card footer): a kit status pill in its state's tone that is also the press for the same popover
 *  (StatusToggle with no pressed state), never a secondary button with a chevron. Its name holds that shown word (WCAG
 *  2.5.3 label in name): the long name when the word is the long state or has no letters ("—", where axe compares
 *  nothing), else the word then the state's own sentence ("Access not known. We could not tell who can reach cedar."), so
 *  the name still says what the state means. With no rules the popover's action reads "Set access rules" for a sign-in
 *  that may set them. `line`: what the rules read as in one line (AccessSites.tsx useAccessLine, which reads the cache,
 *  so the caller asks for it and this stays plain drawing). `way`: rules were saved and are not in force yet (data.ts
 *  useAccessLock); an hourglass then, never the closed lock, and the popover says that the rules from before still apply. */
export function AccessLock({ computer, way, onView, worded, className, line }: { computer: Computer; way?: 'soon' | 'late'; onView?: () => void; worded?: boolean; className?: string; line?: string }) {
  const t = useStrings(strings);
  const ta = useStrings(accessStrings);
  const a = access(computer);
  const label = way ? ta('acc.way.short') : t(`access.${a.state}`);
  const icon = way ? 'hourglass' : a.state === 'set' ? 'lock' : a.state === 'unchecked' ? 'warn' : 'eye';
  const name = t('access.aria', { name: computer.name, state: label });
  const short = way ? label : t(`access.short.${a.state}`);
  const about = way ? `${ta(`acc.way.${way}`)} ${ta(`acc.way.${way}Next`)}`
    : a.state === 'set' ? t(`access.set.${a.scope}.body`, { name: computer.name }) : t(`access.${a.state}.body`, { name: computer.name });
  const wordedName = short === label || !/\p{L}/u.test(short) ? name : t('access.ariaWorded', { name: computer.name, short, about });
  const pill: { tone: Tone; icon?: IconName } = way ? { tone: 'neutral', icon: 'hourglass' } : ACCESS_PILL[a.state];
  // Set access rules only for a sign-in that may change them (the Permissions tab reads rules only for those); any
  // other opens the tab to look, as View access rules.
  const canSet = useCan('resources.proxy_aliases');
  return (
    <Popover
      label={t('access.title')}
      placement="bottom end"
      trigger={
        worded ? (
          <StatusToggle tone={pill.tone} {...(pill.icon ? { icon: pill.icon } : {})} {...(className ? { className } : {})} aria-label={wordedName}>
            {short}
          </StatusToggle>
        ) : (
          <IconButton icon={icon} size="sm" variant="ghost" label={name} />
        )
      }
    >
      <div className={s.popBody}>
        <strong>{label}</strong>
        <p>{about}</p>
        {line && !way ? <p>{line}</p> : null}
        <p className={s.help}>{t('access.how')}</p>
        {onView ? (
          <Button size="sm" onPress={onView}>
            {t(a.state === 'open' && !way && canSet ? 'access.setRules' : 'access.view')}
          </Button>
        ) : null}
        <Button size="sm" {...(onView ? { variant: 'ghost' as const } : {})} iconEnd="external" onPress={() => openOutside(DOCS_PERMISSIONS)}>
          {t('access.learn')}
        </Button>
      </div>
    </Popover>
  );
}

/** The computer's colour as a press target: the kit tooltip names what the colour does on hover or
 *  keyboard focus, and pressing (click, tap, Enter) opens the colour dialog. The accessible name says the colour, so
 *  the swatch is never the only cue. Shown only where the colour may be changed. */
export function ColourButton({ c, colour, onPress, children }: { c: Computer; colour: string; onPress: () => void; children: ReactNode }) {
  const t = useStrings(strings);
  return (
    <Tooltip content={t('colour.tip')}>
      <TextButton className={s.colourButton} aria-label={t('colour.change', { name: c.name, colour })} onPress={onPress}>
        {children}
      </TextButton>
    </Tooltip>
  );
}

/** "Not in this realm" on a project: the same sentence in the kit tooltip on hover or keyboard
 *  focus, and in a popover on a press (tap, click, Enter), as MoreRealms. The accessible name starts with the shown
 *  words. */
export function OutsideTag() {
  const t = useStrings(strings);
  const tip = t('proj.outsideTip');
  return (
    <Tooltip content={tip}>
      <Popover label={t('proj.outside')} placement="bottom start" width="sm" trigger={<TextButton className={s.tagButton} aria-label={t('proj.outsideName', { tip })}><Tag>{t('proj.outside')}</Tag></TextButton>}>
        {/* data-row-actions: the kit row's "not a row click" mark, so pressing in the popover never opens the row. */}
        <div className={s.popBody} data-row-actions="">
          <p>{tip}</p>
        </div>
      </Popover>
    </Tooltip>
  );
}
