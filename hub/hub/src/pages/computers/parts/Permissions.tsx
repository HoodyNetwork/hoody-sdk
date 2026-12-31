// Permissions tab of a computer: who can reach it, in one place. First who can open its programs through their web
// addresses (AccessDrawer.tsx: the verdict, the choice, people and key links, the project's rules); then who can manage it
// (its project's people); its realms; a reminder that the firewall is a separate gate, with one step to it; and how
// access works. The tab is always listed; a session that may not read access rules is told so instead of a failed read.
import { useCan } from '@core';
import { AnatomySection, Band, Link, ShutOutCheck, useStrings, Verdict, Why } from '@kit';
import { subjectOf, targetOf } from '../data';
import { pageFaq } from '../faq';
import { access as accessOf, bucket } from '../logic';
import pageStrings from '../strings.en.json';
import type { Computer, Project } from '../types';
import { AccessPanel, listedWord } from './AccessDrawer';
import strings from './AccessDrawer.strings.en.json';
import { DOCS_PERMISSIONS } from './Bits.pure';
import { PermissionsFirewall } from './PermissionsFirewall';
import { PermissionsProject } from './PermissionsProject';
import { TabColumn } from './TabA';

/** Group program access, firewall access and project membership for this computer. */
export function Permissions({ c, projects, onRealms }: {
  c: Computer;
  projects: Project[] | undefined;
  /** Opens the computer's Realms drawer; absent when realms can't be changed here. */
  onRealms?: (() => void) | undefined;
}) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  // The API reads a computer's rules only for a credential that may manage them (resources.proxy_aliases): without
  // it nothing is sent.
  const canAccess = useCan('resources.proxy_aliases');
  // Both traffic gates first (who may open the addresses, then the firewall), then who manages the computer.
  const subject = subjectOf(c);
  return (
    <TabColumn>
      {/* The rules below, as far as they keep this very Hub out: the same words as everywhere, with the way on. */}
      {bucket(c.status) === 'running' && subject.server ? <ShutOutCheck target={targetOf(subject)} onRules /> : null}
      {canAccess ? (
        <AccessPanel key={c.id} c={c} />
      ) : (
        <>
          <Verdict tone="state" label={t('acc.verdict')} next={t('perm.why.listed')}>
            {listedWord(accessOf(c).state, tp, t)}
          </Verdict>
          <AnatomySection headingStyle="group" id="perm-who" title={t('perm.who.title')} description={t('acc.lede')} notices={<Band size="table" /* noDetails: what this sign-in may do, not a rejection */>{t('perm.cant')}</Band>} state={{ kind: 'ready' }} />
        </>
      )}
      {/* The two things read here and changed elsewhere: the other traffic gate, then who manages the computer. Each is
          a group of ruled facts (two columns while the tab is wide) with its one step in the heading. */}
      <PermissionsFirewall c={c} />
      <PermissionsProject key={`p:${c.id}`} c={c} projects={projects} onRealms={onRealms} />
      <Why question={t('perm.how.title')} faq={{ item: pageFaq(tp).byId.whoCanOpen, label: t('acc.adv.more') }}>
        {t('perm.how.short')} <Link href={DOCS_PERMISSIONS}>{t('perm.how.docs')}</Link>
      </Why>
    </TabColumn>
  );
}
