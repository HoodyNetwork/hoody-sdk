import type { ReactNode } from 'react';
import { hostEnv } from '@core';
import { ComputerRows, CutFrame, Disclosure, Icon, InlineActions, Link, Popover, Row, RowNote, Tag, TextButton, Tooltip, useContainerNarrow, useStrings } from '@kit';
import { projectKey } from '../../logic';
import { links } from '../../links';
import strings from '../../strings.en.json';
import type { Computer, Project, Realm } from '../../types';
import { OutsideTag, RealmChips } from '../Bits';
import { computerRowOf } from '../computerRow';
import { Line } from '../PartBits';
import { MachineMark } from '../MachineMark';
import { ProjectDot } from '../ProjectDot';
import type { PermsTab } from '../ProjectPerms';
import { GuideCard } from './GuideCard';
import s from './projects.module.css';

export function ProjectGuide() {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(760);
  const points = [
    { icon: 'computer', title: t('proj.group'), body: t('proj.groupBody') },
    { icon: 'realm', title: t('proj.realm'), body: t('proj.realmBody') },
    { icon: 'share', title: t('proj.share'), body: t('proj.shareBody') },
  ] as const;
  const steps = (
    <div className={narrow ? s.guide : `${s.guide} ${s.guideOpen}`} role="group" aria-label={t('proj.guide')}>
      {points.map(({ icon, title, body }) => (
        <div className={s.point} key={icon}>
          <Icon name={icon} />
          <div className={s.explanation}>
            <Line>{title}</Line>
            <RowNote>{body}</RowNote>
          </div>
        </div>
      ))}
    </div>
  );
  return <GuideCard>{narrow ? <Disclosure title={t('proj.guide')} description={t('proj.intro')}>{steps}</Disclosure> : steps}</GuideCard>;
}

type IdentityProps = {
  project: Project;
  shared: boolean;
  onOpen: () => void;
  context?: ReactNode;
};

export function ProjectIdentity({ project, shared, onOpen, context }: IdentityProps) {
  const t = useStrings(strings);
  const firstTip = t(shared ? 'proj.sharedFirst' : 'proj.firstTip');
  return (
    <div className={s.identity}>
      {/* A terminal's MachineMark is the sign of a computer (▣): a project has its plain colour there. */}
      {hostEnv().browserPage === true ? <MachineMark item={project} large={!!context} /> : <ProjectDot color={project.color} />}
      <div className={s.details}>
        <Row gap={2} align="center" wrap>
          <TextButton literal aria-label={t('proj.open', { name: project.name })} onPress={onOpen} look="name" className={s.name}>
            <strong className={s.projectName} dir="auto">{project.name}</strong>
            <Icon name="chevron-right" size="sm" tone="muted" />
          </TextButton>
          {project.is_default && (
            <Tooltip content={firstTip}>
              <Popover label={t('proj.default')} placement="bottom start" width="sm"
                trigger={<TextButton><Tag>{t('proj.default')}</Tag></TextButton>}>
                <div data-row-actions=""><Line>{firstTip}</Line></div>
              </Popover>
            </Tooltip>
          )}
          {project.outside && <OutsideTag />}
          {shared && <Tag>{t('pp.shared')}</Tag>}
        </Row>
        {context}
      </div>
    </div>
  );
}

const computerList = (p: Project) => `${links.list}?project=${encodeURIComponent(projectKey(p))}`;
const LIMIT = 3;

export function ComputerCount({ project, count }: { project: Project; count: number }) {
  const t = useStrings(strings);
  const label = t('count.computers', { count });
  return count > 0 ? <Link variant="nav" href={computerList(project)}>{label} {t('nav.more')}</Link> : label;
}

export function ProjectCard({ project, shared, realms, machines, people, rules, menu, onOpen, onAdd }: {
  project: Project;
  shared: boolean;
  realms: Realm[] | undefined;
  machines: readonly Computer[] | undefined;
  people: ReactNode;
  rules: ReactNode;
  menu: ReactNode;
  onOpen: (tab: PermsTab) => void;
  onAdd?: () => void;
}) {
  const t = useStrings(strings);
  const add = onAdd && <InlineActions actions={[{ id: 'add', label: t('proj.add'), name: t('proj.addTo', { name: project.name }), chipIcon: 'plus', onPress: onAdd }]} />;
  return (
    <CutFrame as="article" aria-label={project.name} className={s.card} innerClassName={s.face}>
      <div className={s.cardHeadBand}>
        <ProjectIdentity project={project} shared={shared} onOpen={() => onOpen('overview')}
          context={<RealmChips plain ids={project.realm_ids ?? []} realms={realms} />} />
        {menu}
      </div>
      {machines?.length ? (
        <div className={s.machines}>
          <div className={s.summary}>
            <ComputerCount project={project} count={machines.length} />
            {add}
          </div>
          <ComputerRows computers={machines.slice(0, LIMIT).map(computerRowOf)} />
          {machines.length > LIMIT && (
            <Link variant="nav" className={s.more} href={computerList(project)}>{t('proj.more', { count: machines.length - LIMIT })}</Link>
          )}
        </div>
      ) : (
        <div className={s.empty}>
          <Icon name="computer" size="lg" />
          <RowNote>{t(machines ? 'proj.emptyHere' : 'state.loading')}</RowNote>
          {machines && add}
        </div>
      )}
      <div className={s.access}>
        <TextButton literal look="row" className={s.shortcut} onPress={() => onOpen('people')}>
          <span className={s.fact}>
            <RowNote>{t('pp.tab.people')}</RowNote>
            {people}
          </span>
          <Icon name="chevron-right" size="sm" tone="muted" />
        </TextButton>
        <TextButton literal look="row" className={s.shortcut} onPress={() => onOpen('rules')}>
          <span className={s.fact}>
            <RowNote>{t('proj.programs')}</RowNote>
            {rules}
          </span>
          <Icon name="chevron-right" size="sm" tone="muted" />
        </TextButton>
      </div>
    </CutFrame>
  );
}
