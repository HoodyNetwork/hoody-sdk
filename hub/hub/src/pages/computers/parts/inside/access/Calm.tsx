// The place Access: who opens the programs, then one row each for SSH, the internet, the firewall and the project. A press on
// a row opens its part right under it, in the same card; several can be open. The parts stay mounted while closed: their
// reads, windows by address and holds go on; a part with a change on hold opens by itself.
import { useCan } from '@core';
import { AnatomySection, Band, Link, PixelSign, ShutOutCheck, Why, useSearchParam, useStrings } from '@kit';
import { Area } from '@kit/look';
import { useCallback, useState, type ReactNode } from 'react';
import { subjectOf, targetOf } from '../../../data';
import { pageFaq } from '../../../faq';
import { FW_LOCK } from '../../../firewall.data';
import { access as accessOf, bucket, withoutKit } from '../../../logic';
import pageStrings from '../../../strings.en.json';
import type { Computer, Project } from '../../../types';
import { AccessPanel, listedWord, permissionsFrozen } from '../../AccessDrawer';
import accStrings from '../../AccessDrawer.strings.en.json';
import { DOCS_PERMISSIONS } from '../../Bits.pure';
import { ConnectProxy } from '../../ConnectProxy';
import { ExitDocs, ExitIp } from '../../ExitIp';
import { EXIT_LOCK } from '../../ExitIp.pure';
import { Firewall } from '../../Firewall';
import { LoginRow, useHasLogin } from '../../LoginRow';
import { PermissionsProject } from '../../PermissionsProject';
import { QuietNote } from '../../TabA';
import { FactRows } from '../../TabRows';
import { useHeldChangeOf } from '../../runner';
import { Answer } from '../../WhoTable';
import { partOf, useFactRow, type PartId } from './Facts';
import { Internet } from './Internet';
import { Ssh } from './Ssh';
import s from './calm.module.css';
import strings from './strings.en.json';
import { useFirewallLanding } from './landing';
import { TunnelRow } from './TunnelRow';

export interface AccessPlaceProps {
  c: Computer;
  projects: Project[] | undefined;
  /** The session may change the firewall and the exit. */
  canWrite: boolean;
  /** The session may set and replace the SSH key. */
  canSshKey: boolean;
  onSshKey: () => void;
  /** Opens the computer's Realms drawer; absent when realms can't be changed here. */
  onRealms?: (() => void) | undefined;
}

export function AccessPlace({ c, projects, canWrite, canSshKey, onSshKey, onRealms }: AccessPlaceProps) {
  const t = useStrings(strings);
  const ta = useStrings(accStrings);
  const tp = useStrings(pageStrings);
  const canAccess = useCan('resources.proxy_aliases');
  const noKit = withoutKit(c);
  const subject = subjectOf(c);
  const hasLogin = useHasLogin(c);
  const [at] = useSearchParam('at');
  // What the person opened and closed; a part not pressed yet follows its hold.
  const [pressed, setPressed] = useState<Partial<Record<PartId, boolean>>>(at === 'firewall' ? { fw: true } : {});
  const ofThis = (i: Record<string, unknown>) => i.computer === c.id;
  const heldFw = useHeldChangeOf(FW_LOCK, ofThis) !== null;
  const heldExit = useHeldChangeOf(EXIT_LOCK, ofThis) !== null;
  const isOpen = (id: PartId) => pressed[id] ?? (id === 'fw' ? heldFw : id === 'out' ? heldExit : false);
  const toLand = useCallback(() => setPressed((p) => ({ ...p, fw: true })), []);
  const onSettled = useFirewallLanding(c.id, canAccess, toLand);
  const row = useFactRow({
    c, onSettled, isOpen,
    project: projects?.find((p) => p.id === c.project_id)?.name,
    onPress: (id) => setPressed((p) => ({ ...p, [id]: !isOpen(id) })),
  });
  const gone = permissionsFrozen(c) !== undefined;
  const mayFw = useCan('resources.firewalls');
  const fwOff = gone || !mayFw;
  const fwNote = (id: string) => (
    <AnatomySection headingStyle="group" id={id} title={ta('perm.fw.title')} headless state={{ kind: 'ready' }}>
      <QuietNote>{gone ? ta('perm.fw.gone', { name: c.name }) : ta('perm.fw.cant')}</QuietNote>
    </AnatomySection>
  );
  // The firewall and the project: their sentence and button over the frame, the rest in it.
  const part = (id: PartId, body: ReactNode) => <div id={partOf(id)} className={s.part} data-framed={id === 'fw' || id === 'project' ? '' : undefined} hidden={!isOpen(id)}>{body}</div>;
  const proxyWith = (exit: ReactNode) => <><ConnectProxy c={c} brief />{exit}<ExitDocs /></>;
  return (
    <div className={s.place}>
      <Area title={ta('perm.who.title')} className={s.programs ?? ''}>
        {/* The rules below, as far as they keep this very Hub out: the same words as everywhere. */}
        {!noKit && bucket(c.status) === 'running' && subject.server ? <ShutOutCheck target={targetOf(subject)} onRules /> : null}
        {canAccess ? <AccessPanel key={c.id} c={c} brief /> : (
          <>
            <Answer sign="list" label={ta('acc.verdict')} next={`${ta('perm.why.listed')}${accessOf(c).state === 'open' ? ` ${ta('perm.why.trust')}` : ''}`}>{listedWord(accessOf(c).state, tp, ta)}</Answer>
            <AnatomySection headingStyle="group" id="perm-who" title={ta('perm.who.title')} info={ta('acc.lede')}
              notices={<Band size="table" /* noDetails: what this sign-in may do, not a rejection */>{ta('perm.cant')}</Band>} state={{ kind: 'ready' }} />
          </>
        )}
        {hasLogin ? <div className={s.login}><FactRows label={t('login')}><LoginRow computer={c} lead={<PixelSign name="key" size={24} />} /></FactRows></div> : null}
      </Area>
      <Area title={t('ways')} flush className={s.ways ?? ''}>
        {row('ssh')}
        {part('ssh', <Ssh key={c.id} c={c} canSshKey={canSshKey} onSshKey={onSshKey} />)}
        {noKit ? null : <TunnelRow c={c} />}
        {row('out')}
        {fwOff ? (
          // A computer that is on no server any more, or a sign-in that may not read firewalls: nothing is read, and no control
          // is offered that could only fail. The exit is the computer's own program and needs no firewall right.
          <>
            {part('out', <Internet key={c.id} held={heldExit} access={fwNote('net-access')} proxy={gone || noKit ? undefined : proxyWith(<ExitIp c={c} canWrite={canWrite} rows={{ first: null }} />)} />)}
            {row('fw')}
            {part('fw', fwNote('net-firewall'))}
          </>
        ) : (
          // One instance for internet access, the exit and the rules: they share their sends and holds.
          <Firewall key={c.id} c={c} canWrite={canWrite} withExit={!noKit} arrange={({ internet, exit, rules, blocking }) => (
            <>
              {part('out', <Internet held={heldExit} blocking={blocking} access={internet} proxy={noKit ? undefined : proxyWith(exit)} />)}
              {row('fw')}
              {part('fw', rules)}
            </>
          )} />
        )}
        {row('project')}
        {part('project', <PermissionsProject key={`p:${c.id}`} c={c} projects={projects} onRealms={onRealms} headless />)}
      </Area>
      <Why question={ta('perm.how.title')} faq={{ item: pageFaq(tp).byId.whoCanOpen, label: ta('acc.adv.more') }}>
        {ta('perm.how.short')} <Link href={DOCS_PERMISSIONS}>{ta('perm.how.docs')}</Link>
      </Why>
    </div>
  );
}
